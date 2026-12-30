import { useState, useEffect, useCallback } from 'react';
import {
  QrCode, Sparkles, Eye, Zap,
  RefreshCw, BarChart2, Layers, Users, Settings, Search, X, ChevronLeft, ChevronRight
} from 'lucide-react';
import { PageHeader } from '@/components/Layout';
import { KPICard } from '@/components/KPICard';
import { AppUsersManager } from '@/components/AppUsersManager';
import { AppSettingsManager } from '@/components/AppSettingsManager';
import { useToast } from '@/context/ToastContext';
import { useLocale } from '@/context/LocaleContext';
import { useRole } from '@/context/RoleContext';
import { api, errorMessage } from '@/lib/api';
import { timeAgo } from '@/lib/format';

interface QrStats {
  total_qrs: number;
  total_scans: number;
  scans_today: number;
  scans_last_7_days: number;
  active_users: number;
  paid_unlocks: number;
  custom_colors_count: number;
  custom_profiles_count: number;
  by_type: Array<{ label: string; count: number; pct: number }>;
}

interface QrRow {
  id: string | number;
  type?: string;
  title?: string;
  profile_name?: string;
  slug?: string;
  scans_count?: number;
  view_count?: number;
  created_at?: string;
}

const QR_PER_PAGE = 20;

export function QrMe() {
  const toast = useToast();
  const { t, locale } = useLocale();
  const { can } = useRole();
  const canViewAppSettings = can('app_settings') || can('settings');
  
  // Real data state
  const [stats, setStats] = useState<QrStats>({
    total_qrs: 0,
    total_scans: 0,
    scans_today: 0,
    scans_last_7_days: 0,
    active_users: 0,
    paid_unlocks: 0,
    custom_colors_count: 0,
    custom_profiles_count: 0,
    by_type: [],
  });
  const [qrs, setQrs] = useState<QrRow[]>([]);
  const [loadingQrs, setLoadingQrs] = useState(false);
  const [qrsError, setQrsError] = useState<string | null>(null);
  const [qrSearch, setQrSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [qrPage, setQrPage] = useState(1);
  const [qrTotal, setQrTotal] = useState(0);
  const [activeTab, setActiveTab] = useState<'stats' | 'users' | 'settings' | 'recent'>('stats');

  const fetchStats = useCallback(async () => {
    try {
      const res = await api.qrMe.stats();
      if (res?.data) {
        setStats(res.data);
      }
    } catch (err) {
      toast.error(t('sys.qr_stats_failed'), errorMessage(err, t('common.load_failed')));
    }
  }, [t, toast]);

  // DASH-04: server-side search + pagination (debounced 300ms).
  useEffect(() => {
    const id = setTimeout(() => { setDebouncedSearch(qrSearch.trim()); setQrPage(1); }, 300);
    return () => clearTimeout(id);
  }, [qrSearch]);

  const fetchQrs = useCallback(async () => {
    setLoadingQrs(true);
    setQrsError(null);
    try {
      const res = await api.qrMe.list({ page: qrPage, per_page: QR_PER_PAGE, search: debouncedSearch || undefined });
      const rows: QrRow[] = Array.isArray(res?.data) ? res.data : [];
      setQrs(rows);
      setQrTotal(Number(res?.meta?.total ?? rows.length));
    } catch (err) {
      setQrsError(errorMessage(err, t('common.load_failed')));
    } finally {
      setLoadingQrs(false);
    }
  }, [qrPage, debouncedSearch, t]);

  useEffect(() => { fetchStats(); }, [fetchStats]);

  useEffect(() => { fetchQrs(); }, [fetchQrs]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('qr.title')}
        description={t('qr.description')}
        icon={<QrCode className="w-5 h-5" />}
      />

      {/* ── KPI Grid (100% Real Database Metrics) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KPICard
          label={t('qr.kpi_total_qrs')}
          value={stats.total_qrs}
          format="num"
          icon={<QrCode className="w-4 h-4" />}
        />
        <KPICard
          label={t('qr.kpi_total_scans')}
          value={stats.total_scans}
          format="num"
          icon={<Eye className="w-4 h-4" />}
          accent="success"
        />
        <KPICard
          label={t('qr.kpi_scans_today')}
          value={stats.scans_today}
          format="num"
          icon={<Zap className="w-4 h-4" />}
          accent="warning"
        />
        <KPICard
          label={t('qr.kpi_active_users')}
          value={stats.active_users}
          format="num"
          icon={<Layers className="w-4 h-4" />}
        />
      </div>

      {/* ── Navigation SubTabs (Tactile Segmented Control) ── */}
      <div className="flex items-center gap-1.5 p-1.5 mb-6 rounded-2xl bg-ink-900/80 border border-ink-800/80 backdrop-blur-md shadow-inner overflow-x-auto scrollbar-none">
        {([
          { key: 'stats' as const, label: t('qr.tab_stats'), icon: <BarChart2 className="w-4 h-4" /> },
          { key: 'users' as const, label: t('qr.tab_users'), icon: <Users className="w-4 h-4" /> },
          ...(canViewAppSettings ? [{ key: 'settings' as const, label: t('sys.qr.app_settings'), icon: <Settings className="w-4 h-4" /> }] : []),
          { key: 'recent' as const, label: t('qr.tab_recent'), icon: <Layers className="w-4 h-4" /> },
        ]).map(tTab => {
          const isActive = activeTab === tTab.key;
          return (
            <button
              key={tTab.key}
              onClick={() => setActiveTab(tTab.key)}
              className={`flex items-center gap-2.5 px-4 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 ease-out shrink-0 active:scale-[0.97] ${
                isActive
                  ? 'bg-gradient-to-r from-ink-800 to-ink-850 text-brand-300 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)] border border-ink-700/60 ring-1 ring-brand-500/20'
                  : 'text-ink-400 hover:text-ink-200 hover:bg-ink-800/40 border border-transparent'
              }`}
            >
              <span className={`transition-transform duration-200 ${isActive ? 'scale-110 text-brand-400' : 'text-ink-400'}`}>
                {tTab.icon}
              </span>
              <span>{tTab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ── Tab 1: Stats & Overview ── */}
      {activeTab === 'stats' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="card p-6 rounded-2xl border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] space-y-4">
            <h3 className="text-sm font-bold text-ink-100 flex items-center gap-2">
              <Layers className="w-4 h-4 text-brand-400" />
              <span>{t('qr.popular_formats')}</span>
            </h3>
            {stats.by_type.length === 0 ? (
              <div className="py-8 text-center text-xs text-ink-500">
                {t('qr.no_qrs_yet')}
              </div>
            ) : (
              <div className="space-y-3.5">
                {stats.by_type.map(item => (
                  <div key={item.label} className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-ink-200 font-medium">{item.label}</span>
                      <span className="font-semibold text-ink-400 tabular-nums">{item.count} ({item.pct}%)</span>
                    </div>
                    <div className="w-full h-2 bg-ink-800/80 rounded-full overflow-hidden p-0.5 border border-ink-750">
                      <div
                        className="h-full bg-gradient-to-r from-brand-600 to-brand-400 rounded-full transition-all duration-500 ease-out"
                        style={{ width: `${item.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card p-6 rounded-2xl border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] space-y-4">
            <h3 className="text-sm font-bold text-ink-100 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>{t('qr.customization_usage')}</span>
            </h3>
            <div className="grid grid-cols-2 gap-3.5">
              <div className="p-4 bg-ink-950/60 rounded-xl border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] hover:border-ink-700/80 transition-all duration-200">
                <p className="text-2xs font-semibold text-ink-400 uppercase tracking-wider">{t('qr.custom_colors')}</p>
                <p className="text-xl font-bold text-ink-100 mt-1 tabular-nums">{stats.custom_colors_count}</p>
                <p className="text-2xs font-medium text-brand-400 mt-1">
                  {stats.total_qrs > 0 ? `${Math.round((stats.custom_colors_count / stats.total_qrs) * 100)}%` : '—'}
                </p>
              </div>
              <div className="p-4 bg-ink-950/60 rounded-xl border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] hover:border-ink-700/80 transition-all duration-200">
                <p className="text-2xs font-semibold text-ink-400 uppercase tracking-wider">{t('qr.business_cards')}</p>
                <p className="text-xl font-bold text-ink-100 mt-1 tabular-nums">{stats.custom_profiles_count}</p>
                <p className="text-2xs font-medium text-brand-400 mt-1">
                  {stats.total_qrs > 0 ? `${Math.round((stats.custom_profiles_count / stats.total_qrs) * 100)}%` : '—'}
                </p>
              </div>
              <div className="p-4 bg-ink-950/60 rounded-xl border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] hover:border-ink-700/80 transition-all duration-200">
                <p className="text-2xs font-semibold text-ink-400 uppercase tracking-wider">{t('qr.paid_unlocks')}</p>
                <p className="text-xl font-bold text-amber-300 mt-1 tabular-nums">{stats.paid_unlocks}</p>
                <p className="text-2xs font-medium text-amber-400 mt-1">{stats.paid_unlocks} VIP</p>
              </div>
              <div className="p-4 bg-ink-950/60 rounded-xl border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] hover:border-ink-700/80 transition-all duration-200">
                <p className="text-2xs font-semibold text-ink-400 uppercase tracking-wider">{t('qr.kpi_total_scans')}</p>
                <p className="text-xl font-bold text-emerald-300 mt-1 tabular-nums">{stats.total_scans}</p>
                <p className="text-2xs font-medium text-emerald-400 mt-1">{stats.scans_today} today</p>
              </div>
            </div>
          </div>
        </div>
      )}


      {/* ── Tab: App Settings ── */}
      {activeTab === 'settings' && canViewAppSettings && (
        <AppSettingsManager
          appId="qr_me"
          appNameAr="تطبيق كيو آر مي QR Me"
          appNameEn="QR Me Barcode"
          icon={<QrCode className="w-5 h-5 text-accent-400" />}
          descriptionAr="إعدادات التسعير، التحديث الإجباري، إيقاف التحديث، وروابط المتاجر الخاصة بتطبيق كيو آر مي."
        />
      )}

      {/* ── Tab 3: Recent Generations (Real database list) ── */}
      {activeTab === 'recent' && (() => {
        const filteredQrs = qrs;
        const qrPages = Math.max(1, Math.ceil(qrTotal / QR_PER_PAGE));

        return (
          <div className="card rounded-2xl border border-ink-800/80 overflow-hidden shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
            <div className="p-4 sm:p-5 border-b border-ink-800/80 bg-ink-950/40 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-brand-500/10 text-brand-400 border border-brand-500/25 flex items-center justify-center shrink-0 shadow-sm">
                  <QrCode className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-ink-50">{t('qr.tab_recent')}</h3>
                    <span className="text-3xs font-bold px-2 py-0.5 rounded-full bg-brand-500/15 text-brand-300 border border-brand-500/25 tabular-nums">
                      {qrTotal}
                    </span>
                  </div>
                  <p className="text-2xs text-ink-400 mt-0.5">
                    {t('sys.qr.live_stream_of_user_generated_qr')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-ink-400" aria-hidden="true" />
                  <input
                    type="text"
                    placeholder={t('sys.qr.search_qrs_slugs')}
                    value={qrSearch}
                    onChange={(e) => setQrSearch(e.target.value)}
                    aria-label={t('sys.qr_search')}
                    className="w-full bg-ink-950 border border-ink-750 rounded-xl ps-9 pe-9 py-2 min-h-[42px] text-xs text-ink-100 placeholder-ink-500 focus:outline-none focus:border-brand-500"
                  />
                  {qrSearch && (
                    <button
                      onClick={() => setQrSearch('')}
                      aria-label={t('table.clear_search')}
                      className="absolute end-3 top-1/2 -translate-y-1/2 text-ink-400 hover:text-ink-200"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
            {qrsError && (
              <div role="alert" className="px-5 py-3 text-xs text-danger-300 bg-danger-500/5 border-b border-danger-500/20 flex items-center justify-between">
                <span>{qrsError}</span>
                <button onClick={fetchQrs} className="btn-ghost text-xs">{t('state.try_again')}</button>
              </div>
            )}
            {loadingQrs ? (
              <div className="p-12 text-center text-xs text-ink-400 flex flex-col items-center justify-center gap-3">
                <RefreshCw className="w-6 h-6 animate-spin text-brand-400" />
                <span className="font-medium">{t('common.loading')}</span>
              </div>
            ) : filteredQrs.length === 0 ? (
              <div className="p-12 text-center flex flex-col items-center justify-center">
                <p className="text-sm font-bold text-ink-100 mb-1">
                  {qrSearch ? t('sys.qr.no_matching_qr_codes') : t('qr.no_qrs_yet')}
                </p>
                <p className="text-xs text-ink-400 max-w-sm mb-3">
                  {qrSearch ? t('sys.qr.try_adjusting_search_terms') : t('qr.no_qrs_desc')}
                </p>
                {qrSearch && (
                  <button onClick={() => setQrSearch('')} className="btn-secondary text-xs px-3.5 py-1.5 rounded-xl active:scale-95">
                    {t('sys.qr.clear_search')}
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead className="bg-ink-900/60 text-2xs uppercase tracking-wider text-ink-400 border-b border-ink-800/80">
                    <tr>
                      <th className="py-3.5 px-4">{t('qr.th_type')}</th>
                      <th className="py-3.5 px-4">{t('qr.th_title')}</th>
                      <th className="py-3.5 px-4">{t('qr.th_slug')}</th>
                      <th className="py-3.5 px-4">{t('qr.th_scans')}</th>
                      <th className="py-3.5 px-4">{t('qr.th_created')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-800/50">
                    {filteredQrs.map(q => (
                      <tr key={q.id} className="hover:bg-ink-800/35 transition-colors">
                        <td className="py-3.5 px-4 font-semibold text-brand-300 flex items-center gap-2">
                          <QrCode className="w-3.5 h-3.5 text-ink-400" />
                          <span>{q.type || 'Text'}</span>
                        </td>
                        <td className="py-3.5 px-4 text-ink-200 font-medium">{q.title || q.profile_name || 'QR Code'}</td>
                        <td className="py-3.5 px-4 text-ink-400 font-mono text-2xs">{q.slug || q.id}</td>
                        <td className="py-3.5 px-4 text-ink-200 font-mono font-bold tabular-nums">{q.scans_count || q.view_count || 0}</td>
                        <td className="py-3.5 px-4 text-ink-400 whitespace-nowrap">{q.created_at ? timeAgo(q.created_at, locale) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {qrTotal > QR_PER_PAGE && (
                  <div className="flex items-center justify-between px-4 py-3 border-t border-ink-800">
                    <p className="text-xs text-ink-400 tabular-nums">
                      {t('table.showing', { from: (qrPage - 1) * QR_PER_PAGE + 1, to: Math.min(qrPage * QR_PER_PAGE, qrTotal), total: qrTotal })}
                    </p>
                    <div className="flex items-center gap-1">
                      <button onClick={() => setQrPage(p => Math.max(1, p - 1))} disabled={qrPage <= 1} className="btn-ghost p-1.5 disabled:opacity-30" aria-label={t('table.prev')}>
                        <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
                      </button>
                      <span className="text-xs text-ink-300 px-2 tabular-nums">{t('table.page_of', { page: qrPage, pages: qrPages })}</span>
                      <button onClick={() => setQrPage(p => Math.min(qrPages, p + 1))} disabled={qrPage >= qrPages} className="btn-ghost p-1.5 disabled:opacity-30" aria-label={t('table.next')}>
                        <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* ── Tab 4: App Users ── */}
      {activeTab === 'users' && (
        <AppUsersManager product="qr_me" productNameAr="كيو آر مي" productNameEn="QR Me" />
      )}
    </div>
  );
}
