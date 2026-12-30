import type { Role } from './types';

export const ROLES: { id: Role; label: string; description: string }[] = [
  { id: 'owner', label: 'Owner (المالك)', description: 'Full access including team and permission management' },
  { id: 'super_admin', label: 'Super Admin (المالك الرئيسي)', description: 'Full access including team and permission management' },
  { id: 'admin', label: 'Admin (مدير عام)', description: 'Full access except team management' },
  { id: 'employee', label: 'Employee (موظف تشغيل)', description: 'Custom permissions for assigned apps and clients' },
  { id: 'sales', label: 'Sales (مبيعات وتسويق)', description: 'Manage assigned clients and restaurants' },
  { id: 'support', label: 'Support (دعم فني)', description: 'Support tickets, user requests & assigned clients' },
  { id: 'finance', label: 'Finance (مالية)', description: 'Payments, subscriptions and revenue overview' },
  { id: 'viewer', label: 'Viewer (مشاهد)', description: 'Read-only access to products and overview' },
  { id: 'partner', label: 'Partner (شريك تسويق)', description: 'Isolated portal for own referrals, customers and commission ledger' },
];

export type PageKey =
  | 'overview'
  | 'analytics'
  | 'server_health'
  | 'crashlytics'
  | 'dawaty'
  | 'local_store'
  | 'digital_menu'
  | 'cv_maker'
  | 'qr_me'
  | 'finance'
  | 'offers'
  | 'partners'
  | 'partner_portal'
  | 'ai_usage'
  | 'app_settings'
  | 'users'
  | 'support'
  | 'staff_billing'
  | 'routes_hub'
  | 'settings'
  | 'website';

export const ALL_PAGES: { key: PageKey; labelEn: string; labelAr: string; app?: string }[] = [
  { key: 'overview', labelEn: 'Overview', labelAr: 'نظرة عامة' },
  { key: 'analytics', labelEn: 'Analytics', labelAr: 'التحليلات والإحصائيات' },
  { key: 'dawaty', labelEn: 'Dawaty', labelAr: 'دعواتي الإلكترونية', app: 'dawaty' },
  { key: 'local_store', labelEn: 'Local Store', labelAr: 'متجر البراندات', app: 'local_store' },
  { key: 'digital_menu', labelEn: 'Digital Menu', labelAr: 'المنيو الرقمي والمطاعم', app: 'digital_menu' },
  { key: 'cv_maker', labelEn: 'CV Maker Studio', labelAr: 'صانع السيرة الذاتية', app: 'cv_maker' },
  { key: 'qr_me', labelEn: 'QR Me Barcode', labelAr: 'كيو آر مي', app: 'qr_me' },
  { key: 'finance', labelEn: 'Finance & Payments', labelAr: 'المالية والمدفوعات' },
  { key: 'offers', labelEn: 'Offers', labelAr: 'العروض' },
  { key: 'partners', labelEn: 'Partners & Affiliates', labelAr: 'الشركاء والعمولات' },
  { key: 'users', labelEn: 'Users & Clients', labelAr: 'إدارة العملاء والمستخدمين' },
  { key: 'ai_usage', labelEn: 'AI Scans Usage', labelAr: 'استهلاك ومسح الذكاء الاصطناعي' },
  { key: 'app_settings', labelEn: 'App Settings (Per-App)', labelAr: 'إعدادات التطبيقات (داخل كل تطبيق)' },
  { key: 'crashlytics', labelEn: 'Crashlytics & Errors', labelAr: 'مراقبة أخطاء التطبيقات' },
  { key: 'server_health', labelEn: 'Server Health', labelAr: 'حالة الخادم والموارد' },
  { key: 'support', labelEn: 'Support Tickets', labelAr: 'الدعم الفني والطلبات' },
  { key: 'staff_billing', labelEn: 'Staff Pricing & Balances', labelAr: 'أسعار ومستحقات الموظفين' },
  { key: 'routes_hub', labelEn: 'Links & Routes Hub', labelAr: 'دليل الروابط والمسارات' },
  { key: 'website', labelEn: 'Website CMS', labelAr: 'محتوى الموقع التعريفي' },
  { key: 'settings', labelEn: 'Settings & Team', labelAr: 'الإعدادات وفريق العمل' },
];

export const ALL_APPS = [
  { id: 'digital_menu', name: 'Digital Menu (منيو المطاعم)' },
  { id: 'dawaty', name: 'Dawaty (منصة دعوتي)' },
  { id: 'cv_maker', name: 'CV Maker (صانع السيرة الذاتية)' },
  { id: 'qr_me', name: 'QR Me (باركود كيو ار مي)' },
  { id: 'local_store', name: 'Local Store (متجر البراندات)' },
];

export const PAGE_ACCESS: Record<Role, PageKey[]> = {
  owner: ['overview', 'analytics', 'server_health', 'crashlytics', 'dawaty', 'local_store', 'digital_menu', 'cv_maker', 'qr_me', 'finance', 'offers', 'partners', 'ai_usage', 'users', 'support', 'routes_hub', 'settings', 'website'],
  super_admin: ['overview', 'analytics', 'server_health', 'crashlytics', 'dawaty', 'local_store', 'digital_menu', 'cv_maker', 'qr_me', 'finance', 'offers', 'partners', 'ai_usage', 'users', 'support', 'routes_hub', 'settings', 'website'],
  admin: ['overview', 'analytics', 'server_health', 'crashlytics', 'dawaty', 'local_store', 'digital_menu', 'cv_maker', 'qr_me', 'finance', 'offers', 'partners', 'ai_usage', 'users', 'support', 'routes_hub', 'settings', 'website'],
  employee: ['overview', 'digital_menu', 'users', 'support', 'routes_hub'],
  sales: ['overview', 'digital_menu', 'users', 'support', 'routes_hub'],
  finance: ['overview', 'analytics', 'finance'],
  support: ['overview', 'dawaty', 'local_store', 'digital_menu', 'cv_maker', 'qr_me', 'users', 'support', 'crashlytics'],
  viewer: ['overview', 'analytics', 'dawaty', 'local_store', 'digital_menu', 'cv_maker', 'qr_me'],
  partner: ['partner_portal'],
};


export function canAccess(
  role: Role,
  page: PageKey,
  customPermissions?: PageKey[] | null,
  assignedApps?: string[] | null
): boolean {
  // Strict tenant isolation: Partner role can ONLY access partner_portal.
  if (role === 'partner') return page === 'partner_portal';
  // Partner portal is exclusively for partner accounts.
  if (page === 'partner_portal') return false;

  if (role === 'owner' || (role as string) === 'super_admin') return true;

  // 1. Overview, Staff Billing & Links/Routes Hub are accessible for any authenticated dashboard staff member
  if (page === 'overview' || page === 'routes_hub' || page === 'staff_billing') return true;

  // 2. If employee has access to this app, grant page access to that app
  if (assignedApps && Array.isArray(assignedApps) && assignedApps.length > 0) {
    if (page === 'digital_menu' && assignedApps.includes('digital_menu')) return true;
    if (page === 'dawaty' && assignedApps.includes('dawaty')) return true;
    if (page === 'cv_maker' && assignedApps.includes('cv_maker')) return true;
    if (page === 'qr_me' && assignedApps.includes('qr_me')) return true;
    if (page === 'local_store' && assignedApps.includes('local_store')) return true;
  }

  // 3. If explicit custom permissions are provided for this employee, treat them as authoritative
  //    (do NOT fall through to default PAGE_ACCESS[role] for pages not explicitly granted).
  if (customPermissions && Array.isArray(customPermissions) && customPermissions.length > 0) {
    return customPermissions.includes(page);
  }

  // 4. Default role fallback (only when no custom permissions array is configured)
  return PAGE_ACCESS[role]?.includes(page) ?? false;
}

export function canApprovePayments(role: Role, customPermissions?: PageKey[] | null): boolean {
  if (role === 'owner' || (role as string) === 'super_admin') return true;
  if (customPermissions?.includes('finance')) return true;
  return role === 'admin' || role === 'finance';
}

export function canManageTeam(role: Role): boolean {
  return role === 'owner' || (role as string) === 'super_admin';
}

export function canViewSettings(role: Role, customPermissions?: PageKey[] | null): boolean {
  if (role === 'owner' || (role as string) === 'super_admin') return true;
  if (customPermissions?.includes('settings')) return true;
  return role === 'admin';
}
