import { useState, useEffect, useCallback, type ReactNode } from 'react';
import {
  Server, Cpu, HardDrive, Database, RefreshCw, Zap,
  AlertTriangle, Clock, Trash2, Globe, Activity, Smartphone,
} from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import type { HealthIndicator, ServerMetrics } from '@/lib/types';
import { useToast } from '@/context/ToastContext';
import { useLocale } from '@/context/LocaleContext';
import { ErrorState } from '@/components/EmptyState';
import { formatHealthName, timeAgo } from '@/lib/format';

const DASH = '—';

// Full class strings (Tailwind JIT cannot see dynamically built class names).
const TONES = {
  rose: { badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40', dot: 'bg-rose-400', ring: 'text-rose-500', icon: 'text-rose-400' },
  amber: { badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40', dot: 'bg-amber-400', ring: 'text-amber-500', icon: 'text-amber-400' },
  emerald: { badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', dot: 'bg-emerald-400', ring: 'text-emerald-500', icon: 'text-emerald-400' },
  ink: { badge: 'bg-ink-800/60 text-ink-300 border-ink-700', dot: 'bg-ink-500', ring: 'text-ink-500', icon: 'text-ink-400' },
} as const;

/**
 * INT-16: everything on this page comes from GET /admin/server/metrics and GET /admin/health.
 * Missing values render as "—" instead of invented defaults.
 */
export function ServerHealth() {
  const toast = useToast();
  const { t, isRTL, locale } = useLocale();
  const [metrics, setMetrics] = useState<ServerMetrics | null>(null);
  const [health, setHealth] = useState<HealthIndicator[]>([]);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const [autoRefreshInterval, setAutoRefreshInterval] = useState<number>(30);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);

  const fetchAll = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    const [m, h] = await Promise.allSettled([api.system.serverMetrics(), api.team.health()]);
    if (m.status === 'fulfilled') {
      setMetrics(m.value);
      setLoadError(null);
      setLastRefreshed(new Date());
    } else {
      const msg = errorMessage(m.reason, t('sys.sh_metrics_failed'));
      setLoadError(msg);
      if (isManual) toast.error(t('sys.sh_metrics_failed'), msg);
    }
    if (h.status === 'fulfilled') {
      setHealth(h.value);
      setHealthError(null);
    } else {
      setHealthError(errorMessage(h.reason, t('sys.health_failed')));
    }
    setLoading(false);
    if (isManual) setRefreshing(false);
  }, [t, toast]);

  useEffect(() => {
    fetchAll(false);
  }, [fetchAll]);

  useEffect(() => {
    if (autoRefreshInterval <= 0) return;
    const timer = setInterval(() => fetchAll(false), autoRefreshInterval * 1000);
    return () => clearInterval(timer);
  }, [autoRefreshInterval, fetchAll]);

  const handleClearCache = async () => {
    setClearingCache(true);
    try {
      const res = await api.system.clearCache();
      toast.success(t('sys.sh_cache_cleared'), res.message);
      await fetchAll(false);
    } catch (err) {
      toast.error(t('sys.sh_cache_failed'), errorMessage(err, t('common.action_failed')));
    } finally {
      setClearingCache(false);
    }
  };

  const getStatusColor = (percent: number) => {
    if (percent >= 85) return 'text-rose-400 bg-rose-500/10 border-rose-500/30';
    if (percent >= 65) return 'text-amber-400 bg-amber-500/10 border-amber-500/30';
    return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30';
  };

  const getProgressColor = (percent: number) => {
    if (percent >= 85) return 'bg-rose-500';
    if (percent >= 65) return 'bg-amber-500';
    return 'bg-emerald-500';
  };

  if (loading && !metrics) {
    return (
      <div className="p-6 space-y-6" aria-busy="true">
        <div className="flex items-center justify-between">
          <div className="h-8 w-48 bg-ink-800 rounded-lg animate-pulse" />
          <div className="h-10 w-32 bg-ink-800 rounded-lg animate-pulse" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="h-36 bg-ink-900 border border-ink-800 rounded-2xl animate-pulse" />
          ))}
        </div>
        <div className="h-72 bg-ink-900 border border-ink-800 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (!metrics && loadError) {
    return <ErrorState message={loadError} onRetry={() => { setLoading(true); fetchAll(true); }} />;
  }

  const stressScore = metrics?.stress_score;
  const stressLevel = metrics?.stress_level;
  const tone = TONES[stressLevel === 'critical' ? 'rose' : stressLevel === 'moderate' ? 'amber' : stressLevel === 'optimal' ? 'emerald' : 'ink'];
  const val = (v: unknown) => (v === undefined || v === null || v === '' ? DASH : String(v));

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Server className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-ink-50">{t('sys.sh_title')}</h1>
            <p className="text-xs text-ink-400">{t('sys.sh_subtitle')}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 px-3.5 min-h-[42px] rounded-xl bg-ink-950 border border-ink-750 text-xs text-ink-300 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)]">
            <Clock className="w-4 h-4 text-ink-400" />
            <span className="font-medium">{t('sys.sh_auto')}</span>
            <select
              value={autoRefreshInterval}
              onChange={(e) => setAutoRefreshInterval(Number(e.target.value))}
              aria-label={t('sys.sh_auto_interval')}
              className="bg-transparent border-0 text-ink-100 font-bold focus:outline-none cursor-pointer pe-1"
            >
              <option value={10}>10s</option>
              <option value={30}>30s</option>
              <option value={60}>60s</option>
              <option value={0}>{t('sys.sh_off')}</option>
            </select>
          </div>

          <button
            onClick={handleClearCache}
            disabled={clearingCache}
            className="flex items-center gap-2 px-4 min-h-[42px] rounded-xl bg-ink-850 hover:bg-ink-800 text-ink-200 border border-ink-750 text-xs font-bold transition-all duration-200 active:scale-95 disabled:opacity-50 cursor-pointer shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]"
          >
            <Trash2 className={`w-3.5 h-3.5 ${clearingCache ? 'animate-spin' : ''}`} />
            <span>{clearingCache ? t('sys.sh_clearing') : t('sys.sh_clear_cache')}</span>
          </button>

          <button
            onClick={() => fetchAll(true)}
            disabled={refreshing}
            className="btn-primary flex items-center gap-2 px-4 min-h-[42px] rounded-xl text-xs font-bold shadow-md transition-all duration-200 active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? t('sys.sh_refreshing') : t('common.refresh')}</span>
          </button>
        </div>
      </div>

      {loadError && metrics && (
        <div role="alert" className="flex items-center gap-2 p-3 rounded-xl border bg-rose-500/10 border-rose-500/30 text-rose-300 text-xs">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{t('sys.sh_stale', { msg: loadError })}</span>
        </div>
      )}

      {/* Alerts from the backend */}
      {metrics?.alerts && metrics.alerts.length > 0 && (
        <div className="space-y-2">
          {metrics.alerts.map((alert, idx) => (
            <div
              key={idx}
              className={`flex items-center justify-between p-3.5 rounded-xl border ${
                alert.level === 'critical'
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
              }`}
            >
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span className="text-xs font-medium">{isRTL ? alert.message_ar : alert.message_en}</span>
              </div>
              <span className="text-2xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-ink-950/40">
                {alert.level}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Hero Stress Card */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-ink-900 via-ink-900 to-ink-950 border border-ink-800 p-6 shadow-xl">
        <div className="absolute top-0 end-0 w-96 h-96 bg-brand-500/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${tone.badge} ${stressLevel === 'critical' ? 'animate-pulse' : ''}`}>
                <span className={`w-2 h-2 rounded-full ${tone.dot}`} />
                {val(isRTL ? metrics?.stress_status_ar : metrics?.stress_status_en)}
              </span>
              <span className="text-2xs text-ink-400">
                {t('sys.sh_last_sync')} {lastRefreshed ? lastRefreshed.toLocaleTimeString(locale === 'ar' ? 'ar-EG' : 'en-US') : DASH}
              </span>
            </div>
            <h2 className="text-2xl font-black text-ink-50">{t('sys.sh_stress_title')}</h2>
            <p className="text-xs text-ink-400 max-w-xl">{t('sys.sh_stress_desc')}</p>

            <div className="flex flex-wrap items-center gap-2 pt-2" dir="ltr">
              <Pill label="OS" value={val(metrics?.system?.os_name)} />
              <Pill label="PHP" value={val(metrics?.system?.php_version)} />
              <Pill label="Laravel" value={metrics?.system?.laravel_version ? `v${metrics.system.laravel_version}` : DASH} />
              <Pill label="Uptime" value={val(metrics?.system?.uptime_human)} accent />
              <Pill label="IP" value={val(metrics?.system?.server_ip)} />
            </div>
          </div>

          <div className="flex items-center gap-4 bg-ink-950/60 border border-ink-800/80 p-5 rounded-2xl shrink-0">
            <div className="text-center">
              <div className="text-3xl font-black text-ink-50 flex items-center justify-center gap-1 tabular-nums" dir="ltr">
                {stressScore ?? DASH}
                <span className="text-sm font-normal text-ink-400">/ 100</span>
              </div>
              <p className="text-2xs text-ink-400 mt-0.5">{t('sys.sh_stress_score')}</p>
            </div>
            <div className="w-16 h-16 relative flex items-center justify-center">
              <svg className="w-16 h-16 -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
                <path className="text-ink-800" strokeWidth="3.5" stroke="currentColor" fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
                {stressScore !== undefined && (
                  <path
                    className={tone.ring}
                    strokeDasharray={`${Math.min(100, Math.max(2, stressScore))}, 100`}
                    strokeWidth="3.5" strokeLinecap="round" stroke="currentColor" fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                )}
              </svg>
              <Zap className={`w-5 h-5 absolute ${tone.icon}`} />
            </div>
          </div>
        </div>
      </div>

      {/* 4 Core Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          icon={<Cpu className="w-4 h-4 text-blue-400" />} tone="blue"
          title={t('sys.sh_cpu')} subtitle={metrics?.cpu ? t('sys.sh_cores', { n: metrics.cpu.cores }) : DASH}
          percent={metrics?.cpu?.usage_percent} getStatusColor={getStatusColor} getProgressColor={getProgressColor}
          footer={<>
            <span>{t('sys.sh_load')} 1m: <b className="text-ink-200 font-mono">{val(metrics?.cpu?.load_1m)}</b></span>
            <span>5m: <b className="text-ink-200 font-mono">{val(metrics?.cpu?.load_5m)}</b></span>
            <span>15m: <b className="text-ink-200 font-mono">{val(metrics?.cpu?.load_15m)}</b></span>
          </>}
        />
        <MetricCard
          icon={<Activity className="w-4 h-4 text-purple-400" />} tone="purple"
          title={t('sys.sh_ram')} subtitle={`${val(metrics?.memory?.used_formatted)} / ${val(metrics?.memory?.total_formatted)}`}
          percent={metrics?.memory?.usage_percent} getStatusColor={getStatusColor} getProgressColor={getProgressColor}
          footer={<>
            <span>{t('sys.sh_free')}: <b className="text-ink-200 font-mono">{val(metrics?.memory?.free_formatted)}</b></span>
            <span>{t('sys.sh_php_peak')}: <b className="text-ink-200 font-mono">{val(metrics?.memory?.php_peak_formatted)}</b></span>
          </>}
        />
        <MetricCard
          icon={<HardDrive className="w-4 h-4 text-amber-400" />} tone="amber"
          title={t('sys.sh_disk')} subtitle={`${val(metrics?.storage?.used_formatted)} / ${val(metrics?.storage?.total_formatted)}`}
          percent={metrics?.storage?.usage_percent} getStatusColor={getStatusColor} getProgressColor={getProgressColor}
          footer={<>
            <span>{t('sys.sh_free')}: <b className="text-ink-200 font-mono">{val(metrics?.storage?.free_formatted)}</b></span>
            <span>{t('sys.sh_uploads')}: <b className="text-ink-200 font-mono">{val(metrics?.storage?.uploads_formatted)}</b></span>
          </>}
        />

        {/* Database */}
        <div className="card p-5 rounded-2xl border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] space-y-4 hover:border-ink-700/80 transition-all duration-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center shrink-0 shadow-soft">
                <Database className="w-4 h-4 text-emerald-400" />
              </div>
              <div>
                <p className="text-xs font-bold text-ink-100">{t('sys.sh_db')}</p>
                <p className="text-2xs text-ink-400 mt-0.5">{metrics?.database?.driver ? metrics.database.driver.toUpperCase() : DASH}</p>
              </div>
            </div>
            <span className={`flex items-center gap-1.5 text-xs font-bold px-2.5 py-0.5 rounded-full tabular-nums border ${metrics?.database?.connected ? 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30' : 'text-rose-300 bg-rose-500/15 border-rose-500/30'}`}>
              <span className={`w-2 h-2 rounded-full ${metrics?.database?.connected ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'}`} />
              {metrics?.database?.ping_ms !== undefined ? `${metrics.database.ping_ms} ms` : DASH}
            </span>
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-2xs text-ink-400">
              <span>{t('sys.sh_db_size')}</span>
              <span className="font-bold text-ink-100 font-mono">{val(metrics?.database?.size_formatted)}</span>
            </div>
            <div className="flex items-center justify-between text-2xs text-ink-400">
              <span>{t('sys.sh_db_conn')}</span>
              <span className={`font-bold ${metrics?.database?.connected ? 'text-emerald-400' : 'text-rose-400'}`}>
                {metrics?.database ? (metrics.database.connected ? t('sys.connected') : t('sys.offline')) : DASH}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Services Connectivity Table (GET /admin/health) */}
      <div className="card rounded-2xl border border-ink-800/80 overflow-hidden shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
        <div className="px-5 py-4 border-b border-ink-800/80 bg-ink-950/40 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Globe className="w-4 h-4 text-brand-400" />
            <h3 className="text-sm font-bold text-ink-100">{t('sys.sh_services')}</h3>
          </div>
          <span className="text-2xs text-ink-400">{t('sys.sh_services_count', { n: health.length })}</span>
        </div>

        {healthError && (
          <p role="alert" className="px-5 py-3 text-xs text-rose-300 bg-rose-500/5 border-b border-rose-500/20">{healthError}</p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-start">
            <thead>
              <tr className="border-b border-ink-800/80 bg-ink-950/40 text-2xs font-semibold text-ink-400 uppercase tracking-wider">
                <th className="px-5 py-3 text-start">{t('sys.sh_th_service')}</th>
                <th className="px-5 py-3 text-start">{t('common.status')}</th>
                <th className="px-5 py-3 text-start">{t('sys.sh_th_latency')}</th>
                <th className="px-5 py-3 text-start">{t('sys.sh_th_checked')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800/60 text-xs">
              {health.length === 0 && !healthError && (
                <tr><td colSpan={4} className="px-5 py-6 text-center text-ink-500">{t('chart.no_data')}</td></tr>
              )}
              {health.map((svc) => (
                <tr key={svc.product} className="hover:bg-ink-850/40 transition">
                  <td className="px-5 py-3.5 font-medium text-ink-100">
                    <div className="flex items-center gap-2">
                      {svc.product === 'sms_gateway' ? <Smartphone className="w-4 h-4 text-ink-400" /> : <Activity className="w-4 h-4 text-ink-400" />}
                      <div>
                        <p>{formatHealthName(svc, locale)}</p>
                        <p className="text-2xs text-ink-500 font-mono">{svc.product}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3.5">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-2xs font-semibold border ${svc.reachable ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-rose-500/10 text-rose-400 border-rose-500/20'}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${svc.reachable ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                      {svc.reachable ? t('sys.operational') : t('sys.down')}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 font-mono text-ink-300">
                    {svc.product === 'sms_gateway'
                      ? <span>{t('health.battery')} <b className="text-ink-100">{svc.latency_ms}%</b></span>
                      : <span><b className="text-ink-100">{svc.latency_ms}</b> ms</span>}
                  </td>
                  <td className="px-5 py-3.5 text-ink-400">
                    {svc.last_sync ? timeAgo(svc.last_sync, locale) : DASH}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Pill({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <span className="px-2.5 py-1 rounded-lg bg-ink-800/60 border border-ink-700/60 text-2xs text-ink-300">
      {label}: <span className={`font-semibold ${accent ? 'text-emerald-400' : 'text-ink-100'}`}>{value}</span>
    </span>
  );
}

function MetricCard({ icon, tone, title, subtitle, percent, footer, getStatusColor, getProgressColor }: {
  icon: ReactNode;
  tone: 'blue' | 'purple' | 'amber';
  title: string;
  subtitle: string;
  percent?: number;
  footer: ReactNode;
  getStatusColor: (p: number) => string;
  getProgressColor: (p: number) => string;
}) {
  const p = typeof percent === 'number' ? percent : null;
  const toneCls = tone === 'blue' ? 'bg-blue-500/10 border-blue-500/25' : tone === 'purple' ? 'bg-purple-500/10 border-purple-500/25' : 'bg-amber-500/10 border-amber-500/25';
  return (
    <div className="card p-5 rounded-2xl border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] space-y-4 hover:border-ink-700/80 transition-all duration-200">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 shadow-soft ${toneCls}`}>
            {icon}
          </div>
          <div>
            <p className="text-xs font-bold text-ink-100">{title}</p>
            <p className="text-2xs text-ink-400 mt-0.5" dir="ltr">{subtitle}</p>
          </div>
        </div>
        <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border tabular-nums ${p !== null ? getStatusColor(p) : 'text-ink-400 border-ink-700'}`}>
          {p !== null ? `${p}%` : DASH}
        </span>
      </div>
      <div className="space-y-2">
        <div className="h-2 w-full bg-ink-800/80 rounded-full overflow-hidden p-0.5 border border-ink-750">
          <div
            className={`h-full rounded-full transition-all duration-500 ease-out ${getProgressColor(p ?? 0)}`}
            style={{ width: `${Math.min(100, p ?? 0)}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-2xs text-ink-400 pt-1">{footer}</div>
      </div>
    </div>
  );
}
