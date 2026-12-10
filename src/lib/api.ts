// Single typed API client. Set VITE_API_BASE_URL in .env.local to go live.
// All components import from here — never scatter fetch calls in components.

import type {
  OverviewKPIs, RevenuePoint, UserGrowthPoint, ProductComparison,
  ActivityItem, Payment, Invitation, Restaurant, RestaurantSubscription, Order, AIScan,
  AIUsageSummary, AuditLogEntry, TeamMember, HealthIndicator,
  UserSearchResult, Paginated, Product, WebsiteContent, Role, AiApiKey,
  ServerMetrics, CrashlyticsError,
} from './types';

import * as mock from './mock-data';

const MOCK = false;
const BASE = import.meta.env.VITE_API_BASE_URL || 'https://api.ouonex.com/api/v1';

// In-Memory SWR (Stale-While-Revalidate) Cache Engine
interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const pendingRequests = new Map<string, Promise<unknown>>();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes fresh cache TTL
const REVALIDATE_AFTER_MS = 90 * 1000; // Background silent refresh if older than 90s

export function invalidateCache(pattern?: string | RegExp): void {
  if (!pattern) {
    memoryCache.clear();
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
  const domain = segments[0];
  if (domain) {
    invalidateCache(domain);
    if (path.includes('payment') || path.includes('subscri') || path.includes('order')) {
      invalidateCache('overview');
      invalidateCache('finance');
    }
  } else {
    invalidateCache();
  }
}

export function prefetchApi(path: string): Promise<unknown> {
  return http(path);
}


function handleAuthFailure(status: number, path: string) {
  if (status === 401 && !path.includes('/auth/login')) {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('ouonex_admin_token');
      localStorage.removeItem('ouonex_admin_role');
      localStorage.removeItem('ouonex_admin_user');
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ouonex:unauthorized'));
    }
  }
}

function authHeaders(): Record<string, string> {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('ouonex_admin_token') : null;
  return token ? { 
    Authorization: `Bearer ${token}`,
    'X-Authorization': `Bearer ${token}`
  } : {};
}

async function fetchRequest<T>(path: string): Promise<T> {
  console.log(`🚀 [API Request] GET ${BASE}${path}`);
  try {
    const res = await fetch(`${BASE}${path}`, {
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      credentials: 'include',
    });
    if (!res.ok) {
      handleAuthFailure(res.status, path);
      console.error(`❌ [API Error] GET ${BASE}${path} -> Status ${res.status}`);
      throw new Error(`API ${res.status} on ${path}`);
    }
    console.log(`✅ [API Success] GET ${BASE}${path} -> Status ${res.status}`);
    return res.json() as Promise<T>;
  } catch (err) {
    console.error(`❌ [API Failed] GET ${BASE}${path} ->`, err);
    throw err;
  }
}

async function http<T>(path: string, options?: { skipCache?: boolean }): Promise<T> {
  const cacheKey = `GET:${path}`;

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
          .catch(() => {})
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

async function httpPost<T>(path: string, body?: unknown): Promise<T> {
  console.log(`🚀 [API Request] POST ${BASE}${path}`, body);
  // Auto-invalidate only affected cache on mutation
  autoInvalidateCache(path);
  try {
    const res = await fetch(`${BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'include',
    });
    if (!res.ok) {
      handleAuthFailure(res.status, path);
      console.error(`❌ [API Error] POST ${BASE}${path} -> Status ${res.status}`);
      throw new Error(`API ${res.status} on ${path}`);
    }
    console.log(`✅ [API Success] POST ${BASE}${path} -> Status ${res.status}`);
    return res.json() as Promise<T>;
  } catch (err) {
    console.error(`❌ [API Failed] POST ${BASE}${path} ->`, err);
    throw err;
  }
}

async function httpPut<T>(path: string, body?: unknown): Promise<T> {
  console.log(`🚀 [API Request] PUT ${BASE}${path}`, body);
  autoInvalidateCache(path);
  try {
    const res = await fetch(`${BASE}${path}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'include',
    });
    if (!res.ok) {
      handleAuthFailure(res.status, path);
      console.error(`❌ [API Error] PUT ${BASE}${path} -> Status ${res.status}`);
      throw new Error(`API ${res.status} on ${path}`);
    }
    console.log(`✅ [API Success] PUT ${BASE}${path} -> Status ${res.status}`);
    return res.json() as Promise<T>;
  } catch (err) {
    console.error(`❌ [API Failed] PUT ${BASE}${path} ->`, err);
    throw err;
  }
}

async function httpDelete<T>(path: string): Promise<T> {
  console.log(`🚀 [API Request] DELETE ${BASE}${path}`);
  autoInvalidateCache(path);
  try {
    const res = await fetch(`${BASE}${path}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      credentials: 'include',
    });
    if (!res.ok) {
      handleAuthFailure(res.status, path);
      console.error(`❌ [API Error] DELETE ${BASE}${path} -> Status ${res.status}`);
      throw new Error(`API ${res.status} on ${path}`);
    }
    console.log(`✅ [API Success] DELETE ${BASE}${path} -> Status ${res.status}`);
    return res.json() as Promise<T>;
  } catch (err) {
    console.error(`❌ [API Failed] DELETE ${BASE}${path} ->`, err);
    throw err;
  }
}

// Simulated latency for mock mode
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
      MOCK ? delay(mock.overviewKPIs) : http('/admin/stats/overview'),
    revenueTrend: (days: number): Promise<RevenuePoint[]> =>
      MOCK ? delay(mock.revenueTrend(days)) : http(`/admin/stats/revenue${qs({ period: `${days}d` })}`),
    userGrowth: (days: number): Promise<UserGrowthPoint[]> =>
      MOCK ? delay(mock.userGrowthTrend(days)) : http(`/admin/stats/users${qs({ period: `${days}d` })}`),
    comparison: (): Promise<ProductComparison[]> =>
      MOCK ? delay(mock.productComparison) : http('/admin/stats/comparison'),
    activity: (): Promise<ActivityItem[]> =>
      MOCK ? delay(mock.recentActivity) : http('/admin/stats/activity'),
  },

  payments: {
    list: (f?: { product?: Product; status?: string; search?: string; from?: string; to?: string; page?: number; per_page?: number }): Promise<Paginated<Payment>> =>
      MOCK ? delay(mock.payments(f)) : http<any>(`/admin/payments${qs(f as Record<string, unknown>)}`).then(r => Array.isArray(r) ? { data: r, meta: { page: 1, per_page: r.length, total: r.length } } : (r && 'data' in r ? r : { data: [], meta: { page: 1, per_page: 10, total: 0 } })),
    pending: (): Promise<Payment[]> =>
      MOCK ? delay(mock.pendingPayments()) : http<any>('/admin/payments?status=pending_review').then(r => Array.isArray(r) ? r : (r?.data || [])),
    approve: (id: string, _actor: string): Promise<Payment | undefined> =>
      MOCK ? delay(mock.approvePayment(id, _actor)) : httpPost(`/admin/payments/${id}/review`, { action: 'approve' }),
    reject: (id: string, reason: string, _actor: string): Promise<Payment | undefined> =>
      MOCK ? delay(mock.rejectPayment(id, reason, _actor)) : httpPost(`/admin/payments/${id}/review`, { action: 'reject', reason, rejection_reason: reason }),
  },

  dawaty: {
    occasions: (): Promise<{ data: any[] }> =>
      http('/admin/dawaty/occasions'),
    templates: (occasion?: string): Promise<{ data: any[] }> =>
      http('/admin/dawaty/templates' + (occasion ? '?occasion=' + occasion : '')),
    invitations: (f?: { status?: string; page?: number; per_page?: number; search?: string }): Promise<Paginated<Invitation>> =>
      MOCK ? delay(mock.invitations(f)) : http(`/admin/dawaty/invitations${qs(f as Record<string, unknown>)}`),
    invitation: (id: string): Promise<Invitation | undefined> =>
      MOCK ? delay(mock.invitationDetail(id)) : http<{ data: Invitation }>(`/admin/dawaty/invitations/${id}`).then(r => (r && 'data' in r && r.data ? r.data : (r as unknown as Invitation))),
    update: (id: string, data: Record<string, unknown>): Promise<{ message: string; data: Invitation }> =>
      httpPost<{ message: string; data: Invitation }>(`/admin/dawaty/invitations/${id}`, data),
    delete: (id: string): Promise<any> =>
      httpDelete(`/admin/dawaty/invitations/${id}`),
    bulkDelete: (ids: string[]): Promise<any> =>
      httpPost('/admin/dawaty/invitations/bulk-delete', { ids }),
    togglePublish: (id: string): Promise<{ message: string; data: Invitation }> =>
      MOCK ? delay(mock.togglePublishInvitation(id)) : httpPost<{ message: string; data: Invitation }>(`/admin/dawaty/invitations/${id}/toggle-publish`),
  },

  digitalMenu: {
    restaurants: (f?: { status?: string; subscription_filter?: string; page?: number; per_page?: number }): Promise<Paginated<Restaurant>> =>
      MOCK ? delay(mock.restaurants(f)) : http(`/admin/digital-menu/restaurants${qs(f as Record<string, unknown>)}`),
    restaurant: (id: string): Promise<Restaurant | undefined> =>
      MOCK ? delay(mock.restaurantDetail(id)) : http<{ data: Restaurant }>(`/admin/digital-menu/restaurants/${id}`).then(r => (r && typeof r === 'object' && 'data' in r && r.data ? (r as any).data : (r as unknown as Restaurant))),
    update: (id: string, data: Record<string, unknown>): Promise<{ status: string; message: string; data: Restaurant }> =>
      httpPost<{ status: string; message: string; data: Restaurant }>(`/admin/digital-menu/restaurants/${id}`, data),
    delete: (id: string): Promise<any> =>
      httpDelete(`/admin/digital-menu/restaurants/${id}`),
    bulkDelete: (ids: string[]): Promise<any> =>
      httpPost('/admin/digital-menu/restaurants/bulk-delete', { ids }),
    impersonate: (id: string): Promise<{ status: string; data: any }> =>
      httpPost(`/admin/digital-menu/restaurants/${id}/impersonate`),
    assign: (id: string, assigned_admin_id: string | null): Promise<any> =>
      httpPost(`/admin/digital-menu/restaurants/${id}/assign`, { assigned_admin_id }),
    togglePublish: (id: string): Promise<{ status: string; message: string; data: { id: string; menu_published: boolean } }> =>
      httpPost(`/admin/digital-menu/restaurants/${id}/toggle-publish`),
    activateSubscription: (
      id: string,
      planOrOptions:
        | string
        | {
            plan?: string;
            duration_days?: number;
            expires_at?: string;
            mode?: 'extend' | 'reset';
            record_payment?: boolean;
            amount?: number;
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
      MOCK ? delay(mock.orders(f)) : http(`/admin/digital-menu/orders${qs(f as Record<string, unknown>)}`),
  },

  ai: {
    scans: (f?: { from?: string; to?: string; product?: Product; page?: number; per_page?: number }): Promise<Paginated<AIScan>> =>
      MOCK ? delay(mock.aiScans(f)) : http(`/admin/ai/usage${qs(f as Record<string, unknown>)}`),
    summary: (f?: { from?: string; to?: string }): Promise<AIUsageSummary> =>
      MOCK ? delay(mock.aiUsageSummary(f)) : http(`/admin/ai/usage/summary${qs(f as Record<string, unknown>)}`),
    keys: {
      list: (): Promise<{ status: string; data: AiApiKey[] }> =>
        http('/admin/ai/keys'),
      create: (data: { account_label: string; api_key: string; priority?: number; provider?: string }): Promise<{ status: string; message: string; data: AiApiKey }> =>
        httpPost('/admin/ai/keys', data),
      update: (id: string, data: { account_label?: string; api_key?: string; priority?: number; is_active?: boolean }): Promise<{ status: string; message: string; data: AiApiKey }> =>
        httpPut(`/admin/ai/keys/${id}`, data),
      delete: (id: string): Promise<{ status: string; message: string }> =>
        httpDelete(`/admin/ai/keys/${id}`),
      resetCooldown: (id: string): Promise<{ status: string; message: string; data: any }> =>
        httpPost(`/admin/ai/keys/${id}/reset-cooldown`),
      test: (api_key: string, provider?: string): Promise<{ success: boolean; message: string }> =>
        httpPost('/admin/ai/keys/test', { api_key, provider }),
    },
  },

  audit: {
    list: (f?: { from?: string; to?: string; page?: number; per_page?: number }): Promise<Paginated<AuditLogEntry>> =>
      MOCK ? delay(mock.auditLogEntries(f)) : http(`/admin/audit-log${qs(f as Record<string, unknown>)}`),
  },

  users: {
    search: (q: string, page?: number, product?: string, status?: string): Promise<Paginated<UserSearchResult>> =>
      MOCK ? delay(mock.searchUsers(q, page, 10, product, status)) : http(`/admin/users${qs({ search: q, page: page ?? 1, product, status })}`),
    detail: (id: string): Promise<UserSearchResult | undefined> =>
      MOCK ? delay(mock.userDetail(id)) : http(`/admin/users/${id}`),
    create: (data: Record<string, unknown>): Promise<{ status: string; message: string; data: UserSearchResult }> =>
      MOCK ? delay({ status: 'success', message: 'User created', data: { id: `usr_${Date.now()}`, name: String(data.name), email: String(data.email), phone: String(data.phone || ''), products: [data.product as Product || 'digital_menu'], status: (data.status as any) || 'active', payment_count: 0, pending_count: 0, joined_at: new Date().toISOString(), activity: [], payments: [] } }) : httpPost('/admin/users', data),
    update: (id: string, data: Record<string, unknown>): Promise<{ status: string; message: string; data: any }> =>
      MOCK ? delay(mock.updateMockUser(id, data)) : httpPost<{ status: string; message: string; data: any }>(`/admin/users/${id}`, data),
    delete: (id: string): Promise<{ status: string; message: string }> =>
      MOCK ? delay({ status: 'success', message: 'User deleted' }) : httpDelete(`/admin/users/${id}`),
    toggleStatus: (id: string, status?: string): Promise<{ status: string; message: string; data: any }> =>
      MOCK ? delay({ status: 'success', message: 'Status updated', data: { id, status } }) : httpPost(`/admin/users/${id}/toggle-status`, { status }),
    impersonate: (id: string): Promise<{ status: string; data: any }> =>
      httpPost(`/admin/users/${id}/impersonate`),
    assign: (id: string, assigned_admin_id: string | null): Promise<any> =>
      httpPost(`/admin/users/${id}/assign`, { assigned_admin_id }),
  },

  team: {
    list: (): Promise<TeamMember[]> =>
      MOCK ? delay(mock.teamMembers) : http('/admin/team'),
    create: (data: { name: string; email: string; password: string; role: Role; permissions?: string[]; assigned_apps?: string[]; phone?: string }): Promise<any> =>
      httpPost('/admin/team', data),
    update: (id: string, data: Partial<{ name: string; email: string; password?: string; role: Role; permissions: string[]; assigned_apps: string[]; status: 'active' | 'inactive'; phone?: string }>): Promise<any> =>
      httpPut(`/admin/team/${id}`, data),
    delete: (id: string): Promise<any> =>
      httpDelete(`/admin/team/${id}`),
    health: (): Promise<HealthIndicator[]> =>
      MOCK ? delay(mock.healthIndicators) : http('/admin/health'),
    serverMetrics: (): Promise<ServerMetrics> =>
      MOCK ? delay(mock.mockServerMetrics) : http('/admin/server/metrics'),
  },

  settings: {
    get: (): Promise<any> =>
      MOCK ? delay({
        dashboard_name: 'Ouonex Dashboard',
        timezone: 'Africa/Cairo',
        currency: 'EGP',
        email_notifications: true,
        auto_refresh_seconds: 30,
        menu_price_monthly: 100,
        menu_price_yearly: 1000,
        menu_free_mode: false,
        dawaty_invitation_price: 150,
        dawaty_free_mode: false,
        vodafone_cash_number: '01019603225',
        vodafone_cash_link: 'http://vf.eg/vfcash?id=mt&qrId=LANXrg',
        instapay_address: 'ouonex@instapay',
        instapay_link: 'https://ipn.eg/S/mahmoudeosama/instapay/7gXQWO'
      }) : http('/admin/settings'),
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
    }): Promise<any> =>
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
    history: (appId: string): Promise<{ data: any[] }> =>
      MOCK ? delay({ data: [] }) : http(`/admin/notifications/history?app_id=${appId}`),
  },

  website: {
    getContent: (): Promise<WebsiteContent> =>
      MOCK ? delay(mock.websiteContent) : http('/admin/website/content'),
    updateContent: (content: WebsiteContent): Promise<{ ok: boolean }> =>
      MOCK ? delay({ ok: true }) : httpPost('/admin/website/content', content),
  },

  analytics: {
    overview: (product = 'all', period = '7d'): Promise<any> =>
      http(`/admin/analytics/overview?product=${product}&period=${period}`),
    traffic: (period = '7d'): Promise<any> =>
      http(`/admin/analytics/traffic?period=${period}`),
    peakHours: (): Promise<any> =>
      http('/admin/analytics/peak-hours'),
    topPerformers: (): Promise<any> =>
      http('/admin/analytics/top-performers'),
    funnel: (): Promise<any> =>
      http('/admin/analytics/funnel'),
  },

  support: {
    overview: (): Promise<{ status: string; data: { pending_deletions: number; open_tickets: number; total_tickets: number; unread_badge: number } }> =>
      http('/admin/support/overview'),
    tickets: (f?: { status?: string; app?: string; page?: number; per_page?: number }): Promise<any> =>
      http(`/admin/support/tickets${qs(f as Record<string, unknown>)}`),
    updateTicket: (id: string | number, data: string | { status?: string; admin_reply?: string }): Promise<any> =>
      httpPut(`/admin/support/tickets/${id}`, typeof data === 'string' ? { status: data } : data),
    deletionRequests: (f?: { status?: string; app?: string; page?: number; per_page?: number }): Promise<any> =>
      http(`/admin/support/deletion-requests${qs(f as Record<string, unknown>)}`),
    executeDeletion: (id: string | number): Promise<any> =>
      httpPost(`/admin/support/deletion-requests/${id}/execute`),
    dismissDeletion: (id: string | number): Promise<any> =>
      httpPost(`/admin/support/deletion-requests/${id}/dismiss`),
  },

  qrMe: {
    stats: (): Promise<{ status: string; data: { total_qrs: number; total_scans: number; scans_today: number; scans_last_7_days: number; active_users: number; paid_unlocks: number; custom_colors_count: number; custom_profiles_count: number; by_type: Array<{ label: string; count: number; pct: number }> } }> =>
      http('/admin/qr-me/stats'),
    list: (params?: { page?: number; per_page?: number; search?: string; type?: string }): Promise<any> =>
      http(`/admin/qr-me/list${qs(params as Record<string, unknown>)}`),
  },

  cvMaker: {
    stats: (): Promise<{ status: string; data: { total_resumes: number; total_exports: number; paid_unlocks: number; active_users: number; templates: Array<{ name: string; count: number; percentage: number }>; template_sales: Array<{ name: string; purchases_count: number; creations_count: number; downloads_count: number; purchase_share: number; creation_share: number }>; categories: Array<{ name: string; count: number; percentage: number }> } }> =>
      http('/admin/cv-maker/stats'),
    list: (params?: { page?: number; per_page?: number; search?: string; template?: string }): Promise<any> =>
      http(`/admin/cv-maker/list${qs(params as Record<string, unknown>)}`),
  },

  system: {
    serverMetrics: (): Promise<ServerMetrics> => http('/admin/server-health'),
    clearCache: (): Promise<{ status: string; message: string }> => httpPost('/admin/system/clear-cache'),
  },

  crashlytics: {
    errors: (params?: { app?: string; severity?: string; status?: string }): Promise<{ status: string; data: CrashlyticsError[] }> =>
      http(`/admin/crashlytics/errors${qs(params as Record<string, unknown>)}`),
    resolve: (id: string): Promise<{ ok: boolean }> =>
      httpPost(`/admin/crashlytics/errors/${id}/resolve`),
  },

  prefetch: (path: string): Promise<unknown> => prefetchApi(path),
  invalidateCache: (pattern?: string | RegExp): void => invalidateCache(pattern),
};

