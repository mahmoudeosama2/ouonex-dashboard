import type { PageKey } from './rbac';
export type { PageKey } from './rbac';

export type Product = 'dawaty' | 'digital_menu' | 'cv_maker' | 'qr_me' | 'local_store';

export type PaymentStatus = 'pending_review' | 'paid' | 'rejected';
export type InvitationStatus = 'draft' | 'published' | 'inactive' | 'archived' | 'expired';
export type RestaurantStatus = 'active' | 'suspended' | 'trial' | 'trial_pending' | 'banned' | 'inactive' | 'pending_payment' | 'pending_approval' | 'draft';
export type Plan = 'free' | 'pro' | 'enterprise' | 'monthly' | 'yearly';

export type Role = 'owner' | 'super_admin' | 'admin' | 'employee' | 'finance' | 'support' | 'sales' | 'viewer' | 'partner';

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  permissions: PageKey[];
  assigned_apps: Product[];
  status: 'active' | 'inactive';
  phone?: string;
  referral_code?: string | null;
}

export interface Paginated<T> {
  data: T[];
  meta: { page: number; per_page: number; total: number };
}

export interface KPIDelta {
  value: number;
  label: string;
  direction: 'up' | 'down' | 'flat';
}

export interface OverviewKPIs {
  totalUsers: number;
  activeUsers: number;
  totalRevenue: number;
  pendingPaymentsCount: number;
  pendingPaymentsAmount: number;
  activeInvitations: number;
  activeRestaurants: number;
  deltas: Record<string, KPIDelta>;
}

export interface RevenuePoint { date: string; value: number; product?: Product; }
export interface UserGrowthPoint { date: string; total: number; new: number; }
export interface ProductComparison {
  product: Product;
  users: number;
  revenue: number;
  growth: number;
}

export interface ActivityItem {
  id: string;
  type: 'payment_approved' | 'payment_rejected' | 'payment_submitted' | 'signup' | 'ai_scan' | 'invitation_published';
  product: Product;
  message: string;
  actor: string;
  at: string;
}

export interface Payment {
  id: string;
  product: Product;
  reference_id: string;
  user_name: string;
  user_email?: string;
  user_id: string;
  expected_amount: number;
  submitted_amount: number;
  status: PaymentStatus;
  method: string;
  receipt_url?: string;
  created_at: string;
  reviewed_at?: string;
  reviewed_by?: string;
  reject_reason?: string;
  plan_name?: string;
  currency?: string;
  amount?: number;
}

export interface Invitation {
  id: string;
  couple_names: string;
  slug: string;
  status: InvitationStatus;
  template: string;
  owner: string;
  owner_id: string;
  created_at: string;
  event_date: string;
  date?: string;
  visit_count: number;
  rsvp_attending: number;
  rsvp_declined: number;
  rsvp_pending: number;
  qr_scan_count: number;
  guest_count: number;
  visits_over_time: { date: string; count: number }[];
  occasion_type?: string;
  occasion_data?: Record<string, unknown>;
  reminder_days?: number;
  // C11 fields returned by DawatyBE formatInvitation
  template_id?: string;
  wedding_date?: string;
  time?: string;
  venue_name?: string;
  venue_address?: string;
  invitation_title?: string;
  is_paid?: boolean;
  paid_at?: string | null;
  owner_email?: string;
  owner_phone?: string;
  user_email?: string;
  user_phone?: string;
}

export interface RestaurantSubscription {
  id?: number | string;
  status: 'active' | 'trialing' | 'past_due' | 'expired' | 'cancelled' | string;
  lifecycle_state: 'active' | 'expiring_soon' | 'grace_period' | 'expired' | 'cancelled' | string;
  plan_id?: number | string | null;
  plan_slug?: string | null;
  plan_name?: string | null;
  starts_at?: string | null;
  expires_at?: string | null;
  grace_ends_at?: string | null;
  days_remaining?: number;
  grace_days_remaining?: number;
}

export interface Restaurant {
  id: string;
  store_name: string;
  slug: string;
  status: RestaurantStatus;
  plan: Plan;
  menu_published: boolean;
  show_floating_whatsapp?: boolean;
  owner: string;
  owner_id: string;
  owner_email?: string;
  owner_phone?: string;
  /** C16: structured owner + how many restaurants that owner account has. */
  owner_info?: { id: string; name: string; email: string } | null;
  owner_restaurants_count?: number;
  phone?: string;
  whatsapp_number?: string;
  subscription?: RestaurantSubscription | null;
  created_at: string;
  categories_count: number;
  products_count: number;
  orders_count: number;
  ai_scans_count: number;
  ai_cost: number;
  currency?: string;
  delivery_fee?: number | string | null;
  assigned_admin_id?: string | number | null;
  assigned_admin?: { id: string | number; name: string; email: string; role?: Role | string } | null;
}

export interface Order {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  customer: string;
  total: number;
  currency?: string;
  status: 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled';
  created_at: string;
  items: number;
}

export interface AiApiKey {
  id: string;
  provider: string;
  account_label: string;
  masked_key: string;
  priority: number;
  is_active: boolean;
  status: 'active' | 'rate_limited' | 'quota_exceeded' | 'error';
  cooldown_until?: string | null;
  total_requests: number;
  total_tokens: number;
  failed_requests: number;
  last_used_at?: string | null;
  last_error?: string | null;
  created_at?: string | null;
}

export interface AIScan {
  id: string;
  product: Product;
  restaurant_name?: string;
  status: 'success' | 'failed';
  model?: string;
  tokens_in?: number;
  tokens_out?: number;
  total_tokens?: number;
  account_label?: string;
  cost: number;
  duration_ms: number;
  error?: string;
  created_at: string;
}

export interface AIErrorDetail {
  error: string;
  raw_error?: string;
  category?: string;
  count: number;
  last_seen_at?: string | null;
  first_seen_at?: string | null;
  model?: string;
  recent_occurrences?: {
    scan_id: string;
    restaurant_name: string;
    created_at: string;
    duration_ms: number;
  }[];
}

export interface AIUsageSummary {
  totalScans: number;
  successRate: number;
  failedCount: number;
  totalCost: number;
  totalTokensIn?: number;
  totalTokensOut?: number;
  totalTokens?: number;
  todayScans?: number;
  todayTokens?: number;
  activeKeysCount?: number;
  totalKeysCount?: number;
  costOverTime: { date: string; cost: number }[];
  topErrors: AIErrorDetail[];
  byRestaurant: { name: string; scans: number; cost: number }[];
}

export interface AuditLogEntry {
  id: string;
  action: 'approve' | 'reject';
  entity: string;
  entity_id: string;
  actor: string;
  actor_role: Role;
  before: string;
  after: string;
  reason?: string;
  at: string;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: Role;
  permissions?: PageKey[];
  assigned_apps?: Product[];
  status?: 'active' | 'inactive';
  phone?: string;
  referral_code?: string | null;
  assigned_restaurants_count?: number;
  assigned_users_count?: number;
  avatar_color: string;
  last_active: string;
  created_at?: string;
}

export interface HealthIndicator {
  product: Product | 'sms_gateway' | string;
  name: string;
  name_ar?: string;
  product_ar?: string;
  reachable: boolean;
  last_sync: string;
  latency_ms: number;
}

export interface UserSearchResult {
  id: string;
  name: string;
  email: string;
  phone?: string;
  status?: 'active' | 'suspended' | 'banned';
  products: Product[];
  /** C16: number of Digital Menu restaurants owned by this account. */
  restaurants_count?: number;
  assigned_admin_id?: string | null;
  assigned_admin?: { id: string; name: string; email: string; role?: string } | null;
  payment_count: number;
  pending_count: number;
  joined_at: string;
  activity: { type: string; message: string; at: string }[];
  payments: Payment[];
}

export interface ProductInfo {
  id: string;
  name: string;
  arName: string;
  description: string;
  arDescription: string;
  visible: boolean;
  link?: string;
}

export interface WebsiteContent {
  contact: {
    email: string;
    whatsapp: string;
    phone: string;
  };
  hero: {
    titleEn: string;
    titleAr: string;
    bodyEn: string;
    bodyAr: string;
  };
  about: {
    titleEn: string;
    titleAr: string;
    bodyEn: string;
    bodyAr: string;
  };
  products: ProductInfo[];
}

export interface ServerAlert {
  type: 'cpu' | 'memory' | 'storage' | string;
  level: 'warning' | 'critical' | string;
  message_en: string;
  message_ar: string;
}

export interface ServerMetrics {
  timestamp: string;
  stress_level: 'optimal' | 'moderate' | 'critical';
  stress_score: number;
  stress_status_ar: string;
  stress_status_en: string;
  alerts: ServerAlert[];
  system: {
    os_family: string;
    os_name: string;
    php_version: string;
    laravel_version: string;
    server_ip: string;
    uptime_seconds: number;
    uptime_human: string;
    opcache_enabled: boolean;
  };
  cpu: {
    cores: number;
    usage_percent: number;
    load_1m: number;
    load_5m: number;
    load_15m: number;
  };
  memory: {
    total_bytes: number;
    total_formatted: string;
    used_bytes: number;
    used_formatted: string;
    free_bytes: number;
    free_formatted: string;
    usage_percent: number;
    php_used_bytes: number;
    php_used_formatted: string;
    php_peak_bytes: number;
    php_peak_formatted: string;
    php_memory_limit: string;
  };
  storage: {
    total_bytes: number;
    total_formatted: string;
    used_bytes: number;
    used_formatted: string;
    free_bytes: number;
    free_formatted: string;
    usage_percent: number;
    uploads_bytes: number;
    uploads_formatted: string;
  };
  database: {
    connected: boolean;
    driver: string;
    ping_ms: number;
    size_bytes: number;
    size_formatted: string;
  };
  services: {
    id: string;
    name: string;
    name_ar?: string;
    reachable: boolean;
    latency_ms: number;
    last_sync: string;
  }[];
}

export interface CrashlyticsError {
  id: string;
  app: 'digital_menu' | 'dawaty' | 'cv_maker' | 'qr_me';
  title: string;
  exception_type: string;
  message: string;
  file?: string;
  line?: number;
  occurrences: number;
  affected_users: number;
  platform: 'android' | 'ios' | 'web';
  os_version: string;
  app_version: string;
  severity: 'fatal' | 'high' | 'warning' | 'info';
  status: 'open' | 'investigating' | 'resolved';
  first_seen: string;
  last_seen: string;
  stack_trace?: string;
  device_model?: string;
  breadcrumbs?: { time: string; action: string; category?: string }[];
}

export interface PartnerRate {
  id?: number;
  product: Product;
  commission_type: 'percentage' | 'fixed';
  commission_value: number;
  renewal_commission_value?: number | null;
  is_enabled: boolean;
}

export interface PartnerItem {
  id: number;
  admin_id: number;
  name: string;
  phone?: string | null;
  email: string;
  referral_code: string;
  referral_link: string;
  status: 'active' | 'suspended';
  credit_limit: number;
  current_debt: number;
  remaining_credit: number;
  net_balance: number;
  can_manual_activate: boolean;
  activation_locked: boolean;
  lock_reason?: string | null;
  settlement_day: string;
  last_settled_at?: string | null;
  pending_reminder_message?: string | null;
  discount_percent: number;
  discount_bearer: 'company' | 'shared';
  notes?: string | null;
  referred_users_count: number;
  referred_restaurants_count: number;
  rates: PartnerRate[];
  created_at?: string;
}

export interface PartnerCustomer {
  id: number;
  store_name: string;
  slug: string;
  status: string;
  is_menu_published: boolean;
  owner_name?: string | null;
  owner_email?: string | null;
  owner_phone?: string | null;
  acquisition_source?: string | null;
  referred_at?: string | null;
  expires_at?: string | null;
  plan_name?: string | null;
  created_at?: string | null;
}

export interface PartnerLedgerEntry {
  id: number;
  partner_id: number;
  payment_order_id?: number | null;
  type: string;
  direction: 'credit' | 'debit';
  amount: number | string;
  gross_amount: number | string;
  company_share: number | string;
  partner_share: number | string;
  discount_amount: number | string;
  discount_bearer?: string | null;
  commission_type_snapshot?: string | null;
  commission_value_snapshot?: number | string | null;
  product?: string | null;
  customer_ref_id?: string | null;
  customer_name?: string | null;
  payment_source: string;
  receipt_url?: string | null;
  note?: string | null;
  created_at: string;
}

export interface PartnerAuditEntry {
  id: number;
  partner_id: number;
  actor_admin_id?: number | null;
  action: string;
  target_type?: string | null;
  target_id?: string | null;
  metadata?: Record<string, unknown> | null;
  ip_address?: string | null;
  created_at: string;
}

export interface PartnerSummary {
  total_partners: number;
  active_partners: number;
  locked_partners: number;
  total_owed_to_partners: number;
  total_owed_by_partners: number;
}

export interface PartnerDetail extends PartnerItem {
  customers: PartnerCustomer[];
  ledger: PartnerLedgerEntry[];
  audit_logs: PartnerAuditEntry[];
}

// ── Local Brand Store (isolated product; proxied by Core /admin/local-store/*) ──

export type LocalStoreStatus = 'trial_pending' | 'active' | 'suspended' | 'expired';
export type LocalStoreSubscriptionStatus = 'trialing' | 'active' | 'grace_period' | 'expired';
export type LocalStorePaymentStatus = 'pending' | 'pending_review' | 'approved' | 'rejected';

export interface LocalStoreStats {
  stores_total: number;
  stores_by_status: Record<string, number>;
  subscriptions_by_status: Record<string, number>;
  subscription_revenue_total: number;
  subscription_revenue_month: number;
  pending_payments: number;
  merchant_orders_total: number;
  merchant_gmv: number;
  images_total: number;
  new_stores_month: number;
}

export interface LocalStoreSubscription {
  plan: string;
  status: LocalStoreSubscriptionStatus;
  trial_started_at?: string | null;
  starts_at?: string | null;
  expires_at?: string | null;
  grace_ends_at?: string | null;
  days_left?: number | null;
}

export interface LocalStorePayment {
  /** Normalised to string by the API layer (DataTable rows need a string id). */
  id: string;
  store_id: number;
  store_name: string;
  store_slug: string;
  plan: string;
  payment_provider: string;
  reference_id: string;
  amount: number;
  expected_amount: number | null;
  currency: string;
  status: LocalStorePaymentStatus;
  rejection_reason?: string | null;
  reviewed_at?: string | null;
  created_at: string;
  metadata?: Record<string, unknown> | null;
  /** 'core' = filed in the Core hub: auto-matched by the SMS Tracker and reviewed in Finance. */
  review_channel?: 'core' | 'local';
  core_order_id?: number | null;
}

export interface LocalStoreRow {
  /** Normalised to string by the API layer (DataTable rows need a string id). */
  id: string;
  store_name: string;
  slug: string;
  status: LocalStoreStatus;
  is_published: boolean;
  suspension_reason?: string | null;
  logo_url?: string | null;
  owner: { id: number; name: string; email: string; phone?: string | null } | null;
  subscription: LocalStoreSubscription | null;
  products_count: number;
  orders_count: number;
  image_count: number;
  image_limit: number;
  partner_referral_code?: string | null;
  referred_by_partner_id?: number | null;
  acquisition_source?: string | null;
  storefront_url?: string | null;
  created_at: string;
  payments?: LocalStorePayment[];
  recent_orders?: { order_code: string; status: string; total: number; created_at: string }[];
}
