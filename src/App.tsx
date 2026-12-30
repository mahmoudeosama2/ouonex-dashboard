import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { RoleProvider, useRole } from '@/context/RoleContext';
import { ToastProvider } from '@/context/ToastContext';
import { LocaleProvider, useLocale } from '@/context/LocaleContext';
import { Layout } from '@/components/Layout';
import { EmptyState } from '@/components/EmptyState';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { canAccess, type PageKey } from '@/lib/rbac';
import { api } from '@/lib/api';
import { Login } from '@/pages/Login';
import { ShieldAlert, Loader2 } from 'lucide-react';
import { PendingPaymentAlertModal } from '@/components/PendingPaymentAlertModal';
import { playPendingAlertSound } from '@/lib/audio';

// Ultra-fast Code-Splitting: Lazy load each page chunk on demand or on hover
const Overview = lazy(() => import('@/pages/Overview').then(m => ({ default: m.Overview })));
const Analytics = lazy(() => import('@/pages/Analytics').then(m => ({ default: m.Analytics })));
const Finance = lazy(() => import('@/pages/Finance').then(m => ({ default: m.Finance })));
const Offers = lazy(() => import('@/pages/Offers').then(m => ({ default: m.Offers })));
const Partners = lazy(() => import('@/pages/Partners').then(m => ({ default: m.Partners })));
const PartnerPortal = lazy(() => import('@/pages/PartnerPortal').then(m => ({ default: m.PartnerPortal })));
const Dawaty = lazy(() => import('@/pages/Dawaty').then(m => ({ default: m.Dawaty })));
const LocalStore = lazy(() => import('@/pages/LocalStore').then(m => ({ default: m.LocalStore })));
const DigitalMenu = lazy(() => import('@/pages/DigitalMenu').then(m => ({ default: m.DigitalMenu })));
const CvMaker = lazy(() => import('@/pages/CvMaker').then(m => ({ default: m.CvMaker })));
const QrMe = lazy(() => import('@/pages/QrMe').then(m => ({ default: m.QrMe })));
const AIUsage = lazy(() => import('@/pages/AIUsage').then(m => ({ default: m.AIUsage })));
const UsersPage = lazy(() => import('@/pages/Users').then(m => ({ default: m.UsersPage })));
const SupportPage = lazy(() => import('@/pages/Support').then(m => ({ default: m.SupportPage })));
const StaffBilling = lazy(() => import('@/pages/StaffBilling').then(m => ({ default: m.StaffBilling })));
const RoutesHub = lazy(() => import('@/pages/RoutesHub').then(m => ({ default: m.RoutesHub })));
const Settings = lazy(() => import('@/pages/Settings').then(m => ({ default: m.Settings })));
const WebsiteCMS = lazy(() => import('@/pages/WebsiteCMS').then(m => ({ default: m.WebsiteCMS })));
const ServerHealth = lazy(() => import('@/pages/ServerHealth').then(m => ({ default: m.ServerHealth })));
const CrashlyticsErrors = lazy(() => import('@/pages/CrashlyticsErrors').then(m => ({ default: m.CrashlyticsErrors })));

function PageLoadingFallback() {
  const { t } = useLocale();
  return (
    <div className="w-full min-h-[400px] flex flex-col items-center justify-center py-20 space-y-3 animate-fade-in">
      <div className="relative">
        <div className="w-10 h-10 rounded-full border-2 border-brand-500/20 border-t-brand-500 animate-spin" />
        <Loader2 className="w-5 h-5 text-brand-400 absolute inset-0 m-auto animate-pulse" />
      </div>
      <span className="text-xs text-ink-400 font-medium tracking-wide">{t('common.page_loading')}</span>
    </div>
  );
}

const MODULE_METADATA: Record<PageKey, { en: string; ar: string }> = {
  overview: { en: 'Overview', ar: 'النظرة العامة' },
  analytics: { en: 'Analytics', ar: 'التحليلات' },
  server_health: { en: 'Server Health', ar: 'صحة الخادم' },
  crashlytics: { en: 'Crashlytics Errors', ar: 'سجل الأعطال' },
  finance: { en: 'Finance & Payments', ar: 'المالية والمدفوعات' },
  offers: { en: 'Offers', ar: 'العروض' },
  partners: { en: 'Partners & Affiliates', ar: 'الشركاء والعمولات' },
  partner_portal: { en: 'Partner Portal', ar: 'بوابة الشريك' },
  dawaty: { en: 'Dawaty Platform', ar: 'منصة دعوتي' },
  local_store: { en: 'Local Brand Store', ar: 'متجر البراندات' },
  digital_menu: { en: 'Digital Menu & Restaurants', ar: 'المنيو الرقمي والمطاعم' },
  cv_maker: { en: 'CV Maker', ar: 'صانع السيرة الذاتية' },
  qr_me: { en: 'QR Me Platform', ar: 'منصة QR Me' },
  ai_usage: { en: 'AI Usage & Scans', ar: 'استهلاك الذكاء الاصطناعي' },
  app_settings: { en: 'App Settings', ar: 'إعدادات التطبيقات' },
  users: { en: 'Users Management', ar: 'إدارة المستخدمين' },
  support: { en: 'Support & Tickets', ar: 'الدعم الفني والشكاوى' },
  staff_billing: { en: 'Staff Pricing & Balances', ar: 'حسابات ومستحقات الموظفين' },
  routes_hub: { en: 'Links & Routes Hub', ar: 'دليل الروابط والمسارات' },
  settings: { en: 'System Settings', ar: 'إعدادات النظام والأسعار' },
  website: { en: 'Website CMS', ar: 'محتوى الموقع' },
};

function renderPageComponent(p: PageKey, onNavigate: (p: PageKey) => void) {
  switch (p) {
    case 'overview': return <Overview onNavigate={onNavigate} />;
    case 'analytics': return <Analytics />;
    case 'server_health': return <ServerHealth />;
    case 'crashlytics': return <CrashlyticsErrors />;
    case 'finance': return <Finance />;
    case 'offers': return <Offers />;
    case 'partners': return <Partners />;
    case 'partner_portal': return <PartnerPortal />;
    case 'dawaty': return <Dawaty />;
    case 'local_store': return <LocalStore />;
    case 'digital_menu': return <DigitalMenu />;
    case 'cv_maker': return <CvMaker />;
    case 'qr_me': return <QrMe />;
    case 'ai_usage': return <AIUsage />;
    case 'users': return <UsersPage />;
    case 'support': return <SupportPage />;
    case 'staff_billing': return <StaffBilling />;
    case 'routes_hub': return <RoutesHub />;
    case 'settings': return <Settings onNavigate={onNavigate} />;
    case 'website': return <WebsiteCMS />;
    default: return <Overview onNavigate={onNavigate} />;
  }
}

function Dashboard() {
  const { role, can } = useRole();
  const { t } = useLocale();
  const defaultPage: PageKey = role === 'partner' ? 'partner_portal' : 'overview';
  const [page, setPage] = useState<PageKey>(defaultPage);
  const [visitedPages, setVisitedPages] = useState<Set<PageKey>>(() => new Set([defaultPage]));
  const [pendingCount, setPendingCount] = useState(0);
  const [supportCount, setSupportCount] = useState(0);
  const [moduleRetries, setModuleRetries] = useState<Record<string, number>>({});
  const handleRetryModule = useCallback((moduleKey: string) => {
    setModuleRetries(prev => ({ ...prev, [moduleKey]: (prev[moduleKey] || 0) + 1 }));
  }, []);
  const [showPendingModal, setShowPendingModal] = useState(false);
  const hasAlertedPendingRef = useRef(false);

  const refreshCounters = useCallback(async () => {
    if (role === 'partner') return;
    try {
      const [pending, ov] = await Promise.allSettled([
        api.payments.pending(),
        api.support.overview(),
      ]);
      if (pending.status === 'fulfilled') {
        const count = pending.value.meta.total;
        setPendingCount(count);
        if (count > 0 && !hasAlertedPendingRef.current) {
          hasAlertedPendingRef.current = true;
          setShowPendingModal(true);
          playPendingAlertSound();
        }
      }
      if (ov.status === 'fulfilled') setSupportCount(ov.value.data.unread_badge || 0);
    } catch {
      // Promise.allSettled never rejects; counters simply keep their last value.
    }
  }, [role]);

  useEffect(() => { refreshCounters(); }, [refreshCounters]);

  useEffect(() => {
    if (role === 'partner' && page !== 'partner_portal') {
      setPage('partner_portal');
    } else if (role !== 'partner' && page === 'partner_portal') {
      setPage('overview');
    }
  }, [role, page]);

  const handleNavigate = useCallback((p: PageKey) => {
    if (can(p)) {
      setVisitedPages(prev => {
        if (prev.has(p)) return prev;
        const next = new Set(prev);
        next.add(p);
        return next;
      });
      setPage(p);
    }
  }, [can]);

  // Keep visitedPages in sync with current role permissions
  useEffect(() => {
    setVisitedPages(prev => {
      const next = new Set<PageKey>();
      for (const p of prev) {
        if (can(p)) next.add(p);
      }
      if (!next.has(page) && can(page)) {
        next.add(page);
      }
      return next;
    });
  }, [can, page]);

  return (
    <Layout current={page} onNavigate={handleNavigate} pendingCount={pendingCount} supportCount={supportCount}>
      {!can(page) ? (
        <EmptyState
          icon={<ShieldAlert className="w-5 h-5" />}
          title={t('common.access_restricted')}
          message={t('common.access_restricted_msg', { role })}
        />
      ) : (
        Array.from(visitedPages).map(p => {
          const isCurrent = p === page;
          return (
            <div
              key={p}
              style={{ display: isCurrent ? 'block' : 'none' }}
              className={isCurrent ? 'animate-fade-in' : undefined}
            >
              <ErrorBoundary
                key={`${p}-${moduleRetries[p] || 0}`}
                moduleKey={p}
                moduleName={MODULE_METADATA[p]?.en || p}
                moduleNameAr={MODULE_METADATA[p]?.ar || p}
                onRetry={() => handleRetryModule(p)}
                onNavigateHome={() => handleNavigate('overview')}
              >
                <Suspense fallback={<PageLoadingFallback />}>
                  {renderPageComponent(p, handleNavigate)}
                </Suspense>
              </ErrorBoundary>
            </div>
          );
        })
      )}

      {/* Central modal for manual payment approval alert */}
      <PendingPaymentAlertModal
        open={showPendingModal}
        pendingCount={pendingCount}
        onReview={() => {
          setShowPendingModal(false);
          handleNavigate('finance');
        }}
        onClose={() => setShowPendingModal(false)}
      />
    </Layout>
  );
}

function AppInner() {
  const { isAuthenticated, role } = useAuth();

  if (!isAuthenticated) return <Login />;

  // SEC-09: least privilege when the stored role is missing — never default to owner.
  return (
    <RoleProvider initialRole={role ?? 'viewer'}>
      <Dashboard />
    </RoleProvider>
  );
}

function App() {
  return (
    <LocaleProvider>
      <AuthProvider>
        <ToastProvider>
          <AppInner />
        </ToastProvider>
      </AuthProvider>
    </LocaleProvider>
  );
}

export default App;
