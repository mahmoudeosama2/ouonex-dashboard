import { useState, useEffect, useCallback } from 'react';
import {
  Store, ShoppingBag, Wallet, ExternalLink, PauseCircle, PlayCircle, Zap, Loader2, AlertCircle,
  CheckCircle2, XCircle, Clock, TrendingUp, Sparkles, CreditCard,
} from 'lucide-react';
import { api, errorMessage, ApiError } from '@/lib/api';
import type { LocalStoreStats, LocalStoreRow, LocalStorePayment, LocalStoreSubscription } from '@/lib/types';
import { DataTable, type Column } from '@/components/DataTable';
import { FilterBar, type FilterItem } from '@/components/FilterBar';
import { Drawer } from '@/components/Drawer';
import { Modal } from '@/components/Modal';
import { StatusBadge } from '@/components/Badge';
import { KPICard } from '@/components/KPICard';
import { CardSkeleton } from '@/components/Skeleton';
import { ErrorState } from '@/components/EmptyState';
import { PageHeader } from '@/components/Layout';
import { useConfirm } from '@/components/ConfirmActionModal';
import { num, money, date, localDateISO, addDaysLocalISO } from '@/lib/format';
import { useLocale } from '@/context/LocaleContext';
import { useRole } from '@/context/RoleContext';
import { useToast } from '@/context/ToastContext';

const STOREFRONT_BASE = 'https://shop.ouonex.com';
const PER_PAGE = 10;

function storefrontUrl(s: LocalStoreRow): string {
  return s.storefront_url || `${STOREFRONT_BASE}/${encodeURIComponent(s.slug)}`;
}

/** 503 LOCAL_STORE_SERVICE_UNAVAILABLE from Core means the isolated store backend is down. */
function isServiceDown(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 503 || err.code === 'LOCAL_STORE_SERVICE_UNAVAILABLE');
}

const SUB_BADGE: Record<string, string> = {
  trialing: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  active: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  grace_period: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  expired: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

function SubscriptionCell({ sub }: { sub: LocalStoreSubscription | null }) {
  const { t } = useLocale();
  if (!sub) return <span className="text-2xs text-ink-500">{t('lstore.sub_none')}</span>;
  const until = (sub.status === 'grace_period' ? sub.grace_ends_at : sub.expires_at)?.slice(0, 10);
  const daysLeft = sub.days_left != null ? Number(sub.days_left) : null;
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className={`px-2 py-0.5 rounded-md text-2xs font-bold border ${SUB_BADGE[sub.status] ?? 'bg-ink-500/15 text-ink-300 border-ink-600/40'}`}>
        {t(`lstore.sub_${sub.status}`)}{sub.plan ? ` · ${sub.plan}` : ''}
      </span>
      {(until || (daysLeft !== null && daysLeft > 0)) && (
        <span className="text-[10px] text-ink-400 tabular-nums">
          {until}{daysLeft !== null && daysLeft > 0 ? ` · ${t('lstore.days_left', { days: daysLeft })}` : ''}
        </span>
      )}
    </div>
  );
}

type SubTab = 'stores' | 'payments';

export function LocalStore() {
  const { t } = useLocale();
  const [tab, setTab] = useState<SubTab>('stores');
  const [stats, setStats] = useState<LocalStoreStats | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    setStatsError(null);
    try {
      setStats(await api.localStore.stats());
    } catch (err) {
      setStatsError(isServiceDown(err) ? t('lstore.service_unavailable') : errorMessage(err, t('lstore.stats_failed')));
    }
  }, [t]);

  useEffect(() => { loadStats(); }, [loadStats]);

  const activeStores = Number(stats?.stores_by_status?.active ?? 0);

  return (
    <div>
      <PageHeader title={t('lstore.title')} description={t('lstore.description')} icon={<Store className="w-5 h-5" />} />

      {statsError ? (
        <div className="mb-6">
          <ErrorState message={statsError} onRetry={loadStats} />
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {!stats ? Array.from({ length: 8 }).map((_, i) => <CardSkeleton key={i} />) : (
            <>
              <KPICard label={t('lstore.kpi_stores')} value={Number(stats.stores_total ?? 0)} format="num" icon={<Store className="w-4 h-4" />} />
              <KPICard label={t('lstore.kpi_active')} value={activeStores} format="num" icon={<CheckCircle2 className="w-4 h-4" />} accent="success" />
              <KPICard label={t('lstore.kpi_new_month')} value={Number(stats.new_stores_month ?? 0)} format="num" icon={<Sparkles className="w-4 h-4" />} />
              <KPICard
                label={t('lstore.kpi_pending')}
                value={Number(stats.pending_payments ?? 0)}
                format="num"
                icon={<Clock className="w-4 h-4" />}
                accent={Number(stats.pending_payments ?? 0) > 0 ? 'warning' : 'default'}
                onClick={() => setTab('payments')}
              />
              <KPICard label={t('lstore.kpi_revenue_month')} value={Number(stats.subscription_revenue_month ?? 0)} format="egp" icon={<Wallet className="w-4 h-4" />} accent="success" />
              <KPICard label={t('lstore.kpi_revenue_total')} value={Number(stats.subscription_revenue_total ?? 0)} format="compactEGP" icon={<TrendingUp className="w-4 h-4" />} />
              <KPICard label={t('lstore.kpi_orders')} value={Number(stats.merchant_orders_total ?? 0)} format="num" icon={<ShoppingBag className="w-4 h-4" />} />
              <KPICard label={t('lstore.kpi_gmv')} value={Number(stats.merchant_gmv ?? 0)} format="compactEGP" icon={<CreditCard className="w-4 h-4" />} />
            </>
          )}
        </div>
      )}

      <div className="flex items-center gap-1.5 p-1.5 mb-6 rounded-2xl bg-ink-900/80 border border-ink-800/80 backdrop-blur-md shadow-inner overflow-x-auto scrollbar-none">
        {([
          { key: 'stores', label: t('lstore.tab_stores'), icon: <Store className="w-4 h-4" /> },
          { key: 'payments', label: t('lstore.tab_payments'), icon: <Wallet className="w-4 h-4" /> },
        ] as const).map(tItem => {
          const isActive = tab === tItem.key;
          return (
            <button
              key={tItem.key}
              onClick={() => setTab(tItem.key)}
              className={`flex items-center gap-2.5 px-4 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 ease-out shrink-0 active:scale-[0.97] ${
                isActive
                  ? 'bg-gradient-to-r from-ink-800 to-ink-850 text-brand-300 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)] border border-ink-700/60 ring-1 ring-brand-500/20'
                  : 'text-ink-400 hover:text-ink-200 hover:bg-ink-800/40 border border-transparent'
              }`}
            >
              <span className={`transition-transform duration-200 ${isActive ? 'scale-110 text-brand-400' : 'text-ink-400'}`}>
                {tItem.icon}
              </span>
              <span>{tItem.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'stores' && <StoresTab onChanged={loadStats} />}
      {tab === 'payments' && <PaymentsTab onChanged={loadStats} />}
    </div>
  );
}

// ── Stores ───────────────────────────────────────────────

function StoresTab({ onChanged }: { onChanged: () => void }) {
  const { t } = useLocale();
  const { role, canApprove } = useRole();
  const readOnly = role === 'viewer';
  const toast = useToast();
  const { confirm, confirmDialog } = useConfirm();
  const [rows, setRows] = useState<LocalStoreRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState('all');
  const [subscriptionFilter, setSubscriptionFilter] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<LocalStoreRow | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<LocalStoreRow | null>(null);
  const [renewTarget, setRenewTarget] = useState<LocalStoreRow | null>(null);

  // Debounce the search box so each keystroke does not hit the store backend.
  useEffect(() => {
    const id = setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 400);
    return () => clearTimeout(id);
  }, [searchInput]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.localStore.stores({
        status: statusFilter === 'all' ? undefined : statusFilter,
        subscription: subscriptionFilter === 'all' ? undefined : subscriptionFilter,
        search: search || undefined,
        page,
        per_page: PER_PAGE,
      });
      setRows(res.data);
      setTotal(res.meta.total);
    } catch (err) {
      setError(isServiceDown(err) ? t('lstore.service_unavailable') : errorMessage(err, t('lstore.stores_failed')));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, subscriptionFilter, search, page, t]);

  useEffect(() => { load(); }, [load]);

  const refreshAfterMutation = async (id: string) => {
    await load();
    onChanged();
    if (selected?.id === id) {
      try {
        const detail = await api.localStore.store(id);
        setSelected(detail);
      } catch {
        // The list already reflects the change; keep the drawer as-is.
      }
    }
  };

  const handleRowClick = async (r: LocalStoreRow) => {
    setSelected(r);
    setDrawerOpen(true);
    try {
      const detail = await api.localStore.store(r.id);
      setSelected(prev => (prev && prev.id === r.id ? { ...prev, ...detail } : prev));
    } catch (err) {
      toast.error(t('lstore.detail_failed'), errorMessage(err, ''));
    }
  };

  const handleUnsuspend = async (r: LocalStoreRow) => {
    const ok = await confirm({
      title: t('lstore.unsuspend_title'),
      message: t('lstore.unsuspend_confirm', { name: r.store_name }),
      confirmLabel: t('lstore.unsuspend'),
      tone: 'primary',
    });
    if (!ok) return;
    setBusyId(r.id);
    try {
      await api.localStore.unsuspend(r.id);
      toast.success(t('lstore.unsuspended_ok'), r.store_name);
      await refreshAfterMutation(r.id);
    } catch (err) {
      toast.error(t('lstore.unsuspend_failed'), errorMessage(err, ''));
    } finally {
      setBusyId(null);
    }
  };

  if (error) return <ErrorState message={error} onRetry={load} />;

  const filters: FilterItem[] = [
    { type: 'search', value: searchInput, placeholder: t('lstore.search'), onChange: setSearchInput },
    {
      type: 'select', label: t('lstore.f_status'), value: statusFilter,
      options: [
        { label: t('common.all'), value: 'all' },
        { label: t('lstore.st_active'), value: 'active' },
        { label: t('lstore.st_trial_pending'), value: 'trial_pending' },
        { label: t('lstore.st_suspended'), value: 'suspended' },
        { label: t('lstore.st_expired'), value: 'expired' },
      ],
      onChange: v => { setStatusFilter(v); setPage(1); },
    },
    {
      type: 'select', label: t('lstore.f_subscription'), value: subscriptionFilter,
      options: [
        { label: t('common.all'), value: 'all' },
        { label: t('lstore.sub_trialing'), value: 'trialing' },
        { label: t('lstore.sub_active'), value: 'active' },
        { label: t('lstore.sub_grace_period'), value: 'grace_period' },
        { label: t('lstore.sub_expired'), value: 'expired' },
      ],
      onChange: v => { setSubscriptionFilter(v); setPage(1); },
    },
  ];

  const actionBtn = 'flex items-center gap-1 px-2 py-1 rounded-lg text-2xs font-bold border transition-colors disabled:opacity-50 cursor-pointer';

  const columns: Column<LocalStoreRow>[] = [
    {
      key: 'store', header: t('lstore.th_store'), sortValue: r => r.store_name, render: r => (
        <div className="flex items-center gap-2.5 min-w-0">
          {r.logo_url ? (
            <img src={r.logo_url} alt="" className="w-8 h-8 rounded-lg object-cover border border-ink-700 shrink-0" />
          ) : (
            <div className="w-8 h-8 rounded-lg bg-ink-800 border border-ink-700 flex items-center justify-center text-ink-400 shrink-0">
              <Store className="w-4 h-4" />
            </div>
          )}
          <div className="flex flex-col min-w-0">
            <span className="font-medium text-ink-100 truncate">{r.store_name}</span>
            <span dir="ltr" className="font-mono text-3xs text-ink-500 truncate">/{r.slug}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'owner', header: t('lstore.th_owner'), sortValue: r => r.owner?.name ?? '', render: r => (
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="text-xs text-ink-200 truncate">{r.owner?.name ?? '—'}</span>
          {r.owner?.email && <span className="text-3xs text-ink-500 truncate" dir="ltr">{r.owner.email}</span>}
        </div>
      ),
    },
    { key: 'status', header: t('lstore.th_status'), sortValue: r => r.status, align: 'center', render: r => <StatusBadge status={r.status} /> },
    { key: 'subscription', header: t('lstore.th_subscription'), sortValue: r => r.subscription?.expires_at ?? '', align: 'center', render: r => <SubscriptionCell sub={r.subscription} /> },
    { key: 'products', header: t('lstore.th_products'), sortValue: r => Number(r.products_count), align: 'center', render: r => <span className="tabular-nums text-ink-200">{num(Number(r.products_count ?? 0))}</span> },
    { key: 'orders', header: t('lstore.th_orders'), sortValue: r => Number(r.orders_count), align: 'center', render: r => <span className="tabular-nums text-ink-200">{num(Number(r.orders_count ?? 0))}</span> },
    { key: 'images', header: t('lstore.th_images'), align: 'center', render: r => <span className="tabular-nums text-xs text-ink-300">{num(Number(r.image_count ?? 0))}/{num(Number(r.image_limit ?? 0))}</span> },
    { key: 'created', header: t('lstore.th_created'), sortValue: r => r.created_at, align: 'center', render: r => <span className="text-xs text-ink-400">{r.created_at ? date(r.created_at) : '—'}</span> },
    {
      key: 'actions', header: t('lstore.th_actions'), align: 'end', render: r => (
        <div className="flex items-center justify-end gap-1.5" onClick={e => e.stopPropagation()}>
          <a
            href={storefrontUrl(r)}
            target="_blank"
            rel="noopener noreferrer"
            title={t('lstore.open_storefront')}
            aria-label={t('lstore.open_storefront')}
            className={`${actionBtn} text-brand-300 border-brand-500/30 hover:bg-brand-500/10`}
          >
            <ExternalLink className="w-3 h-3" />
          </a>
          {!readOnly && (
            <>
              {r.status === 'suspended' ? (
                <button type="button" disabled={busyId === r.id} onClick={() => handleUnsuspend(r)} className={`${actionBtn} text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/10`}>
                  {busyId === r.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <PlayCircle className="w-3 h-3" />}
                  <span>{t('lstore.unsuspend')}</span>
                </button>
              ) : (
                <button type="button" disabled={busyId === r.id} onClick={() => setSuspendTarget(r)} className={`${actionBtn} text-rose-300 border-rose-500/30 hover:bg-rose-500/10`}>
                  <PauseCircle className="w-3 h-3" />
                  <span>{t('lstore.suspend')}</span>
                </button>
              )}
              {/* Granting paid time needs the same right as approving a payment (Core: payments_review). */}
              {canApprove && (
                <button type="button" disabled={busyId === r.id} onClick={() => setRenewTarget(r)} className={`${actionBtn} text-white bg-brand-600 hover:bg-brand-500 border-brand-400`}>
                  <Zap className="w-3 h-3" />
                  <span>{t('lstore.renew')}</span>
                </button>
              )}
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <FilterBar filters={filters} />

      <DataTable
        columns={columns}
        rows={rows}
        loading={loading}
        onRowClick={handleRowClick}
        page={page}
        perPage={PER_PAGE}
        total={total}
        onPageChange={setPage}
        emptyTitle={t('lstore.empty_stores')}
      />

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={selected?.store_name ?? t('lstore.th_store')}
        subtitle={selected ? storefrontUrl(selected).replace(/^https?:\/\//, '') : ''}
      >
        {selected && <StoreDetail s={selected} />}
      </Drawer>

      <SuspendModal
        store={suspendTarget}
        onClose={() => setSuspendTarget(null)}
        onDone={id => refreshAfterMutation(id)}
      />
      <RenewModal
        store={renewTarget}
        onClose={() => setRenewTarget(null)}
        onDone={id => refreshAfterMutation(id)}
      />
      {confirmDialog}
    </>
  );
}

function StoreDetail({ s }: { s: LocalStoreRow }) {
  const { t } = useLocale();
  const row = (label: string, value: React.ReactNode) => (
    <div className="flex items-start justify-between gap-4 py-2 border-b border-ink-800/70 last:border-0">
      <span className="text-xs text-ink-400 shrink-0">{label}</span>
      <span className="text-xs text-ink-100 text-end break-all">{value}</span>
    </div>
  );
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={s.status} />
        <span className={`badge ${s.is_published ? 'bg-success-500/15 text-success-400 border border-success-500/30' : 'bg-ink-500/15 text-ink-300 border border-ink-600/40'}`}>
          {s.is_published ? t('lstore.published') : t('lstore.unpublished')}
        </span>
        <a
          href={storefrontUrl(s)}
          target="_blank"
          rel="noopener noreferrer"
          className="ms-auto flex items-center gap-1 text-xs text-brand-400 hover:text-brand-300 hover:underline"
        >
          {t('lstore.open_storefront')} <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {s.status === 'suspended' && s.suspension_reason && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
          <span className="font-bold">{t('lstore.suspension_reason')}:</span> {s.suspension_reason}
        </div>
      )}

      <div className="card p-4">
        {row(t('lstore.detail_owner'), (
          <span className="flex flex-col items-end">
            <span>{s.owner?.name ?? '—'}</span>
            {s.owner?.email && <span dir="ltr" className="text-ink-400">{s.owner.email}</span>}
            {s.owner?.phone && <span dir="ltr" className="text-ink-400">{s.owner.phone}</span>}
          </span>
        ))}
        {row(t('lstore.th_subscription'), <SubscriptionCell sub={s.subscription} />)}
        {row(t('lstore.th_products'), num(Number(s.products_count ?? 0)))}
        {row(t('lstore.th_orders'), num(Number(s.orders_count ?? 0)))}
        {row(t('lstore.th_images'), `${num(Number(s.image_count ?? 0))} / ${num(Number(s.image_limit ?? 0))}`)}
        {row(t('lstore.detail_partner'), s.partner_referral_code || '—')}
        {row(t('lstore.detail_source'), s.acquisition_source || '—')}
        {row(t('lstore.th_created'), s.created_at ? date(s.created_at) : '—')}
      </div>

      <div>
        <h4 className="text-xs font-bold text-ink-200 mb-2">{t('lstore.detail_payments')}</h4>
        {!s.payments || s.payments.length === 0 ? (
          <p className="text-2xs text-ink-500">{t('lstore.detail_none')}</p>
        ) : (
          <div className="space-y-1.5">
            {s.payments.map(p => (
              <div key={p.id} className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-ink-900/70 border border-ink-800 text-xs">
                <span className="text-ink-300">{p.plan} · <span dir="ltr" className="font-mono">{p.reference_id}</span></span>
                <span className="tabular-nums text-ink-100">{money(p.amount, p.currency)}</span>
                <StatusBadge status={p.status} />
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <h4 className="text-xs font-bold text-ink-200 mb-2">{t('lstore.detail_orders')}</h4>
        {!s.recent_orders || s.recent_orders.length === 0 ? (
          <p className="text-2xs text-ink-500">{t('lstore.detail_none')}</p>
        ) : (
          <div className="space-y-1.5">
            {s.recent_orders.map(o => (
              <div key={o.order_code} className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-ink-900/70 border border-ink-800 text-xs">
                <span dir="ltr" className="font-mono text-ink-300">{o.order_code}</span>
                <span className="tabular-nums text-ink-100">{money(o.total)}</span>
                <span className="text-ink-400">{o.status}</span>
                <span className="text-ink-500">{o.created_at ? date(o.created_at) : ''}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function SuspendModal({ store, onClose, onDone }: { store: LocalStoreRow | null; onClose: () => void; onDone: (id: string) => void }) {
  const { t } = useLocale();
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => { setReason(''); setErr(''); }, [store]);

  const submit = async () => {
    if (!store) return;
    if (!reason.trim()) { setErr(t('lstore.reason_required')); return; }
    setSaving(true);
    try {
      await api.localStore.suspend(store.id, reason.trim());
      toast.success(t('lstore.suspended_ok'), store.store_name);
      onClose();
      onDone(store.id);
    } catch (e) {
      const msg = errorMessage(e, t('lstore.suspend_failed'));
      setErr(msg);
      toast.error(t('lstore.suspend_failed'), msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={!!store}
      onClose={onClose}
      title={t('lstore.suspend_title')}
      description={store ? t('lstore.suspend_desc', { name: store.store_name }) : undefined}
      size="sm"
      footer={
        <>
          <button onClick={onClose} className="btn-secondary">{t('common.cancel')}</button>
          <button onClick={submit} disabled={saving} className="btn-danger">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : t('lstore.suspend')}
          </button>
        </>
      }
    >
      <label className="block text-xs text-ink-300 mb-1">{t('lstore.reason')}</label>
      <textarea
        value={reason}
        onChange={e => { setReason(e.target.value); setErr(''); }}
        rows={3}
        maxLength={500}
        className="input w-full"
        autoFocus
      />
      {err && (
        <p role="alert" className="mt-2 text-2xs text-rose-300 flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5" /> {err}
        </p>
      )}
    </Modal>
  );
}

type RenewPlan = 'monthly' | 'yearly' | 'custom' | 'until_date';

function RenewModal({ store, onClose, onDone }: { store: LocalStoreRow | null; onClose: () => void; onDone: (id: string) => void }) {
  const { t } = useLocale();
  const toast = useToast();
  const [renewPlan, setRenewPlan] = useState<RenewPlan>('monthly');
  const [customDays, setCustomDays] = useState<number>(30);
  // Local calendar date (toISOString() is UTC and can yield "yesterday" after midnight).
  const [untilDate, setUntilDate] = useState<string>(() => addDaysLocalISO(30));
  const [renewMode, setRenewMode] = useState<'extend' | 'reset'>('extend');
  const [renewError, setRenewError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setRenewPlan('monthly');
    setCustomDays(30);
    setUntilDate(addDaysLocalISO(30));
    setRenewMode('extend');
    setRenewError('');
  }, [store]);

  const submit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!store) return;
    if (renewPlan === 'until_date' && (!untilDate || untilDate < localDateISO())) {
      setRenewError(t('lstore.renew_date_invalid'));
      return;
    }
    setRenewError('');
    setSaving(true);
    try {
      const days = renewPlan === 'monthly' ? 30 : renewPlan === 'yearly' ? 365 : Math.max(1, Number(customDays) || 30);
      await api.localStore.activateSubscription(store.id, {
        plan: renewPlan === 'monthly' || renewPlan === 'yearly' ? renewPlan : 'custom',
        duration_days: renewPlan === 'until_date' ? undefined : days,
        expires_at: renewPlan === 'until_date' ? untilDate : undefined,
        mode: renewPlan === 'until_date' ? undefined : renewMode,
      });
      toast.success(t('lstore.renewed_ok'), store.store_name);
      onClose();
      onDone(store.id);
    } catch (err) {
      const msg = errorMessage(err, t('lstore.renew_failed'));
      setRenewError(msg);
      toast.error(t('lstore.renew_failed'), msg);
    } finally {
      setSaving(false);
    }
  };

  const currentExpiry = store?.subscription?.expires_at?.slice(0, 10);

  return (
    <Modal
      open={!!store}
      onClose={onClose}
      title={t('lstore.renew_title')}
      description={store ? `${store.store_name}${currentExpiry ? ` · ${t('lstore.current_expiry')}: ${currentExpiry}` : ''}` : undefined}
      icon={<Zap className="w-5 h-5 text-brand-400" />}
    >
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {([
            { id: 'monthly', label: t('lstore.renew_monthly'), days: 30 },
            { id: 'yearly', label: t('lstore.renew_yearly'), days: 365 },
            { id: 'custom', label: t('lstore.renew_custom'), days: customDays },
            { id: 'until_date', label: t('lstore.renew_until'), days: customDays },
          ] as const).map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => { setRenewPlan(opt.id); setCustomDays(opt.days); setRenewError(''); }}
              aria-pressed={renewPlan === opt.id}
              className={`px-2.5 py-2 rounded-xl text-2xs font-bold border transition-all cursor-pointer ${
                renewPlan === opt.id
                  ? 'bg-brand-600 text-white border-brand-400'
                  : 'bg-ink-900/70 text-ink-300 border-ink-700 hover:border-ink-500'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {renewPlan === 'until_date' && (
            <div>
              <label className="block text-3xs text-ink-300 mb-1">{t('lstore.renew_until_date')}</label>
              <input
                type="date"
                required
                min={localDateISO()}
                value={untilDate}
                onChange={e => setUntilDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-ink-950 border border-ink-700 text-xs text-ink-100"
              />
            </div>
          )}

          {renewPlan === 'custom' && (
            <div>
              <label className="block text-3xs text-ink-300 mb-1">{t('lstore.renew_days')}</label>
              <input
                type="number"
                min={1}
                max={3650}
                value={customDays}
                onChange={e => setCustomDays(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3 py-2 rounded-lg bg-ink-950 border border-ink-700 text-xs text-ink-100"
              />
            </div>
          )}

          {renewPlan !== 'until_date' && (
            <div>
              <label className="block text-3xs text-ink-300 mb-1">{t('lstore.renew_mode')}</label>
              <select
                value={renewMode}
                onChange={e => setRenewMode(e.target.value as 'extend' | 'reset')}
                className="w-full px-3 py-2 rounded-lg bg-ink-950 border border-ink-700 text-xs text-ink-100"
              >
                <option value="extend">{t('lstore.renew_extend')}</option>
                <option value="reset">{t('lstore.renew_reset')}</option>
              </select>
            </div>
          )}
        </div>

        {renewError && (
          <p role="alert" className="text-2xs text-rose-300 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5" /> {renewError}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="btn-secondary">{t('common.cancel')}</button>
          <button
            type="submit"
            disabled={saving}
            className="flex items-center justify-center gap-2 px-4 min-h-[38px] rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-all cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
            <span>{t('lstore.renew_submit')}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ── Payments ─────────────────────────────────────────────

function PaymentsTab({ onChanged }: { onChanged: () => void }) {
  const { t } = useLocale();
  // Payment review needs Core's payments_review capability (owner/admin/finance or the finance page).
  const { canApprove } = useRole();
  const readOnly = !canApprove;
  const [rows, setRows] = useState<LocalStorePayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState('pending_review');
  const [review, setReview] = useState<{ payment: LocalStorePayment; action: 'approve' | 'reject' } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.localStore.payments({
        status: statusFilter === 'all' ? undefined : statusFilter,
        page,
        per_page: PER_PAGE,
      });
      setRows(res.data);
      setTotal(res.meta.total);
    } catch (err) {
      setError(isServiceDown(err) ? t('lstore.service_unavailable') : errorMessage(err, t('lstore.payments_failed')));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page, t]);

  useEffect(() => { load(); }, [load]);

  if (error) return <ErrorState message={error} onRetry={load} />;

  const filters: FilterItem[] = [
    {
      type: 'select', label: t('lstore.f_payment_status'), value: statusFilter,
      options: [
        { label: t('common.all'), value: 'all' },
        { label: t('lstore.pay_pending_review'), value: 'pending_review' },
        { label: t('lstore.pay_pending'), value: 'pending' },
        { label: t('lstore.pay_approved'), value: 'approved' },
        { label: t('lstore.pay_rejected'), value: 'rejected' },
      ],
      onChange: v => { setStatusFilter(v); setPage(1); },
    },
  ];

  const reviewable = (p: LocalStorePayment) => p.status === 'pending' || p.status === 'pending_review';
  // Payments filed in the Core hub are matched by the SMS Tracker and reviewed in Finance.
  const inFinance = (p: LocalStorePayment) => p.review_channel === 'core';
  const actionBtn = 'flex items-center gap-1 px-2 py-1 rounded-lg text-2xs font-bold border transition-colors cursor-pointer';

  const columns: Column<LocalStorePayment>[] = [
    {
      key: 'store', header: t('lstore.th_store'), sortValue: p => p.store_name, render: p => (
        <div className="flex flex-col min-w-0">
          <span className="font-medium text-ink-100 truncate">{p.store_name}</span>
          <span dir="ltr" className="font-mono text-3xs text-ink-500 truncate">/{p.store_slug}</span>
        </div>
      ),
    },
    { key: 'plan', header: t('lstore.th_plan'), align: 'center', render: p => <span className="text-xs text-ink-200">{p.plan}</span> },
    { key: 'provider', header: t('lstore.th_provider'), align: 'center', render: p => <span className="text-xs text-ink-300">{p.payment_provider}</span> },
    { key: 'ref', header: t('lstore.th_reference'), render: p => <span dir="ltr" className="font-mono text-xs text-ink-300">{p.reference_id || '—'}</span> },
    {
      key: 'amount', header: t('lstore.th_amount'), sortValue: p => Number(p.amount), align: 'end', render: p => {
        const mismatch = p.expected_amount != null && Number(p.expected_amount) !== Number(p.amount);
        return (
          <div className="flex flex-col items-end">
            <span className={`tabular-nums font-semibold ${mismatch ? 'text-amber-300' : 'text-ink-100'}`}>{money(p.amount, p.currency)}</span>
            {mismatch && <span className="text-3xs text-ink-500 tabular-nums">{t('lstore.th_expected')}: {money(p.expected_amount, p.currency)}</span>}
          </div>
        );
      },
    },
    {
      key: 'status', header: t('lstore.th_status'), sortValue: p => p.status, align: 'center', render: p => (
        <div className="flex flex-col items-center gap-0.5">
          <StatusBadge status={p.status} />
          {p.status === 'rejected' && p.rejection_reason && <span className="text-3xs text-ink-500 max-w-[160px] truncate" title={p.rejection_reason}>{p.rejection_reason}</span>}
        </div>
      ),
    },
    { key: 'date', header: t('lstore.th_date'), sortValue: p => p.created_at, align: 'center', render: p => <span className="text-xs text-ink-400">{p.created_at ? date(p.created_at) : '—'}</span> },
    {
      key: 'actions', header: t('lstore.th_actions'), align: 'end', render: p => (
        inFinance(p) && reviewable(p) ? (
          <span className="text-2xs text-ink-400" title={p.core_order_id ? `#${p.core_order_id}` : undefined}>{t('lstore.review_in_finance')}</span>
        ) : !readOnly && reviewable(p) ? (
          <div className="flex items-center justify-end gap-1.5" onClick={e => e.stopPropagation()}>
            <button type="button" onClick={() => setReview({ payment: p, action: 'approve' })} className={`${actionBtn} text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/10`}>
              <CheckCircle2 className="w-3 h-3" />
              <span>{t('lstore.approve')}</span>
            </button>
            <button type="button" onClick={() => setReview({ payment: p, action: 'reject' })} className={`${actionBtn} text-rose-300 border-rose-500/30 hover:bg-rose-500/10`}>
              <XCircle className="w-3 h-3" />
              <span>{t('lstore.reject')}</span>
            </button>
          </div>
        ) : <span className="text-2xs text-ink-600">—</span>
      ),
    },
  ];

  return (
    <>
      <FilterBar filters={filters} />
      <DataTable
        columns={columns}
        rows={rows}
        loading={loading}
        page={page}
        perPage={PER_PAGE}
        total={total}
        onPageChange={setPage}
        emptyTitle={t('lstore.empty_payments')}
      />
      <ReviewPaymentModal
        review={review}
        onClose={() => setReview(null)}
        onDone={() => { load(); onChanged(); }}
      />
    </>
  );
}

function ReviewPaymentModal({
  review, onClose, onDone,
}: { review: { payment: LocalStorePayment; action: 'approve' | 'reject' } | null; onClose: () => void; onDone: () => void }) {
  const { t } = useLocale();
  const toast = useToast();
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => { setText(''); setErr(''); }, [review]);

  const isReject = review?.action === 'reject';
  const p = review?.payment;
  const params = p ? { amount: money(p.amount, p.currency), name: p.store_name, ref: p.reference_id || p.id } : undefined;

  const submit = async () => {
    if (!review || !p) return;
    if (isReject && !text.trim()) { setErr(t('lstore.reason_required')); return; }
    setSaving(true);
    try {
      if (isReject) {
        await api.localStore.rejectPayment(p.id, text.trim());
        toast.success(t('lstore.rejected_ok'), p.store_name);
      } else {
        await api.localStore.approvePayment(p.id, text.trim() || undefined);
        toast.success(t('lstore.approved_ok'), p.store_name);
      }
      onClose();
      onDone();
    } catch (e) {
      const fallback = isReject ? t('lstore.reject_failed') : t('lstore.approve_failed');
      const msg = errorMessage(e, fallback);
      setErr(msg);
      toast.error(fallback, msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={!!review}
      onClose={onClose}
      title={isReject ? t('lstore.reject_title') : t('lstore.approve_title')}
      description={params ? t(isReject ? 'lstore.reject_desc' : 'lstore.approve_desc', params) : undefined}
      size="sm"
      footer={
        <>
          <button onClick={onClose} className="btn-secondary">{t('common.cancel')}</button>
          <button onClick={submit} disabled={saving} className={isReject ? 'btn-danger' : 'btn-primary'}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : isReject ? t('lstore.reject') : t('lstore.approve')}
          </button>
        </>
      }
    >
      <label className="block text-xs text-ink-300 mb-1">{isReject ? t('lstore.rejection_reason') : t('lstore.note_optional')}</label>
      <textarea
        value={text}
        onChange={e => { setText(e.target.value); setErr(''); }}
        rows={3}
        maxLength={500}
        className="input w-full"
        autoFocus
      />
      {err && (
        <p role="alert" className="mt-2 text-2xs text-rose-300 flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5" /> {err}
        </p>
      )}
    </Modal>
  );
}
