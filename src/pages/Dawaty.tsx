import { useEffect, useState, useCallback, useRef } from 'react';
import {
  Heart, Eye, QrCode, Users, FileText, ChevronRight, ExternalLink,
  Sparkles, CheckCircle2, PauseCircle, Loader2, MapPin, Calendar, UserCheck,
  Edit3, Save, X, Trash2, FileSpreadsheet, Settings, BadgeCheck, BadgeAlert, Palette,
} from 'lucide-react';
import { exportToCsv } from '@/lib/exportCsv';
import { api, errorMessage } from '@/lib/api';
import type { Invitation, InvitationStatus } from '@/lib/types';
import { DataTable, type Column } from '@/components/DataTable';
import { FilterBar, type FilterItem } from '@/components/FilterBar';
import { Drawer } from '@/components/Drawer';
import { StatusBadge } from '@/components/Badge';
import { KPICard } from '@/components/KPICard';
import { LineChart, CHART_COLORS } from '@/components/Charts';
import { CardSkeleton } from '@/components/Skeleton';
import { ErrorState } from '@/components/EmptyState';
import { PageHeader } from '@/components/Layout';
import { useConfirm } from '@/components/ConfirmActionModal';
import { num, date, relativeDays } from '@/lib/format';
import { useLocale } from '@/context/LocaleContext';
import { useRole } from '@/context/RoleContext';
import { useToast } from '@/context/ToastContext';
import { AppUsersManager } from '@/components/AppUsersManager';
import { AppSettingsManager } from '@/components/AppSettingsManager';
import { DawatyTemplatesManager } from '@/components/DawatyTemplatesManager';

/** Public invitation link (C15): https://dawety.ouonex.com/i/<slug> */
const INVITATION_BASE = 'https://dawety.ouonex.com/i/';
function invitationUrl(slug: string): string {
  return `${INVITATION_BASE}${encodeURIComponent(slug)}`;
}

/** Extra fields DawatyBE may return beyond the typed Invitation shape. */
type InvitationExtra = Invitation & {
  groom_name?: string;
  bride_name?: string;
  venue?: string;
  guests?: Array<{ id?: string | number; name?: string; status?: string; companion_count?: number }>;
};

/**
 * INT-13: Core has no /admin/dawaty/occasions|templates endpoints, so the occasion
 * picker uses this local list and the template is edited as a free-text id.
 */
const OCCASIONS = ['wedding', 'engagement', 'marriage_contract', 'fatiha', 'baby_celebration', 'birthday', 'graduation', 'party', 'other'] as const;
const PAIR_OCCASIONS = new Set(['wedding', 'engagement', 'marriage_contract', 'fatiha']);

/** Known template ids (suggestions only — any id may be typed). */
const KNOWN_TEMPLATE_IDS = [
  'envelope_romantic', 'royal_gold', 'classic_pearl_002', 'emerald_royal_003', 'elegant_nights_005',
  'sapphire_vertical_006', 'ruby_jewelry_008', 'silk_envelope_013', 'amalfi_terrace', 'onyx_marble',
];

/** INT-02: read the contract fields with fallbacks to legacy `template` / `event_date`. */
function invTemplate(inv: Invitation): string {
  return inv.template_id || inv.template || '';
}
function invDate(inv: Invitation): string {
  const raw = inv.wedding_date || inv.event_date || inv.date || '';
  return raw ? raw.slice(0, 10) : '';
}
function invTitle(inv: Invitation): string {
  return inv.invitation_title || inv.couple_names || '';
}

export function Dawaty() {
  const { t } = useLocale();
  const { can } = useRole();
  const canViewAppSettings = can('app_settings') || can('settings');
  const toast = useToast();
  const { confirm, confirmDialog } = useConfirm();
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState('all');
  const [selected, setSelected] = useState<Invitation | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [kpis, setKpis] = useState({ total: 0, published: 0, visits: 0, rsvp: 0 });
  const [usersCount, setUsersCount] = useState(0);
  const [activeTab, setActiveTab] = useState<'invitations' | 'users' | 'templates' | 'settings'>('invitations');
  const [toggling, setToggling] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);

  // t/toast are recreated every render by their providers; read them through refs so
  // loadKpis keeps a stable identity (otherwise the effect below would loop).
  const tRef = useRef(t);
  tRef.current = t;
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const loadKpis = useCallback(async () => {
    const t = tRef.current;
    const toast = toastRef.current;
    try {
      const [all, published] = await Promise.all([
        api.dawaty.invitations({ per_page: 200 }),
        api.dawaty.invitations({ status: 'published', per_page: 1 }),
      ]);
      setKpis({
        // DASH-04: counts from meta.total, not the length of a capped page.
        total: all.meta?.total ?? all.data.length,
        published: published.meta?.total ?? 0,
        visits: all.data.reduce((s, i) => s + (i.visit_count || 0), 0),
        rsvp: all.data.reduce((s, i) => s + (i.rsvp_attending || 0), 0),
      });
    } catch (err) {
      toast.error(t('daw.kpi_failed'), errorMessage(err, t('common.load_failed')));
    }
    try {
      const r = await api.users.search('', 1, 'dawaty', undefined, 1);
      setUsersCount(r.meta.total);
    } catch (err) {
      toast.error(t('daw.users_count_failed'), errorMessage(err, t('common.load_failed')));
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await api.dawaty.invitations({ status: statusFilter === 'all' ? undefined : statusFilter, page, per_page: 10 });
      setInvitations(res.data);
      setTotal(res.meta.total);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadKpis(); }, [loadKpis]);

  const handleSelectRow = (id: string) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const handleSelectAll = () => {
    if (selectedIds.length === invitations.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(invitations.map(i => i.id));
    }
  };

  const handleBulkDelete = async () => {
    const ok = await confirm({
      title: t('daw.delete_bulk_title'),
      message: t('daw.delete_bulk_confirm', { count: selectedIds.length }),
      confirmLabel: t('common.delete'),
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await api.dawaty.bulkDelete(selectedIds);
      const count = selectedIds.length;
      setInvitations(prev => prev.filter(i => !selectedIds.includes(i.id)));
      setSelectedIds([]);
      setTotal(prev => Math.max(0, prev - count));
      toast.success(t('daw.deleted_bulk', { count }));
      loadKpis();
    } catch (err) {
      toast.error(t('daw.delete_bulk_failed'), errorMessage(err, t('common.action_failed')));
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteSingle = async (inv: Invitation) => {
    const ok = await confirm({
      title: t('daw.delete_title'),
      message: t('daw.delete_confirm', { name: invTitle(inv) || inv.slug }),
      confirmLabel: t('common.delete'),
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await api.dawaty.delete(inv.id);
      setInvitations(prev => prev.filter(i => i.id !== inv.id));
      setDrawerOpen(false);
      setSelected(null);
      setTotal(prev => Math.max(0, prev - 1));
      toast.success(t('daw.deleted'));
      loadKpis();
    } catch (err) {
      toast.error(t('daw.delete_failed'), errorMessage(err, t('common.action_failed')));
    } finally {
      setDeleting(false);
    }
  };

  // INT-13: export only columns the backend actually returns.
  const handleExportInvitations = () => {
    const headers = [
      'ID', 'Slug', 'Title', 'Occasion', 'Template', 'Date', 'Time', 'Venue',
      'Status', 'Paid', 'Owner', 'Guests', 'Attending', 'Declined', 'Pending', 'Visits', 'Created', 'Public Link',
    ];
    const data = invitations.map(inv => [
      inv.id,
      inv.slug,
      invTitle(inv),
      inv.occasion_type || '',
      invTemplate(inv),
      invDate(inv),
      inv.time || '',
      inv.venue_name || '',
      inv.status,
      inv.is_paid === undefined ? '' : (inv.is_paid ? 'yes' : 'no'),
      inv.owner || '',
      inv.guest_count || 0,
      inv.rsvp_attending || 0,
      inv.rsvp_declined || 0,
      inv.rsvp_pending || 0,
      inv.visit_count || 0,
      inv.created_at ? date(inv.created_at) : '',
      inv.slug ? invitationUrl(inv.slug) : '',
    ]);
    exportToCsv('ouonex_dawaty_invitations_database', headers, data);
  };

  const handleRowClick = async (inv: Invitation) => {
    setSelected(inv);
    setDrawerOpen(true);
    try {
      const detail = await api.dawaty.invitation(inv.id);
      if (detail) setSelected(detail);
    } catch (err) {
      toast.error(t('daw.detail_failed'), errorMessage(err, t('common.load_failed')));
    }
  };

  const handleTogglePublish = async (inv: Invitation) => {
    setToggling(true);
    try {
      const res = await api.dawaty.togglePublish(inv.id);
      // C11: admin "unpublish" -> status=inactive, "publish" -> published. Trust the response.
      const updated: Partial<Invitation> = (res && typeof res === 'object' && 'data' in res && res.data) ? res.data : {};
      setSelected(prev => (prev && prev.id === inv.id ? { ...prev, ...updated } : prev));
      setInvitations(prev => prev.map(item => item.id === inv.id ? { ...item, ...updated } : item));
      const nowPublished = updated.status === 'published';
      toast.success(nowPublished ? t('daw.published_ok') : t('daw.unpublished_ok'));
      loadKpis();
    } catch (err) {
      toast.error(t('daw.toggle_failed'), errorMessage(err, t('common.action_failed')));
    } finally {
      setToggling(false);
    }
  };

  if (error) return <ErrorState message={t('daw.load_failed')} onRetry={load} />;

  const filters: FilterItem[] = [
    {
      type: 'select', label: t('dawaty.th_status'), value: statusFilter,
      options: [
        { label: t('dawaty.filter_all'), value: 'all' },
        { label: t('dawaty.filter_draft'), value: 'draft' },
        { label: t('dawaty.filter_published'), value: 'published' },
        { label: t('status.inactive'), value: 'inactive' },
        { label: t('status.archived'), value: 'archived' },
        { label: t('dawaty.filter_expired'), value: 'expired' },
      ],
      onChange: v => { setStatusFilter(v); setPage(1); },
    },
  ];

  const columns: Column<Invitation>[] = [
    { key: 'couple', header: t('dawaty.th_couple'), sortValue: r => invTitle(r), render: r => <span className="font-medium text-ink-100">{invTitle(r) || '—'}</span> },
    { key: 'slug', header: t('dawaty.th_live_url'), render: r => (
      r.status === 'published' ? (
        <a
          href={invitationUrl(r.slug)}
          target="_blank"
          rel="noopener noreferrer"
          dir="ltr"
          className="font-mono text-xs text-brand-400 hover:text-brand-300 hover:underline flex items-center gap-1 transition-colors"
          onClick={e => e.stopPropagation()}
        >
          dawety.ouonex.com/i/{r.slug} <ExternalLink className="w-3 h-3" />
        </a>
      ) : (
        <span dir="ltr" className="font-mono text-xs text-ink-600">dawety.ouonex.com/i/{r.slug}</span>
      )
    ) },
    { key: 'status', header: t('dawaty.th_status'), sortValue: r => r.status, align: 'center', render: r => <StatusBadge status={r.status} /> },
    { key: 'paid', header: t('daw.th_paid'), align: 'center', render: r => <PaidBadge paid={r.is_paid} /> },
    { key: 'template', header: t('dawaty.th_template'), render: r => <span className="text-xs text-ink-300 font-mono" dir="ltr">{invTemplate(r) || '—'}</span> },
    { key: 'owner', header: t('dawaty.th_owner'), sortValue: r => r.owner, render: r => <span className="text-xs text-ink-300">{r.owner}</span> },
    { key: 'visits', header: t('dawaty.th_visits'), sortValue: r => r.visit_count, align: 'center', render: r => <span className="tabular-nums text-ink-200">{num(r.visit_count || 0)}</span> },
    { key: 'rsvp', header: t('dawaty.th_rsvp'), align: 'center', render: r => <span className="text-xs tabular-nums"><span className="text-success-400">{r.rsvp_attending || 0}</span> / <span className="text-danger-400">{r.rsvp_declined || 0}</span> / <span className="text-ink-400">{r.rsvp_pending || 0}</span></span> },
    { key: 'created', header: t('dawaty.th_created'), sortValue: r => r.created_at, align: 'center', render: r => <span className="text-xs text-ink-400">{r.created_at ? date(r.created_at) : '—'}</span> },
  ];

  const tabClass = (active: boolean) => `flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl text-xs font-bold transition-all duration-200 active:scale-95 ${
    active
      ? 'bg-gradient-to-b from-brand-500 to-brand-600 text-white shadow-soft border-t border-white/20'
      : 'text-ink-400 hover:text-white hover:bg-ink-850/60'
  }`;

  return (
    <div>
      {confirmDialog}
      <PageHeader title={t('dawaty.title')} description={t('dawaty.description')} icon={<Heart className="w-5 h-5" />} />

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        {loading && !kpis.total ? Array.from({ length: 5 }).map((_, i) => <CardSkeleton key={i} />) : (
          <>
            <KPICard label={t('daw.kpi_users')} value={usersCount} format="num" icon={<Users className="w-4 h-4" />} accent="default" />
            <KPICard label={t('dawaty.kpi_total')} value={kpis.total} format="num" icon={<FileText className="w-4 h-4" />} />
            <KPICard label={t('dawaty.kpi_published')} value={kpis.published} format="num" icon={<Heart className="w-4 h-4" />} accent="success" />
            <KPICard label={t('dawaty.kpi_visits')} value={kpis.visits} format="compactNum" icon={<Eye className="w-4 h-4" />} />
            <KPICard label={t('dawaty.kpi_rsvp')} value={kpis.rsvp} format="num" icon={<UserCheck className="w-4 h-4" />} accent="success" />
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-6 p-1 rounded-2xl bg-gradient-to-b from-ink-900/90 to-ink-950/95 border border-ink-800 shadow-card" role="tablist">
        <button role="tab" aria-selected={activeTab === 'invitations'} onClick={() => setActiveTab('invitations')} className={tabClass(activeTab === 'invitations')}>
          <FileText className="w-4 h-4" />
          <span>{t('daw.tab_invitations')}</span>
          <span className="text-3xs px-2.5 py-0.5 rounded-full bg-ink-950/80 font-mono font-bold">
            {kpis.total || invitations.length}
          </span>
        </button>

        <button role="tab" aria-selected={activeTab === 'users'} onClick={() => setActiveTab('users')} className={tabClass(activeTab === 'users')}>
          <Users className="w-4 h-4" />
          <span>{t('daw.tab_users')}</span>
          {usersCount > 0 && (
            <span className="text-3xs px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 font-mono font-bold border border-rose-500/30">
              {usersCount}
            </span>
          )}
        </button>

        <button role="tab" aria-selected={activeTab === 'templates'} onClick={() => setActiveTab('templates')} className={tabClass(activeTab === 'templates')}>
          <Palette className="w-4 h-4" />
          <span>{t('daw.tab_templates')}</span>
        </button>

        {canViewAppSettings && (
          <button role="tab" aria-selected={activeTab === 'settings'} onClick={() => setActiveTab('settings')} className={tabClass(activeTab === 'settings')}>
            <Settings className="w-4 h-4" />
            <span>{t('daw.tab_settings')}</span>
          </button>
        )}
      </div>

      {activeTab === 'users' ? (
        <AppUsersManager product="dawaty" productNameAr="دعوتي" productNameEn="Dawaty" icon={<Heart className="w-4 h-4 text-rose-400" />} />
      ) : activeTab === 'templates' ? (
        <DawatyTemplatesManager />
      ) : activeTab === 'settings' && canViewAppSettings ? (
        <AppSettingsManager
          appId="dawaty"
          appNameAr="منصة دعوتي الإلكترونية"
          appNameEn="Dawaty Platform"
          icon={<Heart className="w-5 h-5 text-rose-400" />}
          descriptionAr="إعدادات التسعير والدفع، التحديث الإجباري، إيقاف التحديث، وروابط المتاجر الخاصة بتطبيق دعوتي."
        />
      ) : (
        <>
          <div className="card p-6 rounded-2xl mb-6">
            <h3 className="text-sm font-bold text-ink-100 mb-4 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-brand-400" />
              {t('dawaty.funnel_title')}
            </h3>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: t('dawaty.funnel_created'), value: kpis.total || 0, icon: <FileText className="w-4 h-4" />, color: 'bg-ink-800 text-ink-200' },
                { label: t('dawaty.funnel_published'), value: kpis.published || 0, icon: <Heart className="w-4 h-4" />, color: 'bg-rose-500/20 text-rose-300' },
                { label: t('dawaty.funnel_viewed'), value: kpis.visits || 0, icon: <Eye className="w-4 h-4" />, color: 'bg-brand-500/20 text-brand-300' },
                { label: t('dawaty.funnel_rsvp'), value: kpis.rsvp || 0, icon: <Users className="w-4 h-4" />, color: 'bg-emerald-500/20 text-emerald-300' },
              ].map((s, i) => (
                <div key={i} className="relative group">
                  <div className="rounded-xl border border-ink-800/80 p-4 bg-ink-950/60 hover:bg-ink-900/80 hover:border-ink-700/80 hover:-translate-y-0.5 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] shadow-soft">
                    <div className="flex items-center gap-2.5 mb-2.5">
                      <div className={`w-8 h-8 rounded-lg ${s.color} border border-white/5 flex items-center justify-center shrink-0`}>
                        {s.icon}
                      </div>
                      <span className="text-xs font-semibold text-ink-400 truncate">{s.label}</span>
                    </div>
                    <p className="text-2xl font-extrabold text-ink-50 tabular-nums tracking-tight">{num(s.value)}</p>
                  </div>
                  {i < 3 && <ChevronRight aria-hidden="true" className="hidden lg:block absolute top-1/2 -end-3 -translate-y-1/2 w-4 h-4 text-ink-600 group-hover:text-ink-400 transition-colors pointer-events-none rtl:rotate-180" />}
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-4">
            <FilterBar filters={filters} />

            <button
              onClick={handleExportInvitations}
              className="btn-secondary min-h-[44px] px-5 py-2.5 rounded-xl text-xs font-bold text-emerald-400 border border-emerald-500/30 hover:border-emerald-500/50 shadow-soft active:scale-95 transition-all self-end sm:self-auto flex items-center gap-2"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              <span>{t('dawaty.export_excel')}</span>
            </button>
          </div>

          {selectedIds.length > 0 && (
            <div className="flex items-center justify-between p-3.5 mb-4 rounded-xl bg-ink-900 border border-brand-500/40 shadow-soft animate-fade-in">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-brand-400 animate-pulse" />
                <span className="text-xs font-semibold text-ink-100">
                  {t('dawaty.selected_count', { count: selectedIds.length })}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSelectedIds([])}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-ink-400 hover:text-white transition"
                >
                  {t('dawaty.clear_selection')}
                </button>
                <button
                  onClick={handleBulkDelete}
                  disabled={deleting}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white transition shadow-sm disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {deleting ? t('common.deleting') : t('dawaty.delete_selected', { count: selectedIds.length })}
                </button>
              </div>
            </div>
          )}

          <DataTable
            columns={columns}
            rows={invitations}
            loading={loading}
            onRowClick={handleRowClick}
            page={page}
            perPage={10}
            total={total}
            onPageChange={setPage}
            selectedIds={selectedIds}
            onSelectRow={handleSelectRow}
            onSelectAll={handleSelectAll}
            emptyTitle={t('dawaty.empty_title')}
            emptyMessage={t('dawaty.empty_desc')}
          />

          <Drawer
            open={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            title={selected ? (invTitle(selected) || selected.slug) : t('daw.invitation')}
            subtitle={selected ? `/i/${selected.slug}` : ''}
            width="lg"
          >
            {selected && (
              <InvitationDetail
                inv={selected}
                toggling={toggling}
                onTogglePublish={() => handleTogglePublish(selected)}
                onDelete={() => handleDeleteSingle(selected)}
                onUpdated={(updated) => {
                  setSelected(prev => (prev ? { ...prev, ...updated } : prev));
                  setInvitations(prev => prev.map(item => item.id === selected.id ? { ...item, ...updated } : item));
                }}
              />
            )}
          </Drawer>
        </>
      )}
    </div>
  );
}

function PaidBadge({ paid }: { paid?: boolean }) {
  const { t } = useLocale();
  if (paid === undefined || paid === null) return <span className="text-2xs text-ink-500">—</span>;
  return paid ? (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-2xs font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
      <BadgeCheck className="w-3 h-3" /> {t('daw.paid')}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-2xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
      <BadgeAlert className="w-3 h-3" /> {t('daw.unpaid')}
    </span>
  );
}

interface EditForm {
  groom_name: string;
  bride_name: string;
  invitation_title: string;
  wedding_date: string;
  time: string;
  venue_name: string;
  venue_address: string;
  occasion_type: string;
  reminder_days: number;
  template_id: string;
  slug: string;
  status: InvitationStatus;
}

/** Snapshot of the invitation as the edit form sees it (INT-02). */
function snapshotOf(inv: InvitationExtra): EditForm {
  return {
    groom_name: inv.groom_name ?? '',
    bride_name: inv.bride_name ?? '',
    invitation_title: inv.invitation_title ?? '',
    wedding_date: invDate(inv),
    time: inv.time ?? '',
    venue_name: inv.venue_name ?? inv.venue ?? '',
    venue_address: inv.venue_address ?? '',
    occasion_type: inv.occasion_type ?? '',
    reminder_days: Number(inv.reminder_days ?? 1) || 1,
    template_id: invTemplate(inv),
    slug: inv.slug ?? '',
    status: inv.status,
  };
}

/** Fields DawatyBE ignores when empty — never send blanks for these. */
const NO_EMPTY_FIELDS = new Set<keyof EditForm>(['template_id', 'wedding_date', 'time', 'slug', 'occasion_type']);

function InvitationDetail({
  inv,
  toggling,
  onTogglePublish,
  onUpdated,
  onDelete,
}: {
  inv: Invitation;
  toggling: boolean;
  onTogglePublish: () => void;
  onUpdated: (updated: Partial<Invitation>) => void;
  onDelete: () => void;
}) {
  const { t } = useLocale();
  const toast = useToast();
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [formError, setFormError] = useState('');
  const extra = inv as InvitationExtra;

  const [initial, setInitial] = useState<EditForm>(() => snapshotOf(extra));
  const [formData, setFormData] = useState<EditForm>(() => snapshotOf(extra));

  useEffect(() => {
    const snap = snapshotOf(inv as InvitationExtra);
    setInitial(snap);
    setFormData(snap);
    setIsEditing(false);
    setSuccessMsg('');
    setFormError('');
  }, [inv]);

  const isPair = PAIR_OCCASIONS.has(formData.occasion_type || 'wedding');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    // INT-02: send ONLY the fields the admin actually changed.
    const payload: Record<string, unknown> = {};
    (Object.keys(formData) as (keyof EditForm)[]).forEach(k => {
      const next = formData[k];
      if (next === initial[k]) return;
      if (typeof next === 'string') {
        const trimmed = next.trim();
        if (trimmed === '' && NO_EMPTY_FIELDS.has(k)) return;
        payload[k] = trimmed;
      } else {
        payload[k] = next;
      }
    });
    if (Object.keys(payload).length === 0) {
      setIsEditing(false);
      return;
    }
    setSaving(true);
    setSuccessMsg('');
    try {
      const res = await api.dawaty.update(inv.id, payload);
      const updated: Partial<Invitation> = (res && typeof res === 'object' && 'data' in res && res.data) ? res.data : {};
      // Merge the server response; fall back to the sent values for fields the response omits.
      onUpdated({ ...(payload as Partial<Invitation>), ...updated });
      setSuccessMsg(t('daw.updated'));
      toast.success(t('daw.updated'));
      setIsEditing(false);
    } catch (err) {
      const msg = errorMessage(err, t('daw.update_failed'));
      setFormError(msg);
      toast.error(t('daw.update_failed'), msg);
    } finally {
      setSaving(false);
    }
  };

  const isPublished = inv.status === 'published';
  const total_rsvp = (inv.rsvp_attending || 0) + (inv.rsvp_declined || 0) + (inv.rsvp_pending || 0);
  const liveUrl = invitationUrl(inv.slug);
  const eventDate = invDate(inv);
  const labelCls = 'block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1.5';
  const inputCls = 'input w-full min-h-[42px] rounded-xl px-3.5 text-xs font-semibold';

  return (
    <div className="space-y-6">
      <div className="p-4 sm:p-5 rounded-2xl border border-ink-800/80 bg-ink-950/60 backdrop-blur-sm shadow-soft">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <StatusBadge status={inv.status} />
            <PaidBadge paid={inv.is_paid} />
            <span className="text-xs text-ink-400 font-mono font-bold" dir="ltr">/i/{inv.slug}</span>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              onClick={() => setIsEditing(!isEditing)}
              className="flex items-center justify-center gap-1.5 px-4 min-h-[40px] rounded-xl text-xs font-semibold bg-ink-850 hover:bg-ink-800 text-ink-200 hover:text-white border border-ink-700/80 transition-all active:scale-95 shadow-sm cursor-pointer"
            >
              {isEditing ? <X className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
              <span>{isEditing ? t('common.cancel') : t('daw.edit_details')}</span>
            </button>

            <button
              onClick={onTogglePublish}
              disabled={toggling}
              className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-4 min-h-[40px] rounded-xl text-xs font-bold transition-all shadow-md active:scale-95 cursor-pointer ${
                isPublished
                  ? 'bg-ink-800 hover:bg-ink-750 text-amber-300 border border-amber-500/30 hover:border-amber-500/50'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-950/40'
              }`}
            >
              {toggling ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{t('daw.updating')}</span>
                </>
              ) : isPublished ? (
                <>
                  <PauseCircle className="w-3.5 h-3.5 text-amber-400" />
                  <span>{t('daw.unpublish')}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-emerald-200" />
                  <span>{t('daw.publish')}</span>
                </>
              )}
            </button>

            {isPublished && (
              <a
                href={liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 px-3.5 min-h-[40px] rounded-xl text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 transition-all active:scale-95 shadow-sm"
              >
                <span>{t('daw.live')}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}

            <button
              onClick={onDelete}
              className="flex items-center justify-center min-w-[40px] min-h-[40px] px-2.5 rounded-xl text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 transition-all active:scale-90 cursor-pointer"
              title={t('daw.delete_title')}
              aria-label={t('daw.delete_title')}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
        {!isPublished && inv.status === 'inactive' && (
          <p className="text-2xs text-amber-300/90 mt-3">{t('daw.inactive_hint')}</p>
        )}
      </div>

      {successMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4" />
          <span className="font-semibold">{successMsg}</span>
        </div>
      )}

      {isEditing && (
        <form onSubmit={handleSave} className="p-5 rounded-2xl bg-ink-950/90 border border-ink-800/80 space-y-4 shadow-soft animate-fade-in">
          <h4 className="text-xs font-bold uppercase tracking-wider text-rose-400 flex items-center gap-2">
            <Edit3 className="w-4 h-4" />
            <span>{t('daw.edit_title')}</span>
          </h4>
          <p className="text-2xs text-ink-500">{t('daw.edit_hint')}</p>

          {formError && (
            <div role="alert" className="p-3 rounded-xl bg-danger-500/10 border border-danger-500/30 text-danger-300 text-xs">{formError}</div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className={labelCls}>{t('daw.occasion_type')}</label>
              <select
                value={formData.occasion_type}
                onChange={e => setFormData({ ...formData, occasion_type: e.target.value })}
                className="input w-full min-h-[42px] rounded-xl px-3 text-xs bg-ink-950 font-medium cursor-pointer"
              >
                {!formData.occasion_type && <option value="">{t('common.not_set')}</option>}
                {formData.occasion_type && !(OCCASIONS as readonly string[]).includes(formData.occasion_type) && (
                  <option value={formData.occasion_type}>{formData.occasion_type}</option>
                )}
                {OCCASIONS.map(o => (
                  <option key={o} value={o}>{t(`daw.occ_${o}`)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="daw-template-id">{t('daw.template_id')}</label>
              <input
                id="daw-template-id"
                type="text"
                dir="ltr"
                list="daw-template-ids"
                value={formData.template_id}
                onChange={e => setFormData({ ...formData, template_id: e.target.value })}
                placeholder="envelope_romantic"
                className={`${inputCls} font-mono`}
              />
              <datalist id="daw-template-ids">
                {KNOWN_TEMPLATE_IDS.map(id => <option key={id} value={id} />)}
              </datalist>
            </div>
            <div>
              <label className={labelCls}>{t('daw.reminder_days')}</label>
              <select
                value={formData.reminder_days}
                onChange={e => setFormData({ ...formData, reminder_days: Number(e.target.value) })}
                className="input w-full min-h-[42px] rounded-xl px-3 text-xs bg-ink-950 font-medium cursor-pointer"
              >
                {[1, 2, 3, 4, 5, 6, 7].map(d => (
                  <option key={d} value={d}>{t('daw.days_before', { count: d })}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className={labelCls}>{isPair ? t('daw.groom_name') : t('daw.name_primary')}</label>
              <input
                type="text"
                value={formData.groom_name}
                onChange={e => setFormData({ ...formData, groom_name: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{isPair ? t('daw.bride_name') : t('daw.name_secondary')}</label>
              <input
                type="text"
                value={formData.bride_name}
                onChange={e => setFormData({ ...formData, bride_name: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className={labelCls}>{t('daw.invitation_title')}</label>
            <input
              type="text"
              value={formData.invitation_title}
              onChange={e => setFormData({ ...formData, invitation_title: e.target.value })}
              placeholder={t('daw.invitation_title_hint')}
              className={inputCls}
            />
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className={labelCls}>{t('daw.event_date')}</label>
              <input
                type="date"
                value={formData.wedding_date}
                onChange={e => setFormData({ ...formData, wedding_date: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t('daw.time')}</label>
              <input
                type="text"
                value={formData.time}
                onChange={e => setFormData({ ...formData, time: e.target.value })}
                placeholder="20:00"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className={labelCls}>{t('daw.venue_name')}</label>
              <input
                type="text"
                value={formData.venue_name}
                onChange={e => setFormData({ ...formData, venue_name: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t('daw.venue_address')}</label>
              <input
                type="text"
                value={formData.venue_address}
                onChange={e => setFormData({ ...formData, venue_address: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className={labelCls}>{t('common.status')}</label>
              <select
                value={formData.status}
                onChange={e => setFormData({ ...formData, status: e.target.value as InvitationStatus })}
                className="input w-full min-h-[42px] rounded-xl px-3 text-xs bg-ink-950 font-medium cursor-pointer"
              >
                <option value="published">{t('status.published')}</option>
                <option value="draft">{t('status.draft')}</option>
                <option value="inactive">{t('status.inactive')}</option>
                <option value="archived">{t('status.archived')}</option>
                <option value="expired">{t('status.expired')}</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>{t('daw.slug')}</label>
              <input
                type="text"
                required
                dir="ltr"
                pattern="[a-z0-9]+([\-_][a-z0-9]+)*"
                value={formData.slug}
                onChange={e => setFormData({ ...formData, slug: e.target.value.toLowerCase() })}
                className="input w-full min-h-[42px] rounded-xl px-3.5 text-xs font-mono font-bold"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => { setFormData(initial); setIsEditing(false); setFormError(''); }}
              className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-ink-300 hover:text-white hover:bg-ink-800 transition-all active:scale-95 cursor-pointer"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] px-5 rounded-xl text-xs font-bold bg-rose-600 text-white hover:bg-rose-500 shadow-md transition-all active:scale-95 disabled:opacity-50 flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? t('common.saving') : t('common.save')}</span>
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Stat label={t('dawaty.th_visits')} value={num(inv.visit_count || 0)} icon={<Eye className="w-4 h-4" />} />
        <Stat label={t('daw.qr_scans')} value={num(inv.qr_scan_count || 0)} icon={<QrCode className="w-4 h-4" />} />
        <Stat label={t('daw.guests')} value={num(inv.guest_count || 0)} icon={<Users className="w-4 h-4" />} />
        <Stat label={t('dawaty.th_owner')} value={inv.owner || '—'} icon={<Heart className="w-4 h-4" />} />
      </div>

      <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4 space-y-3">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-400">
          {t('daw.event_details')}
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {inv.occasion_type && (
            <div>
              <span className="text-ink-500 block mb-0.5">{t('daw.occasion_type')}</span>
              <span className="text-ink-100 font-medium">{(OCCASIONS as readonly string[]).includes(inv.occasion_type) ? t(`daw.occ_${inv.occasion_type}`) : inv.occasion_type}</span>
            </div>
          )}
          {(extra.groom_name || extra.bride_name) && (
            <div>
              <span className="text-ink-500 block mb-0.5">{t('daw.names')}</span>
              <span className="text-ink-100 font-medium">{[extra.groom_name, extra.bride_name].filter(Boolean).join(' & ')}</span>
            </div>
          )}
          <div>
            <span className="text-ink-500 block mb-0.5">{t('dawaty.th_template')}</span>
            <span className="text-ink-200 font-mono" dir="ltr">{invTemplate(inv) || '—'}</span>
          </div>
          {eventDate && (
            <div>
              <span className="text-ink-500 block mb-0.5">{t('daw.event_date')}</span>
              <span className="text-ink-200 flex items-center gap-1">
                <Calendar className="w-3 h-3 text-ink-400" />
                {date(eventDate)}{inv.time ? ` · ${inv.time}` : ''} ({relativeDays(eventDate)})
              </span>
            </div>
          )}
          {(inv.venue_name || extra.venue) && (
            <div>
              <span className="text-ink-500 block mb-0.5">{t('daw.venue_name')}</span>
              <span className="text-ink-200 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-ink-400" />
                {inv.venue_name || extra.venue}{inv.venue_address ? ` — ${inv.venue_address}` : ''}
              </span>
            </div>
          )}
        </div>
      </div>

      <div>
        <h4 className="text-sm font-semibold text-ink-100 mb-3">
          {t('daw.rsvp_breakdown')}
        </h4>
        <div className="space-y-2">
          <RSVPRRow label={t('daw.attending')} value={inv.rsvp_attending || 0} total={total_rsvp} color="bg-success-500" />
          <RSVPRRow label={t('daw.declined')} value={inv.rsvp_declined || 0} total={total_rsvp} color="bg-danger-500" />
          <RSVPRRow label={t('status.pending')} value={inv.rsvp_pending || 0} total={total_rsvp} color="bg-ink-500" />
        </div>
      </div>

      {inv.visits_over_time && inv.visits_over_time.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-ink-100 mb-3">
            {t('daw.visits_30d')}
          </h4>
          <LineChart
            data={inv.visits_over_time.map(v => ({ date: v.date, value: v.count }))}
            height={160}
            color={CHART_COLORS.brand}
            format={n => num(n)}
          />
        </div>
      )}

      {Array.isArray(extra.guests) && extra.guests.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-ink-100 mb-3">
            {t('daw.guest_list', { count: extra.guests.length })}
          </h4>
          <div className="max-h-48 overflow-y-auto space-y-1.5 pe-1 custom-scrollbar">
            {extra.guests.map((g, idx) => {
              // C15: `confirmed` (and legacy `attending`) count as attending.
              const attending = g.status === 'confirmed' || g.status === 'attending';
              return (
                <div key={g.id ?? idx} className="flex items-center justify-between p-2 rounded-lg bg-ink-900 border border-ink-800 text-xs">
                  <span className="font-medium text-ink-200">{g.name}</span>
                  <div className="flex items-center gap-2">
                    {(g.companion_count ?? 0) > 0 && <span className="text-ink-400">+{g.companion_count}</span>}
                    <span className={`px-2 py-0.5 rounded text-2xs font-semibold ${
                      attending ? 'bg-success-500/20 text-success-400' :
                      g.status === 'declined' ? 'bg-danger-500/20 text-danger-400' :
                      'bg-ink-700 text-ink-300'
                    }`}>
                      {attending ? t('daw.attending') : g.status === 'declined' ? t('daw.declined') : t('status.pending')}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-ink-800 bg-ink-950/50 p-3">
      <div className="flex items-center gap-1.5 text-ink-400 mb-1">{icon}<span className="text-2xs uppercase tracking-wide">{label}</span></div>
      <p className="text-lg font-semibold text-ink-100 tabular-nums">{value}</p>
    </div>
  );
}

function RSVPRRow({ label, value, total, color }: { label: string; value: number; total: number; color: string }) {
  const pct = total > 0 ? (value / total) * 100 : 0;
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="text-ink-300">{label}</span>
        <span className="text-ink-100 font-medium tabular-nums">{num(value)} ({pct.toFixed(0)}%)</span>
      </div>
      <div className="h-2 bg-ink-800 rounded-full overflow-hidden">
        <div className={`h-full ${color} rounded-full transition-all duration-500`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
