// Single typed API client. Set VITE_API_BASE_URL in .env.local to go live.
// All components import from here — never scatter fetch calls in components.

import type {
  OverviewKPIs, RevenuePoint, UserGrowthPoint, ProductComparison,
  ActivityItem, Payment, Invitation, Restaurant, RestaurantSubscription, Order, AIScan,
  AIUsageSummary, AuditLogEntry, TeamMember, HealthIndicator,
  UserSearchResult, Paginated, Product, WebsiteContent, Role, AiApiKey,
  ServerMetrics, PartnerItem, PartnerSummary, PartnerDetail, PartnerRate,
  PartnerCustomer, PartnerLedgerEntry, PartnerAuditEntry,
  LocalStoreStats, LocalStoreRow, LocalStorePayment,
} from './types';

/**
 * Backend JSON is loosely shaped (several legacy response formats are normalised below),
 * so the API layer uses one explicit escape hatch instead of scattering `any`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

// Mock data is only loaded (lazily, as a separate chunk) when MOCK is enabled.
type MockModule = typeof import('./mock-data');

const MOCK = false;
const BASE = import.meta.env.VITE_API_BASE_URL || 'https://api.ouonex.com/api/v1';
const IS_DEV = import.meta.env.DEV;

/** Mock helper: lazily imports mock-data and resolves with simulated latency. */
function mocked<T>(pick: (m: MockModule) => T, ms = 350): Promise<T> {
  return import('./mock-data').then(m => new Promise<T>(r => setTimeout(() => r(pick(m)), ms)));
}

/** Dev-only logging. Never logs request/response bodies (SEC-10). */
function devLog(...args: unknown[]): void {
  if (IS_DEV) console.debug('[api]', ...args);
}

/**
 * Error thrown for any non-2xx API response. Carries the HTTP status, the backend
 * error code (`error.code` / `code`) and the parsed body so callers can branch on
 * contract codes such as TWO_FACTOR_REQUIRED or OVERPAYMENT_REQUIRES_EXPLICIT_CONFIRMATION.
 */
export class ApiError extends Error {
  status: number;
  code?: string;
  body: unknown;
  errors?: Record<string, string[]>;
  constructor(status: number, message: string, code?: string, body?: unknown, errors?: Record<string, string[]>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.body = body;
    this.errors = errors;
  }
}

/** Extracts a human-readable message from any thrown value (ApiError or Error). */
export function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    const firstField = err.errors ? Object.values(err.errors)[0]?.[0] : undefined;
    return firstField || err.message || fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function isApiError(err: unknown, code?: string): err is ApiError {
  return err instanceof ApiError && (code === undefined || err.code === code);
}

async function toApiError(res: Response, method: string, path: string): Promise<ApiError> {
  let body: Loose = null;
  try { body = await res.json(); } catch { body = null; }
  const errObj = body && typeof body === 'object' ? (body.error ?? body) : null;
  const code: string | undefined = errObj?.code ?? body?.code ?? undefined;
  const message: string = (errObj?.message ?? body?.message ?? `API ${res.status} on ${path}`) as string;
  const errors = (errObj?.errors ?? body?.errors) as Record<string, string[]> | undefined;
  devLog(`${method} ${path} -> ${res.status}${code ? ` (${code})` : ''}`);
  return new ApiError(res.status, message, code, body, errors);
}

// In-Memory SWR (Stale-While-Revalidate) Cache Engine.
// Cache keys are namespaced per auth token so data never leaks across sessions (SEC-12).
interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const pendingRequests = new Map<string, Promise<unknown>>();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes fresh cache TTL
const REVALIDATE_AFTER_MS = 90 * 1000; // Background silent refresh if older than 90s

const TOKEN_KEY = 'ouonex_admin_token';

function currentToken(): string | null {
  return typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;
}

/** Short, non-reversible fingerprint of the token used to namespace cache keys. */
function tokenScope(): string {
  const t = currentToken();
  if (!t) return 'anon';
  let h = 0;
  for (let i = 0; i < t.length; i++) h = (Math.imul(31, h) + t.charCodeAt(i)) | 0;
  return `t${(h >>> 0).toString(36)}`;
}

export function invalidateCache(pattern?: string | RegExp): void {
  if (!pattern) {
    memoryCache.clear();
    pendingRequests.clear();
    return;
  }
  for (const key of memoryCache.keys()) {
    if (typeof pattern === 'string' ? key.includes(pattern) : pattern.test(key)) {
      memoryCache.delete(key);
    }
  }
}

export function autoInvalidateCache(path: string): void {
  const segments = path.replace(/^\//, '').split('/');
  // Paths look like /admin/<domain>/...; invalidate by the meaningful domain segment.
  const domain = segments[0] === 'admin' ? segments[1] : segments[0];
  if (domain) {
    invalidateCache(domain);
    if (path.includes('payment') || path.includes('subscri') || path.includes('order')) {
      invalidateCache('stats');
      invalidateCache('payments');
      invalidateCache('restaurants');
    }
  } else {
    invalidateCache();
  }
}

export function prefetchApi(path: string): Promise<unknown> {
  return http(path);
}

function clearStoredSession() {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem('ouonex_admin_role');
    localStorage.removeItem('ouonex_admin_user');
  }
}

function handleAuthFailure(status: number, path: string) {
  if (status === 401 && !path.includes('/auth/login')) {
    clearStoredSession();
    invalidateCache();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ouonex:unauthorized'));
    }
  }
}

function authHeaders(): Record<string, string> {
  const token = currentToken();
  return token ? {
    Authorization: `Bearer ${token}`,
    'X-Authorization': `Bearer ${token}`
  } : {};
}

async function request<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  devLog(`${method} ${path}`);
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...authHeaders() },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    credentials: 'include',
  });
  if (!res.ok) {
    handleAuthFailure(res.status, path);
    throw await toApiError(res, method, path);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

function fetchRequest<T>(path: string): Promise<T> {
  return request<T>('GET', path);
}

async function http<T>(path: string, options?: { skipCache?: boolean }): Promise<T> {
  const cacheKey = `${tokenScope()}|GET:${path}`;

  // 1. Check in-memory cache for instant 0ms return
  if (!options?.skipCache && memoryCache.has(cacheKey)) {
    const entry = memoryCache.get(cacheKey) as CacheEntry<T>;
    const age = Date.now() - entry.timestamp;

    if (age < CACHE_TTL_MS) {
      // Background silent revalidation if older than threshold
      if (age > REVALIDATE_AFTER_MS && !pendingRequests.has(cacheKey)) {
        const bgPromise = fetchRequest<T>(path)
          .then(fresh => {
            memoryCache.set(cacheKey, { data: fresh, timestamp: Date.now() });
            return fresh;
          })
          .catch(err => {
            // Stale data stays on screen; the next foreground load will surface the error.
            devLog(`background revalidate failed for ${path}`, err instanceof ApiError ? err.status : err);
          })
          .finally(() => {
            pendingRequests.delete(cacheKey);
          });
        pendingRequests.set(cacheKey, bgPromise);
      }
      return entry.data;
    }
  }

  // 2. Request deduplication for simultaneous calls
  if (pendingRequests.has(cacheKey)) {
    return pendingRequests.get(cacheKey) as Promise<T>;
  }

  const reqPromise = fetchRequest<T>(path)
    .then(data => {
      memoryCache.set(cacheKey, { data, timestamp: Date.now() });
      return data;
    })
    .finally(() => {
      pendingRequests.delete(cacheKey);
    });

  pendingRequests.set(cacheKey, reqPromise);
  return reqPromise;
}

function httpPost<T>(path: string, body?: unknown): Promise<T> {
  autoInvalidateCache(path);
  return request<T>('POST', path, body);
}

function httpPut<T>(path: string, body?: unknown): Promise<T> {
  autoInvalidateCache(path);
  return request<T>('PUT', path, body);
}

function httpDelete<T>(path: string, body?: unknown): Promise<T> {
  autoInvalidateCache(path);
  return request<T>('DELETE', path, body);
}

/** Normalises list responses (array or {data, meta}) into Paginated<T>. */
function toPaginated<T>(r: Loose, perPage = 10): Paginated<T> {
  if (Array.isArray(r)) return { data: r, meta: { page: 1, per_page: r.length, total: r.length } };
  if (r && Array.isArray(r.data)) {
    const meta = r.meta ?? {};
    return {
      data: r.data,
      meta: {
        page: Number(meta.page ?? meta.current_page ?? 1),
        per_page: Number(meta.per_page ?? perPage),
        total: Number(meta.total ?? r.data.length),
      },
    };
  }
  return { data: [], meta: { page: 1, per_page: perPage, total: 0 } };
}

/** Local Store ids are numeric server-side; DataTable rows need string ids. */
function withStringId<T extends { id: string }>(row: Loose): T {
  return { ...(row ?? {}), id: String(row?.id ?? '') } as T;
}
function unwrapData<T>(r: Loose): T {
  return (r && typeof r === 'object' && 'data' in r && r.data && !Array.isArray(r.data) ? r.data : r) as T;
}

/** C11: product scope for every /admin/users* call. */
export type UserProduct = Product | 'all';
function userProductParam(product?: string): string | undefined {
  return product && product !== 'all' ? product : undefined;
}

/** Admin settings as returned by GET /admin/settings (C11: {data, effective}). */
/** Dawaty template as returned by GET /admin/dawaty/templates (DawatyBE registry + admin switch). */
export interface DawatyTemplate {
  template_id: string;
  name_ar: string;
  name_en: string;
  preview_badge?: string;
  occasions: string[];
  web_param: string;
  aliases?: string[];
  is_active: boolean;
  display_order?: number;
}

/** C17: offer row as returned by /admin/offers (dates are ISO with the Cairo offset). */
export type OfferApp = 'digital_menu' | 'dawaty' | 'cv_maker';
export type OfferTheme = 'default' | 'new_year';
export type OfferStatus = 'active' | 'scheduled' | 'ended' | 'disabled';
export interface Offer {
  id: string;
  app: OfferApp;
  plan: string;
  title_ar: string;
  title_en: string;
  subtitle_ar: string | null;
  subtitle_en: string | null;
  theme?: OfferTheme;
  offer_price: number;
  regular_price: number;
  savings: number;
  discount_percent: number;
  starts_at: string;
  ends_at: string;
  is_enabled: boolean;
  status: OfferStatus;
  orders_count: number;
  approved_orders_count: number;
  revenue: number;
  created_at?: string | null;
  updated_at?: string | null;
}
export interface OfferPayload {
  app: OfferApp;
  plan: string;
  title_ar: string;
  title_en: string;
  subtitle_ar?: string | null;
  subtitle_en?: string | null;
  theme?: OfferTheme;
  offer_price: number;
  /** Cairo wall time "YYYY-MM-DDTHH:mm" (no offset) or ISO with an offset. */
  starts_at: string;
  ends_at: string;
  is_enabled: boolean;
  notify?: boolean;
}
export interface OfferList extends Paginated<Offer> {
  regularPrices: Partial<Record<OfferApp, Record<string, number>>>;
}
export interface OfferNotification { sent: boolean; status: string; topics: string[] }

function toOffer(row: Loose): Offer {
  return {
    ...(row ?? {}),
    id: String(row?.id ?? ''),
    offer_price: Number(row?.offer_price ?? 0),
    regular_price: Number(row?.regular_price ?? 0),
    savings: Number(row?.savings ?? 0),
    discount_percent: Number(row?.discount_percent ?? 0),
    orders_count: Number(row?.orders_count ?? 0),
    approved_orders_count: Number(row?.approved_orders_count ?? 0),
    revenue: Number(row?.revenue ?? 0),
  } as Offer;
}

export interface AdminSettingsResponse {
  data: Record<string, Loose>;
  effective: Record<string, Loose>;
}

function delay<T>(v: T, ms = 350): Promise<T> {
  return new Promise(r => setTimeout(() => r(v), ms));
}

// Helper to build query string from object, ignoring undefined/null values
function qs(params?: Record<string, unknown>): string {
  if (!params) return '';
  const filtered = Object.fromEntries(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => [k, String(v)])
  );
  const str = new URLSearchParams(filtered).toString();
  return str ? `?${str}` : '';
}

export const api = {
  isMock: MOCK,

  overview: {
    kpis: (): Promise<OverviewKPIs> =>
      MOCK ? mocked(m => m.overviewKPIs) : http('/admin/stats/overview'),
    revenueTrend: (days: number): Promise<RevenuePoint[]> =>
      MOCK ? mocked(m => m.revenueTrend(days)) : http(`/admin/stats/revenue${qs({ period: `${days}d` })}`),
    userGrowth: (days: number): Promise<UserGrowthPoint[]> =>
      MOCK ? mocked(m => m.userGrowthTrend(days)) : http(`/admin/stats/users${qs({ period: `${days}d` })}`),
    comparison: (): Promise<ProductComparison[]> =>
      MOCK ? mocked(m => m.productComparison) : http('/admin/stats/comparison'),
    activity: (): Promise<ActivityItem[]> =>
      MOCK ? mocked(m => m.recentActivity) : http('/admin/stats/activity'),
  },

  auth: {
    /** C11/INT-15: login; on 403 TWO_FACTOR_REQUIRED the caller resends with two_factor_code. */
    login: (email: string, password: string, two_factor_code?: string): Promise<Loose> =>
      request('POST', '/admin/auth/login', two_factor_code ? { email, password, two_factor_code } : { email, password }),
    /** SEC-12: revoke the current Sanctum token server-side. */
    me: (): Promise<{ data?: { admin?: import('./types').AdminUser } }> => http('/admin/auth/me'),
    logout: (): Promise<unknown> => request('POST', '/admin/auth/logout'),
  },

  payments: {
    list: (f?: { product?: Product; status?: string; search?: string; from?: string; to?: string; page?: number; per_page?: number }): Promise<Paginated<Payment>> =>
      MOCK ? mocked(m => m.payments(f)) : http<Loose>(`/admin/payments${qs(f as Record<string, unknown>)}`).then(r => toPaginated<Payment>(r, f?.per_page ?? 10)),
    /** DASH-04: paginated pending-review queue; use meta.total for counts. */
    pending: (f?: { page?: number; per_page?: number; product?: Product; search?: string }): Promise<Paginated<Payment>> =>
      MOCK
        ? mocked(m => { const d = m.pendingPayments(); return { data: d, meta: { page: 1, per_page: d.length, total: d.length } }; })
        : http<Loose>(`/admin/payments${qs({ status: 'pending_review', page: f?.page ?? 1, per_page: f?.per_page ?? 10, product: f?.product, search: f?.search })}`).then(r => toPaginated<Payment>(r, f?.per_page ?? 10)),
    /** C11/PAY-14: pass allow_overpayment=true after the admin confirms an overpaid order. */
    approve: (id: string, _actor: string, opts?: { allow_overpayment?: boolean }): Promise<Payment | undefined> =>
      MOCK ? mocked(m => m.approvePayment(id, _actor)) : httpPost(`/admin/payments/${id}/review`, opts?.allow_overpayment ? { action: 'approve', allow_overpayment: true } : { action: 'approve' }),
    reject: (id: string, reason: string, _actor: string): Promise<Payment | undefined> =>
      MOCK ? mocked(m => m.rejectPayment(id, reason, _actor)) : httpPost(`/admin/payments/${id}/review`, { action: 'reject', reason, rejection_reason: reason }),
  },

  dawaty: {
    /** All templates with their enable switch (disabled ones are hidden from the public site). */
    templates: (): Promise<DawatyTemplate[]> =>
      MOCK
        ? delay<DawatyTemplate[]>([{ template_id: 'envelope_romantic', name_ar: 'المغلف الرومانسي', name_en: 'Romantic Envelope', occasions: ['wedding'], web_param: 'envelope_romantic_orig', is_active: true, display_order: 1 }])
        : http<Loose>('/admin/dawaty/templates', { skipCache: true }).then(r => {
            // Backend sends {data: [...]} (unwrapData keeps array-valued `data` wrapped).
            const list = Array.isArray(r) ? r : Array.isArray(r?.data) ? r.data : Array.isArray(r?.data?.data) ? r.data.data : [];
            return list as DawatyTemplate[];
          }),
    toggleTemplate: (templateId: string, isActive: boolean): Promise<Loose> =>
      MOCK ? delay({ data: { template_id: templateId, is_active: isActive } }) : httpPost(`/admin/dawaty/templates/${encodeURIComponent(templateId)}/toggle`, { is_active: isActive }),
    invitations: (f?: { status?: string; page?: number; per_page?: number; search?: string }): Promise<Paginated<Invitation>> =>
      MOCK ? mocked(m => m.invitations(f)) : http(`/admin/dawaty/invitations${qs(f as Record<string, unknown>)}`),
    invitation: (id: string): Promise<Invitation | undefined> =>
      MOCK ? mocked(m => m.invitationDetail(id)) : http<{ data: Invitation }>(`/admin/dawaty/invitations/${id}`).then(r => (r && 'data' in r && r.data ? r.data : (r as unknown as Invitation))),
    update: (id: string, data: Record<string, unknown>): Promise<{ message: string; data: Invitation }> =>
      httpPost<{ message: string; data: Invitation }>(`/admin/dawaty/invitations/${id}`, data),
    delete: (id: string): Promise<Loose> =>
      httpDelete(`/admin/dawaty/invitations/${id}`),
    bulkDelete: (ids: string[]): Promise<Loose> =>
      httpPost('/admin/dawaty/invitations/bulk-delete', { ids }),
    togglePublish: (id: string): Promise<{ message: string; data: Invitation }> =>
      MOCK ? mocked(m => m.togglePublishInvitation(id)) : httpPost<{ message: string; data: Invitation }>(`/admin/dawaty/invitations/${id}/toggle-publish`),
  },

  // Local Brand Store: Core proxies /admin/local-store/* to the isolated store backend
  // (503 LOCAL_STORE_SERVICE_UNAVAILABLE when it is unreachable).
  localStore: {
    stats: (): Promise<LocalStoreStats> =>
      MOCK ? mocked(m => m.localStoreStats) : http<Loose>('/admin/local-store/stats').then(r => unwrapData<LocalStoreStats>(r)),
    stores: (f?: { status?: string; subscription?: string; search?: string; page?: number; per_page?: number }): Promise<Paginated<LocalStoreRow>> =>
      MOCK
        ? mocked(m => m.localStores(f))
        : http<Loose>(`/admin/local-store/stores${qs(f as Record<string, unknown>)}`).then(r => {
            const p = toPaginated<Loose>(r, f?.per_page ?? 10);
            return { ...p, data: p.data.map(row => withStringId<LocalStoreRow>(row)) };
          }),
    store: (id: string): Promise<LocalStoreRow> =>
      MOCK ? mocked(m => m.localStoreDetail(id)) : http<Loose>(`/admin/local-store/stores/${id}`, { skipCache: true }).then(r => {
        const row = withStringId<LocalStoreRow>(unwrapData<Loose>(r));
        if (Array.isArray(row.payments)) row.payments = row.payments.map(p => withStringId<LocalStorePayment>(p));
        return row;
      }),
    suspend: (id: string, reason: string): Promise<Loose> =>
      MOCK ? delay({ data: { id, status: 'suspended', suspension_reason: reason } }) : httpPost(`/admin/local-store/stores/${id}/suspend`, { reason }),
    unsuspend: (id: string): Promise<Loose> =>
      MOCK ? delay({ data: { id, status: 'active' } }) : httpPost(`/admin/local-store/stores/${id}/unsuspend`),
    activateSubscription: (id: string, data: { plan?: 'monthly' | 'yearly' | 'custom'; duration_days?: number; mode?: 'extend' | 'reset'; expires_at?: string }): Promise<Loose> =>
      MOCK ? delay({ data: { id, status: 'active' } }) : httpPost(`/admin/local-store/stores/${id}/activate-subscription`, data),
    payments: (f?: { status?: string; page?: number; per_page?: number }): Promise<Paginated<LocalStorePayment>> =>
      MOCK
        ? mocked(m => m.localStorePayments(f))
        : http<Loose>(`/admin/local-store/payments${qs(f as Record<string, unknown>)}`).then(r => {
            const p = toPaginated<Loose>(r, f?.per_page ?? 10);
            return { ...p, data: p.data.map(row => withStringId<LocalStorePayment>(row)) };
          }),
    approvePayment: (id: string, note?: string): Promise<Loose> =>
      MOCK ? delay({ data: { id, status: 'approved' } }) : httpPost(`/admin/local-store/payments/${id}/approve`, note ? { note } : {}),
    rejectPayment: (id: string, reason: string): Promise<Loose> =>
      MOCK ? delay({ data: { id, status: 'rejected', rejection_reason: reason } }) : httpPost(`/admin/local-store/payments/${id}/reject`, { reason }),
  },

  digitalMenu: {
    restaurants: (f?: { status?: string; subscription_filter?: string; owner_id?: string; page?: number; per_page?: number }): Promise<Paginated<Restaurant>> =>
      MOCK ? mocked(m => m.restaurants(f)) : http(`/admin/digital-menu/restaurants${qs(f as Record<string, unknown>)}`),
    restaurant: (id: string): Promise<Restaurant | undefined> =>
      MOCK ? mocked(m => m.restaurantDetail(id)) : http<{ data: Restaurant }>(`/admin/digital-menu/restaurants/${id}`).then(r => (r && typeof r === 'object' && 'data' in r && r.data ? (r as Loose).data : (r as unknown as Restaurant))),
    update: (id: string, data: Record<string, unknown>): Promise<{ status: string; message: string; data: Restaurant }> =>
      httpPost<{ status: string; message: string; data: Restaurant }>(`/admin/digital-menu/restaurants/${id}`, data),
    delete: (id: string): Promise<Loose> =>
      httpDelete(`/admin/digital-menu/restaurants/${id}`),
    bulkDelete: (ids: string[]): Promise<Loose> =>
      httpPost('/admin/digital-menu/restaurants/bulk-delete', { ids }),
    impersonate: (id: string): Promise<{ status: string; data: Loose }> =>
      httpPost(`/admin/digital-menu/restaurants/${id}/impersonate`),
    assign: (id: string, assigned_admin_id: string | null): Promise<Loose> =>
      httpPost(`/admin/digital-menu/restaurants/${id}/assign`, { assigned_admin_id }),
    /** C11/DASH-03: only flips is_menu_published; 422 ACCESS_EXPIRED / TRIAL_PENDING when not allowed. */
    togglePublish: (id: string): Promise<{ status: string; message: string; data: Partial<Restaurant> & { id: string; menu_published?: boolean; is_menu_published?: boolean } }> =>
      httpPost(`/admin/digital-menu/restaurants/${id}/toggle-publish`),
    /** C9: signed 1-hour preview link for unpublished/expired menus. */
    previewLink: (id: string): Promise<string> =>
      http<Loose>(`/admin/restaurants/${id}/preview-link`, { skipCache: true }).then(r => String(r?.data?.url ?? r?.url ?? '')),
    activateSubscription: (
      id: string,
      planOrOptions:
        | string
        | {
            plan?: string;
            pricing_tier?: 'monthly' | 'yearly_offer' | 'yearly_regular' | 'custom';
            duration_days?: number;
            expires_at?: string;
            mode?: 'extend' | 'reset';
            record_payment?: boolean;
            amount?: number;
            currency?: string;
            note?: string;
          } = 'monthly'
    ): Promise<{ status: string; message: string; data: { restaurant?: Restaurant; subscription?: RestaurantSubscription } }> =>
      httpPost(`/admin/digital-menu/restaurants/${id}/renew-subscription`, typeof planOrOptions === 'string' ? { plan: planOrOptions } : planOrOptions),
    extendGrace: (
      id: string,
      data?: { grace_days?: number; note?: string }
    ): Promise<{ status: string; message: string; data: { restaurant?: Restaurant; subscription?: RestaurantSubscription } }> =>
      httpPost(`/admin/digital-menu/restaurants/${id}/extend-grace`, data ?? {}),
    orders: (f?: { status?: string; page?: number; per_page?: number }): Promise<Paginated<Order>> =>
      MOCK ? mocked(m => m.orders(f)) : http(`/admin/digital-menu/orders${qs(f as Record<string, unknown>)}`),
  },

  ai: {
    /** INT-16: filters sent as the backend reads them (status, from, to, product, page, per_page). */
    scans: (f?: { from?: string; to?: string; product?: Product; status?: string; page?: number; per_page?: number }): Promise<Paginated<AIScan>> =>
      MOCK ? mocked(m => m.aiScans(f)) : http<Loose>(`/admin/ai/usage${qs({ ...f, status: f?.status && f.status !== 'all' ? f.status : undefined } as Record<string, unknown>)}`).then(r => toPaginated<AIScan>(r, f?.per_page ?? 10)),
    summary: (f?: { from?: string; to?: string }): Promise<AIUsageSummary> =>
      MOCK ? mocked(m => m.aiUsageSummary()) : http(`/admin/ai/usage/summary${qs(f as Record<string, unknown>)}`),
    keys: {
      list: (): Promise<{ status: string; data: AiApiKey[] }> =>
        http('/admin/ai/keys'),
      create: (data: { account_label: string; api_key: string; priority?: number; provider?: string }): Promise<{ status: string; message: string; data: AiApiKey }> =>
        httpPost('/admin/ai/keys', data),
      update: (id: string, data: { account_label?: string; api_key?: string; priority?: number; is_active?: boolean }): Promise<{ status: string; message: string; data: AiApiKey }> =>
        httpPut(`/admin/ai/keys/${id}`, data),
      delete: (id: string): Promise<{ status: string; message: string }> =>
        httpDelete(`/admin/ai/keys/${id}`),
      resetCooldown: (id: string): Promise<{ status: string; message: string; data: Loose }> =>
        httpPost(`/admin/ai/keys/${id}/reset-cooldown`),
      test: (api_key: string, provider?: string): Promise<{ success: boolean; message: string }> =>
        httpPost('/admin/ai/keys/test', { api_key, provider }),
    },
  },

  audit: {
    list: (f?: { from?: string; to?: string; page?: number; per_page?: number }): Promise<Paginated<AuditLogEntry>> =>
      MOCK ? mocked(m => m.auditLogEntries(f)) : http(`/admin/audit-log${qs(f as Record<string, unknown>)}`),
  },

  // C11: every /admin/users* call carries `product`; product=dawaty is served by DawatyBE only.
  users: {
    search: (q: string, page?: number, product?: string, status?: string, per_page?: number): Promise<Paginated<UserSearchResult>> =>
      MOCK ? mocked(m => m.searchUsers(q, page, per_page ?? 10, product, status)) : http<Loose>(`/admin/users${qs({ search: q, page: page ?? 1, per_page, product: userProductParam(product), status })}`).then(r => toPaginated<UserSearchResult>(r, per_page ?? 10)),
    detail: (id: string, product?: string): Promise<UserSearchResult | undefined> =>
      MOCK ? mocked(m => m.userDetail(id)) : http<Loose>(`/admin/users/${id}${qs({ product: userProductParam(product) })}`).then(r => (r && typeof r === 'object' && 'data' in r && r.data && !Array.isArray(r.data) ? r.data : r)),
    create: (data: Record<string, unknown>): Promise<{ status: string; message: string; data: UserSearchResult }> =>
      MOCK ? delay({ status: 'success', message: 'User created', data: { id: `usr_${Date.now()}`, name: String(data.name), email: String(data.email), phone: String(data.phone || ''), products: [data.product as Product || 'digital_menu'], status: (data.status as Loose) || 'active', payment_count: 0, pending_count: 0, joined_at: new Date().toISOString(), activity: [], payments: [] } }) : httpPost(`/admin/users${qs({ product: userProductParam(data.product as string) })}`, data),
    update: (id: string, data: Record<string, unknown>, product?: string): Promise<{ status: string; message: string; data: Loose }> =>
      MOCK ? mocked(m => m.updateMockUser(id, data)) : httpPost<{ status: string; message: string; data: Loose }>(`/admin/users/${id}${qs({ product: userProductParam(product) })}`, { ...data, product: userProductParam(product) }),
    delete: (id: string, product?: string): Promise<{ status: string; message: string }> =>
      MOCK ? delay({ status: 'success', message: 'User deleted' }) : httpDelete(`/admin/users/${id}${qs({ product: userProductParam(product) })}`),
    toggleStatus: (id: string, status?: string, product?: string): Promise<{ status: string; message: string; data: Loose }> =>
      MOCK ? delay({ status: 'success', message: 'Status updated', data: { id, status } }) : httpPost(`/admin/users/${id}/toggle-status${qs({ product: userProductParam(product) })}`, { status, product: userProductParam(product) }),
    impersonate: (id: string, product?: string): Promise<{ status: string; data: Loose }> =>
      httpPost(`/admin/users/${id}/impersonate${qs({ product: userProductParam(product) })}`, { product: userProductParam(product) }),
    assign: (id: string, assigned_admin_id: string | null, product?: string): Promise<Loose> =>
      httpPost(`/admin/users/${id}/assign${qs({ product: userProductParam(product) })}`, { assigned_admin_id, product: userProductParam(product) }),
  },

  team: {
    list: (): Promise<TeamMember[]> =>
      MOCK ? mocked(m => m.teamMembers) : http('/admin/team'),
    create: (data: { name: string; email: string; password: string; role: Role; permissions?: string[]; assigned_apps?: string[]; phone?: string }): Promise<Loose> =>
      httpPost('/admin/team', data),
    update: (id: string, data: Partial<{ name: string; email: string; password?: string; role: Role; permissions: string[]; assigned_apps: string[]; status: 'active' | 'inactive'; phone?: string }>): Promise<Loose> =>
      httpPut(`/admin/team/${id}`, data),
    delete: (id: string): Promise<Loose> =>
      httpDelete(`/admin/team/${id}`),
    health: (): Promise<HealthIndicator[]> =>
      MOCK ? mocked(m => m.healthIndicators) : http<Loose>('/admin/health', { skipCache: true }).then(r => (Array.isArray(r) ? r : Array.isArray(r?.data) ? r.data : [])),
    serverMetrics: (): Promise<ServerMetrics> =>
      MOCK ? mocked(m => m.mockServerMetrics) : http<Loose>('/admin/server/metrics', { skipCache: true }).then(r => (r && typeof r === 'object' && 'data' in r && r.data ? r.data : r)),
  },

  staffBilling: {
    me: (): Promise<Loose> => http('/admin/staff-billing/me', { skipCache: true }),
    overview: (): Promise<Loose> => http('/admin/staff-billing/overview', { skipCache: true }),
    show: (id: string): Promise<Loose> => http(`/admin/staff-billing/${id}`, { skipCache: true }),
    updatePricing: (id: string, data: {
      credit_limit?: number | null;
      digital_menu?: {
        monthly_customer_price?: number;
        monthly_company_share?: number;
        yearly_offer_customer_price?: number;
        yearly_offer_company_share?: number;
        yearly_regular_customer_price?: number;
        yearly_regular_company_share?: number;
        offer_active?: boolean;
      };
    }): Promise<Loose> => httpPut(`/admin/staff-billing/${id}/pricing`, data),
    settle: (id: string, data: { direction: 'settlement_to_company' | 'payout_to_staff'; amount: number; note?: string }): Promise<Loose> =>
      httpPost(`/admin/staff-billing/${id}/settle`, data),
  },

  crashlytics: {
    overview: (): Promise<Loose> => http('/admin/crashlytics/overview', { skipCache: true }),
    issues: (f?: { app_id?: string; platform?: string; severity?: string; status?: string; search?: string; page?: number; per_page?: number }): Promise<Loose> =>
      http(`/admin/crashlytics/issues${qs(f as Record<string, unknown>)}`, { skipCache: true }),
    updateStatus: (id: string, status: 'open' | 'investigating' | 'resolved' | 'ignored'): Promise<Loose> =>
      request('PATCH', `/admin/crashlytics/issues/${id}`, { status }),
    delete: (id: string): Promise<Loose> => httpDelete(`/admin/crashlytics/issues/${id}`),
  },

  settings: {
    /**
     * C11: GET /admin/settings -> {data, effective}. `data` is the stored values (the only
     * thing the dashboard edits/saves); `effective` reflects kill-switch overrides.
     * Older backends return a flat object; it is treated as both data and effective.
     */
    get: (): Promise<AdminSettingsResponse> =>
      (MOCK
        ? delay<Loose>({ dashboard_name: 'Ouonex Dashboard', timezone: 'Africa/Cairo', currency: 'EGP', menu_price_monthly: 100, menu_price_yearly: 1000, menu_free_mode: false, dawaty_invitation_price: 150, dawaty_free_mode: false, qr_me_free_mode: false })
        : http<Loose>('/admin/settings', { skipCache: true })
      ).then(r => {
        if (r && typeof r === 'object' && r.data && typeof r.data === 'object' && !Array.isArray(r.data)) {
          return { data: r.data, effective: (r.effective && typeof r.effective === 'object') ? r.effective : r.data };
        }
        const flat = (r && typeof r === 'object') ? r : {};
        return { data: flat, effective: flat };
      }),
    save: (values: Record<string, unknown>): Promise<{ ok: boolean }> =>
      MOCK ? delay({ ok: true }) : httpPost('/admin/settings', values),
  },

  notifications: {
    send: (payload: {
      appId: string;
      title?: string;
      body?: string;
      title_ar?: string;
      body_ar?: string;
      title_en?: string;
      body_en?: string;
      target?: string;
      deep_link?: string;
    }): Promise<Loose> =>
      MOCK ? delay({ status: 'success', data: { id: 'mock_1', ...payload, sent_at: new Date().toISOString() } }) : httpPost('/admin/notifications/send', {
        app_id: payload.appId,
        title: payload.title,
        body: payload.body,
        title_ar: payload.title_ar,
        body_ar: payload.body_ar,
        title_en: payload.title_en,
        body_en: payload.body_en,
        target: payload.target || 'all',
        deep_link: payload.deep_link,
      }),
    history: (appId: string): Promise<{ data: Loose[] }> =>
      MOCK ? delay({ data: [] }) : http(`/admin/notifications/history?app_id=${appId}`),
  },

  website: {
    getContent: (): Promise<WebsiteContent> =>
      MOCK ? mocked(m => m.websiteContent) : http('/admin/website/content'),
    updateContent: (content: WebsiteContent): Promise<{ ok: boolean }> =>
      MOCK ? delay({ ok: true }) : httpPost('/admin/website/content', content),
  },

  analytics: {
    overview: (product = 'all', period = '7d'): Promise<Loose> =>
      http(`/admin/analytics/overview?product=${product}&period=${period}`),
    traffic: (period = '7d'): Promise<Loose> =>
      http(`/admin/analytics/traffic?period=${period}`),
    peakHours: (): Promise<Loose> =>
      http('/admin/analytics/peak-hours'),
    topPerformers: (): Promise<Loose> =>
      http('/admin/analytics/top-performers'),
    funnel: (): Promise<Loose> =>
      http('/admin/analytics/funnel'),
  },

  support: {
    overview: (): Promise<{ status: string; data: { pending_deletions: number; open_tickets: number; total_tickets: number; unread_badge: number } }> =>
      http('/admin/support/overview'),
    tickets: (f?: { status?: string; app?: string; page?: number; per_page?: number }): Promise<Loose> =>
      http(`/admin/support/tickets${qs(f as Record<string, unknown>)}`),
    updateTicket: (id: string | number, data: string | { status?: string; admin_reply?: string }): Promise<Loose> =>
      httpPut(`/admin/support/tickets/${id}`, typeof data === 'string' ? { status: data } : data),
    deletionRequests: (f?: { status?: string; app?: string; page?: number; per_page?: number }): Promise<Loose> =>
      http(`/admin/support/deletion-requests${qs(f as Record<string, unknown>)}`),
    executeDeletion: (id: string | number): Promise<Loose> =>
      httpPost(`/admin/support/deletion-requests/${id}/execute`),
    dismissDeletion: (id: string | number): Promise<Loose> =>
      httpPost(`/admin/support/deletion-requests/${id}/dismiss`),
  },

  qrMe: {
    stats: (): Promise<{ status: string; data: { total_qrs: number; total_scans: number; scans_today: number; scans_last_7_days: number; active_users: number; paid_unlocks: number; custom_colors_count: number; custom_profiles_count: number; by_type: Array<{ label: string; count: number; pct: number }> } }> =>
      http('/admin/qr-me/stats'),
    list: (params?: { page?: number; per_page?: number; search?: string; type?: string }): Promise<Loose> =>
      http(`/admin/qr-me/list${qs(params as Record<string, unknown>)}`),
  },

  cvMaker: {
    stats: (): Promise<{ status: string; data: { total_resumes: number; total_exports: number; paid_unlocks: number; active_users: number; templates: Array<{ name: string; count: number; percentage: number }>; template_sales: Array<{ name: string; purchases_count: number; creations_count: number; downloads_count: number; purchase_share: number; creation_share: number }>; categories: Array<{ name: string; count: number; percentage: number }> } }> =>
      http('/admin/cv-maker/stats'),
    list: (params?: { page?: number; per_page?: number; search?: string; template?: string }): Promise<Loose> =>
      http(`/admin/cv-maker/list${qs(params as Record<string, unknown>)}`),
  },

  partners: {
    list: (params?: { search?: string; status?: string }): Promise<{ status: string; data: PartnerItem[]; summary: PartnerSummary }> =>
      http(`/admin/partners${qs(params as Record<string, unknown>)}`, { skipCache: true }),
    detail: (id: number): Promise<{ status: string; data: PartnerDetail }> =>
      http(`/admin/partners/${id}`, { skipCache: true }),
    create: (payload: {
      name: string;
      email: string;
      password: string;
      phone?: string;
      referral_code?: string;
      credit_limit?: number;
      can_manual_activate?: boolean;
      settlement_day?: string;
      discount_percent?: number;
      discount_bearer?: 'company' | 'shared';
      notes?: string;
      rates?: PartnerRate[];
    }): Promise<{ status: string; data: PartnerItem }> =>
      httpPost('/admin/partners', payload),
    update: (id: number, payload: {
      name?: string;
      email?: string;
      password?: string;
      phone?: string;
      referral_code?: string;
      status?: 'active' | 'suspended';
      credit_limit?: number;
      can_manual_activate?: boolean;
      settlement_day?: string;
      discount_percent?: number;
      discount_bearer?: 'company' | 'shared';
      notes?: string;
      rates?: PartnerRate[];
    }): Promise<{ status: string; data: PartnerItem }> =>
      httpPut(`/admin/partners/${id}`, payload),
    settlement: (id: number, payload: { kind: 'payout' | 'collection'; amount: number; note?: string; receipt_url?: string }): Promise<Loose> =>
      httpPost(`/admin/partners/${id}/settlement`, payload),
    toggleLock: (id: number, locked: boolean, reason?: string): Promise<{ status: string; data: PartnerItem }> =>
      httpPost(`/admin/partners/${id}/toggle-lock`, { locked, reason }),
  },

  offers: {
    list: (params?: { app?: string; status?: string; page?: number; per_page?: number }): Promise<OfferList> =>
      http<Loose>(`/admin/offers${qs(params as Record<string, unknown>)}`, { skipCache: true }).then(r => ({
        ...toPaginated<Loose>(r, params?.per_page ?? 20),
        data: (Array.isArray(r?.data) ? r.data : []).map(toOffer),
        regularPrices: (r?.meta?.regular_prices ?? {}) as OfferList['regularPrices'],
      })),
    create: (payload: OfferPayload): Promise<{ data: Offer; notification: OfferNotification | null }> =>
      httpPost<Loose>('/admin/offers', payload).then(r => ({ data: toOffer(r?.data), notification: r?.notification ?? null })),
    update: (id: string, payload: Partial<OfferPayload>): Promise<{ data: Offer; notification: OfferNotification | null }> =>
      httpPut<Loose>(`/admin/offers/${id}`, payload).then(r => ({ data: toOffer(r?.data), notification: r?.notification ?? null })),
    toggle: (id: string): Promise<Offer> =>
      httpPost<Loose>(`/admin/offers/${id}/toggle`).then(r => toOffer(r?.data)),
    remove: (id: string): Promise<void> =>
      httpDelete<Loose>(`/admin/offers/${id}`).then(() => undefined),
  },

  partnerPortal: {
    dashboard: (): Promise<{ status: string; data: { partner: PartnerItem & { total_credits: number; total_debits: number; customers_count: number } } }> =>
      http('/admin/partner/dashboard', { skipCache: true }),
    customers: (params?: { search?: string }): Promise<{ status: string; data: PartnerCustomer[] }> =>
      http(`/admin/partner/customers${qs(params as Record<string, unknown>)}`, { skipCache: true }),
    createCustomer: (payload: {
      name: string;
      email: string;
      password: string;
      phone?: string;
      store_name: string;
      website_language?: string;
    }): Promise<{ status: string; data: PartnerCustomer }> =>
      httpPost('/admin/partner/customers', payload),
    activateCustomer: (restaurantId: number, payload: {
      plan: 'monthly' | 'yearly' | 'custom';
      duration_days?: number;
      amount?: number;
      note?: string;
    }): Promise<Loose> =>
      httpPost(`/admin/partner/customers/${restaurantId}/activate`, payload),
    ledger: (): Promise<{ status: string; data: PartnerLedgerEntry[]; summary: { net_balance: number; current_debt: number; credit_limit: number; remaining_credit: number } }> =>
      http('/admin/partner/ledger', { skipCache: true }),
    auditLogs: (): Promise<{ status: string; data: PartnerAuditEntry[] }> =>
      http('/admin/partner/audit-logs', { skipCache: true }),
  },

  system: {
    /** INT-16: real metrics from GET /admin/server/metrics (no hardcoded values). */
    serverMetrics: (): Promise<ServerMetrics> =>
      MOCK ? mocked(m => m.mockServerMetrics) : http<Loose>('/admin/server/metrics', { skipCache: true }).then(r => (r && typeof r === 'object' && 'data' in r && r.data ? r.data : r)),
    clearCache: (): Promise<{ status: string; message: string }> => httpPost('/admin/system/clear-cache'),
  },

  // INT-16: there is no Crashlytics backend integration; the Crashlytics page renders an
  // honest "not connected" state instead of calling non-existent endpoints.

  prefetch: (path: string): Promise<unknown> => prefetchApi(path),
  invalidateCache: (pattern?: string | RegExp): void => invalidateCache(pattern),
};

