import { useCallback, useEffect, useState } from 'react';
import {
  Bug, ExternalLink, RefreshCw, AlertTriangle, Flame, CheckCircle2,
  Smartphone, Globe2, Search, Copy, Check, Trash2, Clock, Layers,
} from 'lucide-react';
import { PageHeader } from '@/components/Layout';
import { KPICard } from '@/components/KPICard';
import { CardSkeleton } from '@/components/Skeleton';
import { ErrorState, EmptyState } from '@/components/EmptyState';
import { Drawer } from '@/components/Drawer';
import { api, errorMessage } from '@/lib/api';
import { timeAgo, date } from '@/lib/format';
import { useLocale } from '@/context/LocaleContext';
import { useToast } from '@/context/ToastContext';

interface FirebaseProjectLink {
  app_id: string;
  name_ar: string;
  name_en: string;
  project_id: string;
  console_url: string;
}

interface CrashOverview {
  open_issues: number;
  fatal_open: number;
  total_occurrences_24h: number;
  total_occurrences_all: number;
  affected_apps: number;
  by_app: Array<{ app_id: string; issues_count: number; total_occurrences: number }>;
  firebase_projects: FirebaseProjectLink[];
}

interface CrashIssue {
  id: string;
  app_id: string;
  platform: string;
  severity: 'fatal' | 'error' | 'warning';
  exception_type?: string | null;
  message: string;
  stack_trace?: string | null;
  screen?: string | null;
  app_version?: string | null;
  os_version?: string | null;
  device_model?: string | null;
  user_email?: string | null;
  user_id?: string | null;
  occurrences: number;
  status: 'open' | 'investigating' | 'resolved' | 'ignored';
  first_seen_at?: string | null;
  last_seen_at?: string | null;
  resolved_at?: string | null;
  resolved_by?: string | null;
}

const APP_LABELS: Record<string, { ar: string; en: string }> = {
  digital_menu: { ar: 'المنيو الرقمي', en: 'Digital Menu' },
  dawaty: { ar: 'دعوتي', en: 'Dawaty' },
  cv_maker: { ar: 'صانع السيرة الذاتية', en: 'CV Maker' },
  local_store: { ar: 'براندك', en: 'Brandak' },
  data_usage: { ar: 'استهلاك البيانات', en: 'Data Usage' },
  qr_me: { ar: 'QR Me', en: 'QR Me' },
  dashboard: { ar: 'لوحة التحكم', en: 'Dashboard' },
  menu_web: { ar: 'ويب المنيو', en: 'Menu Web' },
  owner_web: { ar: 'بوابة المطاعم', en: 'Owner Web' },
};

function appLabel(id: string, ar: boolean): string {
  const entry = APP_LABELS[id];
  return entry ? (ar ? entry.ar : entry.en) : id;
}

export function CrashlyticsErrors() {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const toast = useToast();

  const [overview, setOverview] = useState<CrashOverview | null>(null);
  const [issues, setIssues] = useState<CrashIssue[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [appFilter, setAppFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('open');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<CrashIssue | null>(null);
  const [copiedStack, setCopiedStack] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ovRes, listRes] = await Promise.all([
        api.crashlytics.overview(),
        api.crashlytics.issues({
          app_id: appFilter === 'all' ? undefined : appFilter,
          severity: severityFilter === 'all' ? undefined : severityFilter,
          status: statusFilter === 'all' ? undefined : statusFilter,
          search: search.trim() || undefined,
          per_page: 50,
        }),
      ]);
      setOverview(ovRes?.data ?? null);
      setIssues(Array.isArray(listRes?.data) ? listRes.data : []);
    } catch (err) {
      setError(errorMessage(err, ar ? 'فشل تحميل سجل الأعطال' : 'Failed to load crash reports'));
    } finally {
      setLoading(false);
    }
  }, [appFilter, severityFilter, statusFilter, search, ar]);

  useEffect(() => {
    const id = setTimeout(() => { load(); }, search ? 250 : 0);
    return () => clearTimeout(id);
  }, [load, search]);

  const handleStatusChange = async (issue: CrashIssue, nextStatus: CrashIssue['status']) => {
    try {
      await api.crashlytics.updateStatus(issue.id, nextStatus);
      toast.success(ar ? 'تم تحديث حالة العطل' : 'Issue status updated');
      setIssues(prev => prev.map(i => i.id === issue.id ? { ...i, status: nextStatus } : i));
      if (selected?.id === issue.id) setSelected({ ...selected, status: nextStatus });
      load();
    } catch (err) {
      toast.error(ar ? 'فشل التحديث' : 'Update failed', errorMessage(err, ''));
    }
  };

  const handleDelete = async (issue: CrashIssue) => {
    try {
      await api.crashlytics.delete(issue.id);
      toast.success(ar ? 'تم حذف التقرير' : 'Crash report deleted');
      setIssues(prev => prev.filter(i => i.id !== issue.id));
      if (selected?.id === issue.id) setSelected(null);
      load();
    } catch (err) {
      toast.error(ar ? 'فشل الحذف' : 'Delete failed', errorMessage(err, ''));
    }
  };

  if (error && !overview) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-6 pb-10 animate-fade-in">
      <PageHeader
        title={ar ? 'مركز مراقبة الأعطال والأخطاء (Crashlytics)' : 'Crash & Error Monitoring Center'}
        description={
          ar
            ? 'رصد لحظي لجميع أعطال التطبيقات والويب مع تجميع التكرارات، تتبع الـ Stack Trace، وروابط مباشرة لمشاريع Firebase.'
            : 'Real-time crash telemetry across all Ouonex mobile & web apps with stack traces and direct Firebase Console links.'
        }
        icon={<Bug className="w-5 h-5" />}
        actions={
          <button onClick={load} className="btn-ghost min-h-[38px] px-3 rounded-xl text-xs flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{ar ? 'تحديث' : 'Refresh'}</span>
          </button>
        }
      />

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {loading && !overview ? Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />) : (
          <>
            <KPICard
              label={ar ? 'أعطال مفتوحة' : 'Open Issues'}
              value={overview?.open_issues ?? 0}
              format="num"
              icon={<Bug className="w-4 h-4" />}
              accent={(overview?.open_issues ?? 0) > 0 ? 'warning' : 'success'}
            />
            <KPICard
              label={ar ? 'أعطال حرجة (Fatal)' : 'Fatal Crashes'}
              value={overview?.fatal_open ?? 0}
              format="num"
              icon={<Flame className="w-4 h-4" />}
              accent={(overview?.fatal_open ?? 0) > 0 ? 'danger' : 'success'}
            />
            <KPICard
              label={ar ? 'تكرارات آخر 24 ساعة' : 'Occurrences (24h)'}
              value={overview?.total_occurrences_24h ?? 0}
              format="num"
              icon={<Clock className="w-4 h-4" />}
            />
            <KPICard
              label={ar ? 'التطبيقات المتأثرة' : 'Affected Apps'}
              value={overview?.affected_apps ?? 0}
              format="num"
              icon={<Layers className="w-4 h-4" />}
            />
          </>
        )}
      </div>

      {/* Direct Firebase Crashlytics Projects Strip */}
      {overview?.firebase_projects && overview.firebase_projects.length > 0 && (
        <div className="card p-4 rounded-2xl border border-ink-800/80 bg-ink-900/50 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-ink-200 flex items-center gap-2">
              <Flame className="w-4 h-4 text-amber-400" />
              <span>{ar ? 'روابط Firebase Crashlytics المباشرة لكل تطبيق' : 'Direct Firebase Crashlytics Consoles'}</span>
            </p>
            <span className="text-3xs text-ink-400 font-mono">POST /api/v1/telemetry/crashes</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {overview.firebase_projects.map((p) => (
              <a
                key={p.project_id}
                href={p.console_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-ink-950/80 hover:bg-ink-850 border border-ink-800 hover:border-amber-500/40 text-xs font-semibold text-ink-200 transition-all"
              >
                <span>{ar ? p.name_ar : p.name_en}</span>
                <span className="text-3xs font-mono text-ink-500">({p.project_id})</span>
                <ExternalLink className="w-3 h-3 text-amber-400" />
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center gap-3 p-3.5 rounded-2xl bg-ink-900/80 border border-ink-800/80">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-ink-500 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={ar ? 'ابحث في رسالة الخطأ، الشاشة، الجهاز...' : 'Search error message, screen, device...'}
            className="input w-full ps-9 min-h-[38px] rounded-xl text-xs"
          />
        </div>

        <select value={appFilter} onChange={e => setAppFilter(e.target.value)} className="input min-h-[38px] px-3 rounded-xl text-xs bg-ink-950">
          <option value="all">{ar ? 'كل التطبيقات' : 'All Apps'}</option>
          {Object.entries(APP_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{ar ? v.ar : v.en}</option>
          ))}
        </select>

        <select value={severityFilter} onChange={e => setSeverityFilter(e.target.value)} className="input min-h-[38px] px-3 rounded-xl text-xs bg-ink-950">
          <option value="all">{ar ? 'كل المستويات' : 'All Severities'}</option>
          <option value="fatal">Fatal</option>
          <option value="error">Error</option>
          <option value="warning">Warning</option>
        </select>

        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="input min-h-[38px] px-3 rounded-xl text-xs bg-ink-950">
          <option value="all">{ar ? 'كل الحالات' : 'All Statuses'}</option>
          <option value="open">{ar ? 'مفتوح' : 'Open'}</option>
          <option value="investigating">{ar ? 'قيد الفحص' : 'Investigating'}</option>
          <option value="resolved">{ar ? 'تم الحل' : 'Resolved'}</option>
          <option value="ignored">{ar ? 'متجاهل' : 'Ignored'}</option>
        </select>
      </div>

      {/* Issues List */}
      <div className="card rounded-2xl border border-ink-800/80 bg-ink-900/50 overflow-hidden">
        {issues.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<CheckCircle2 className="w-6 h-6 text-emerald-400" />}
              title={ar ? 'لا توجد أعطال مسجلة في هذا الفلتر' : 'No crash issues in this filter'}
              message={
                ar
                  ? 'مستقبل الأعطال متصل وجاهز — أي خطأ غير معالج يظهر في التطبيقات أو الموقع سيصل هنا فوراً مع الـ Stack Trace الكامل.'
                  : 'Crash telemetry is live and connected — any uncaught crash from mobile or web apps will appear here in real time.'
              }
            />
          </div>
        ) : (
          <div className="divide-y divide-ink-800/70">
            {issues.map((issue) => (
              <div
                key={issue.id}
                onClick={() => setSelected(issue)}
                className="p-4 hover:bg-ink-850/60 transition-colors cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`badge text-3xs font-bold uppercase ${
                      issue.severity === 'fatal'
                        ? 'bg-danger-500/15 text-danger-300 border border-danger-500/30'
                        : issue.severity === 'error'
                          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                          : 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                    }`}>
                      {issue.severity}
                    </span>
                    <span className="badge text-3xs bg-ink-800 text-ink-200 border border-ink-700">
                      {appLabel(issue.app_id, ar)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-3xs text-ink-400">
                      {issue.platform === 'web' ? <Globe2 className="w-3 h-3" /> : <Smartphone className="w-3 h-3" />}
                      {issue.platform}{issue.app_version ? ` · v${issue.app_version}` : ''}
                    </span>
                    {issue.screen && (
                      <span className="text-3xs font-mono text-brand-300/90 truncate max-w-[180px]">{issue.screen}</span>
                    )}
                  </div>
                  <p className="text-xs font-bold text-ink-100 truncate">
                    {issue.exception_type ? `${issue.exception_type}: ` : ''}{issue.message}
                  </p>
                  <p className="text-3xs text-ink-400">
                    {issue.last_seen_at ? timeAgo(issue.last_seen_at, locale) : ''}
                    {issue.device_model ? ` · ${issue.device_model}` : ''}
                    {issue.user_email ? ` · ${issue.user_email}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0" onClick={e => e.stopPropagation()}>
                  <div className="text-center px-3 py-1 rounded-xl bg-ink-950 border border-ink-800">
                    <p className="text-xs font-bold font-mono text-ink-100">{issue.occurrences}×</p>
                    <p className="text-3xs text-ink-500">{ar ? 'تكرار' : 'hits'}</p>
                  </div>
                  <select
                    value={issue.status}
                    onChange={e => handleStatusChange(issue, e.target.value as CrashIssue['status'])}
                    className="input py-1.5 px-2.5 rounded-xl text-2xs bg-ink-950 cursor-pointer"
                  >
                    <option value="open">{ar ? 'مفتوح' : 'Open'}</option>
                    <option value="investigating">{ar ? 'قيد الفحص' : 'Investigating'}</option>
                    <option value="resolved">{ar ? 'تم الحل' : 'Resolved'}</option>
                    <option value="ignored">{ar ? 'متجاهل' : 'Ignored'}</option>
                  </select>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Issue Detail Drawer */}
      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.exception_type || (ar ? 'تفاصيل العطل' : 'Crash Details')}
        subtitle={selected ? `${appLabel(selected.app_id, ar)} · ${selected.platform}${selected.app_version ? ` v${selected.app_version}` : ''}` : undefined}
      >
        {selected && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-danger-500/10 border border-danger-500/30 text-xs text-danger-200 font-semibold break-words">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-danger-400 shrink-0 mt-0.5" />
                <span>{selected.message}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-2xs">
              <div className="p-2.5 rounded-xl bg-ink-950/70 border border-ink-800">
                <p className="text-ink-400">{ar ? 'عدد التكرارات' : 'Occurrences'}</p>
                <p className="font-mono font-bold text-ink-100 mt-0.5">{selected.occurrences}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-ink-950/70 border border-ink-800">
                <p className="text-ink-400">{ar ? 'آخر ظهور' : 'Last Seen'}</p>
                <p className="font-semibold text-ink-100 mt-0.5">{selected.last_seen_at ? date(selected.last_seen_at) : '—'}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-ink-950/70 border border-ink-800">
                <p className="text-ink-400">{ar ? 'الجهاز / النظام' : 'Device / OS'}</p>
                <p className="font-semibold text-ink-100 mt-0.5">{[selected.device_model, selected.os_version].filter(Boolean).join(' · ') || '—'}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-ink-950/70 border border-ink-800">
                <p className="text-ink-400">{ar ? 'المستخدم / الشاشة' : 'User / Screen'}</p>
                <p className="font-semibold text-ink-100 mt-0.5 truncate">{selected.user_email || selected.screen || '—'}</p>
              </div>
            </div>

            {selected.stack_trace && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-ink-200">Stack Trace</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(selected.stack_trace || '');
                      setCopiedStack(true);
                      setTimeout(() => setCopiedStack(false), 1800);
                    }}
                    className="btn-ghost px-2.5 py-1 rounded-lg text-3xs flex items-center gap-1"
                  >
                    {copiedStack ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedStack ? (ar ? 'تم النسخ' : 'Copied') : (ar ? 'نسخ' : 'Copy')}</span>
                  </button>
                </div>
                <pre dir="ltr" className="p-3 rounded-xl bg-ink-950 border border-ink-800 text-[11px] font-mono text-ink-300 overflow-x-auto max-h-[320px] whitespace-pre-wrap break-all">
                  {selected.stack_trace}
                </pre>
              </div>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-ink-800">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleStatusChange(selected, selected.status === 'resolved' ? 'open' : 'resolved')}
                  className="btn-primary px-4 min-h-[36px] rounded-xl text-xs font-bold"
                >
                  {selected.status === 'resolved' ? (ar ? 'إعادة فتح' : 'Reopen') : (ar ? 'تحديد كمحلول ✓' : 'Mark Resolved ✓')}
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(selected)}
                className="btn-ghost px-3 min-h-[36px] rounded-xl text-xs text-danger-400 hover:bg-danger-500/10 flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{ar ? 'حذف' : 'Delete'}</span>
              </button>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
