import { useEffect, useState, useCallback } from 'react';
import {
  Wallet, Clock, CheckCircle2, XCircle, TrendingUp, Receipt,
  Check, X, AlertCircle, Lock, Inbox, ChevronLeft, ChevronRight,
} from 'lucide-react';
import { api, errorMessage, isApiError } from '@/lib/api';
import type { Payment, Product } from '@/lib/types';
import { KPICard } from '@/components/KPICard';
import { DataTable, type Column } from '@/components/DataTable';
import { FilterBar, type FilterItem } from '@/components/FilterBar';
import { ConfirmActionModal, useConfirm } from '@/components/ConfirmActionModal';
import { ReceiptModal } from '@/components/ReceiptModal';
import { StatusBadge, ProductBadge } from '@/components/Badge';
import { LineChart, BarChart, CHART_COLORS } from '@/components/Charts';
import { CardSkeleton } from '@/components/Skeleton';
import { EmptyState, ErrorState } from '@/components/EmptyState';
import { PageHeader } from '@/components/Layout';
import { useToast } from '@/context/ToastContext';
import { useRole } from '@/context/RoleContext';
import { useLocale } from '@/context/LocaleContext';
import { money, compactMoney, timeAgo, sumByCurrency, formatCurrencyTotals, localDateISO } from '@/lib/format';

type Tab = 'pending' | 'all' | 'rejected';

/** Payments are EGP unless the backend says otherwise. */
const curOf = (p: Payment) => (p.currency || 'EGP').toUpperCase();

/** Max rows fetched to compute revenue/pending-amount breakdowns when the backend gives no totals. */
const STATS_SAMPLE = 500;

interface Stats {
  pendingCount: number;
  rejectedCount: number;
  paidCount: number;
  revenue: Record<string, number>;
  pendingAmount: Record<string, number>;
  /** True when revenue/pending amounts were computed from a partial sample (no backend totals). */
  partial: boolean;
  chartCurrency: string;
  revenueHistory: { date: string; value: number }[];
  productRevenue: { label: string; value: number; color?: string }[];
}

const EMPTY_STATS: Stats = {
  pendingCount: 0, rejectedCount: 0, paidCount: 0, revenue: {}, pendingAmount: {}, partial: false,
  chartCurrency: 'EGP', revenueHistory: [], productRevenue: [],
};

/** Reads backend-provided per-currency totals if the response carries them (meta.totals / totals). */
function backendTotals(r: unknown): Record<string, number> | null {
  const obj = r as { meta?: { totals?: unknown }; totals?: unknown } | null;
  const tot = obj?.meta?.totals ?? obj?.totals;
  if (tot && typeof tot === 'object' && !Array.isArray(tot)) {
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(tot as Record<string, unknown>)) {
      const n = Number(v);
      if (Number.isFinite(n)) out[k.toUpperCase()] = n;
    }
    return Object.keys(out).length ? out : null;
  }
  return null;
}

export function Finance() {
  const { canApprove, actorName, isOwner, assignedApps } = useRole();
  const canApp = (app: string) => isOwner || assignedApps.includes(app);
  const { t } = useLocale();
  const toast = useToast();
  const { confirm: askConfirm, confirmDialog } = useConfirm();
  const [tab, setTab] = useState<Tab>('pending');
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [total, setTotal] = useState(0);
  const [productFilter, setProductFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirm, setConfirm] = useState<{ payment: Payment; action: 'approve' | 'reject' } | null>(null);
  const [receiptModal, setReceiptModal] = useState<{ payment: Payment; action: 'approve' | 'reject' } | null>(null);
  const [acting, setActing] = useState(false);
  const [stats, setStats] = useState<Stats>(EMPTY_STATS);
  const [statsLoading, setStatsLoading] = useState(true);

  // Server-side search (DASH-04): debounce the typed query before hitting the API.
  useEffect(() => {
    const id = setTimeout(() => { setSearchQuery(searchInput.trim()); setPage(1); }, 300);
    return () => clearTimeout(id);
  }, [searchInput]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const product = productFilter === 'all' ? undefined : productFilter as Product;
      if (tab === 'pending') {
        const res = await api.payments.pending({ page, per_page: perPage, product, search: searchQuery || undefined });
        setPayments(res.data);
        setTotal(res.meta.total);
      } else {
        const status = tab === 'rejected' ? 'rejected' : statusFilter;
        const res = await api.payments.list({
          product,
          status: status === 'all' ? undefined : status,
          search: searchQuery || undefined,
          page,
          per_page: perPage,
        });
        setPayments(res.data);
        setTotal(res.meta.total);
      }
    } catch (err) {
      setError(errorMessage(err, t('fin.load_failed')));
    } finally {
      setLoading(false);
    }
  }, [tab, page, perPage, productFilter, statusFilter, searchQuery, t]);

  // KPIs come from meta.total (DASH-04) and amounts are grouped per currency (PAY-19 / DASH-05).
  const loadStats = useCallback(async () => {
    setStatsLoading(true);
    try {
      const [pendingRes, rejectedRes, paidRes] = await Promise.all([
        api.payments.pending({ page: 1, per_page: STATS_SAMPLE }),
        api.payments.list({ status: 'rejected', page: 1, per_page: 1 }),
        api.payments.list({ status: 'paid', page: 1, per_page: STATS_SAMPLE }),
      ]);

      const paid = paidRes.data;
      const revenue = backendTotals(paidRes) ?? sumByCurrency(paid, p => p.submitted_amount, curOf);
      const pendingAmount = backendTotals(pendingRes) ?? sumByCurrency(pendingRes.data, p => p.submitted_amount, curOf);
      const partial = (!backendTotals(paidRes) && paidRes.meta.total > paid.length)
        || (!backendTotals(pendingRes) && pendingRes.meta.total > pendingRes.data.length);

      // Charts show a single currency (the one with most revenue) so values are never mixed.
      const chartCurrency = Object.entries(sumByCurrency(paid, p => p.submitted_amount, curOf))
        .sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'EGP';
      const inChartCur = paid.filter(p => curOf(p) === chartCurrency);

      const revMap = new Map<string, number>();
      inChartCur.forEach(p => {
        const iso = p.reviewed_at || p.created_at;
        if (!iso) return;
        const key = localDateISO(new Date(iso));
        revMap.set(key, (revMap.get(key) || 0) + (p.submitted_amount || 0));
      });
      const today = new Date();
      const revenueHistory: { date: string; value: number }[] = [];
      for (let d = 29; d >= 0; d--) {
        const key = localDateISO(new Date(today.getFullYear(), today.getMonth(), today.getDate() - d));
        revenueHistory.push({ date: key, value: revMap.get(key) || 0 });
      }

      const prodMap: Record<string, number> = { dawaty: 0, digital_menu: 0, cv_maker: 0, qr_me: 0, local_store: 0 };
      inChartCur.forEach(p => {
        if (p.product in prodMap) prodMap[p.product] += (p.submitted_amount || 0);
      });

      setStats({
        pendingCount: pendingRes.meta.total,
        rejectedCount: rejectedRes.meta.total,
        paidCount: paidRes.meta.total,
        revenue,
        pendingAmount,
        partial,
        chartCurrency,
        revenueHistory,
        productRevenue: [
          { key: 'dawaty', label: 'Dawaty', value: prodMap.dawaty, color: CHART_COLORS.pink },
          { key: 'digital_menu', label: 'Digital Menu', value: prodMap.digital_menu, color: CHART_COLORS.brand },
          { key: 'cv_maker', label: 'CV Maker', value: prodMap.cv_maker, color: CHART_COLORS.accent },
          { key: 'qr_me', label: 'QR Me', value: prodMap.qr_me, color: CHART_COLORS.warning },
          { key: 'local_store', label: 'Local Store', value: prodMap.local_store, color: CHART_COLORS.success },
        ].filter(item => isOwner || assignedApps.includes(item.key)),
      });
    } catch (err) {
      toast.error(t('fin.stats_failed'), errorMessage(err, t('common.load_failed')));
    } finally {
      setStatsLoading(false);
    }
  }, [t, toast]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadStats(); }, [loadStats]);

  const approve = async (p: Payment, allowOverpayment = false) => {
    await api.payments.approve(p.id, actorName, allowOverpayment ? { allow_overpayment: true } : undefined);
    toast.success(t('fin.approved_toast'), `${p.user_name} · ${money(p.submitted_amount, curOf(p))}`);
  };

  const handleConfirm = async (reason?: string) => {
    if (!confirm) return;
    const { payment, action } = confirm;
    setActing(true);
    try {
      if (action === 'approve') {
        try {
          await approve(payment);
        } catch (err) {
          // C11 / PAY-14: overpaid orders need an explicit admin confirmation.
          if (isApiError(err, 'OVERPAYMENT_REQUIRES_EXPLICIT_CONFIRMATION')) {
            setConfirm(null);
            const ok = await askConfirm({
              title: t('pay.overpaid_title'),
              message: `${t('pay.overpaid_msg')}\n${t('pay.amount')}: ${money(payment.submitted_amount, curOf(payment))} · ${t('pay.expected')}: ${money(payment.expected_amount, curOf(payment))}`,
              confirmLabel: t('pay.overpaid_confirm'),
              tone: 'warning',
            });
            if (!ok) return;
            await approve(payment, true);
          } else {
            throw err;
          }
        }
      } else {
        await api.payments.reject(payment.id, reason ?? '', actorName);
        toast.success(t('fin.rejected_toast'), `${payment.user_name} · ${(reason ?? '').slice(0, 60)}`);
      }
      setConfirm(null);
      await Promise.all([load(), loadStats()]);
    } catch (err) {
      toast.error(t('fin.action_failed'), errorMessage(err, t('common.action_failed')));
    } finally {
      setActing(false);
    }
  };

  const filters: FilterItem[] = [
    {
      type: 'search',
      value: searchInput,
      placeholder: t('fin.search_placeholder'),
      onChange: (v: string) => setSearchInput(v),
    },
    {
      type: 'select' as const, label: t('finance.filter_product'), value: productFilter,
      options: [
        { label: t('finance.filter_all'), value: 'all' },
        ...([
          { label: 'CV Maker', value: 'cv_maker' },
          { label: 'Dawaty', value: 'dawaty' },
          { label: 'Digital Menu', value: 'digital_menu' },
          { label: 'QR Me', value: 'qr_me' },
          { label: 'Local Store', value: 'local_store' },
        ].filter(o => canApp(o.value))),
      ],
      onChange: (v: string) => { setProductFilter(v); setPage(1); },
    },
    ...(tab === 'all' ? [{
      type: 'select' as const, label: t('finance.filter_status'), value: statusFilter,
      options: [
        { label: t('finance.filter_all'), value: 'all' },
        { label: t('finance.filter_pending'), value: 'pending_review' },
        { label: t('finance.filter_paid'), value: 'paid' },
        { label: t('finance.filter_rejected'), value: 'rejected' },
      ],
      onChange: (v: string) => { setStatusFilter(v); setPage(1); },
    }] : []),
    {
      type: 'select' as const, label: t('table.per_page'), value: String(perPage),
      options: [10, 25, 50, 100].map(n => ({ label: String(n), value: String(n) })),
      onChange: (v: string) => { setPerPage(Number(v) || 10); setPage(1); },
    },
  ];

  const columns: Column<Payment>[] = [
    {
      key: 'reference', header: t('finance.th_reference'), sortValue: r => r.reference_id,
      render: r => (
        <div>
          <p className="font-mono text-xs text-ink-100 font-semibold" dir="ltr">{r.reference_id}</p>
          <p className="text-2xs text-ink-500">{r.method}</p>
        </div>
      ),
    },
    {
      key: 'user',
      header: t('finance.th_user_restaurant'),
      sortValue: r => r.user_name || r.user_email || '',
      render: r => {
        const isMonthlySub = r.plan_name === 'Monthly Subscription' || r.user_name === 'Monthly Subscription';
        const displayName = r.user_name && r.user_name !== 'Monthly Subscription'
          ? r.user_name
          : (r.user_email || t('fin.monthly_subscriber'));

        return (
          <div className="flex flex-col min-w-[150px]">
            <span className="text-ink-100 font-medium text-sm flex items-center gap-1.5">
              {displayName}
            </span>
            {r.user_email ? (
              <span className="text-2xs text-brand-400 font-mono tracking-tight mt-0.5 select-all hover:underline" dir="ltr">
                {r.user_email}
              </span>
            ) : null}
            {isMonthlySub && (
              <span className="inline-flex items-center gap-1 mt-1 text-[10px] px-1.5 py-0.5 rounded-md bg-brand-500/10 text-brand-300 border border-brand-500/20 font-medium w-fit">
                {t('fin.monthly_subscription')}
              </span>
            )}
          </div>
        );
      },
    },
    { key: 'product', header: t('finance.th_product'), render: r => <ProductBadge product={r.product} /> },
    {
      key: 'amount', header: t('finance.th_amount'), sortValue: r => r.submitted_amount,
      render: r => (
        <div>
          <p className="font-semibold text-ink-100 tabular-nums">{money(r.submitted_amount, curOf(r))}</p>
          {r.expected_amount !== r.submitted_amount && (
            <p className="text-2xs text-warning-400">
              {t('fin.expected_amount', { amount: money(r.expected_amount, curOf(r)) })}
            </p>
          )}
        </div>
      ),
    },
    { key: 'status', header: t('finance.th_status'), render: r => <StatusBadge status={r.status} /> },
    { key: 'date', header: t('finance.th_submitted'), sortValue: r => r.created_at, render: r => <span className="text-xs text-ink-400">{timeAgo(r.created_at)}</span> },
  ];

  if (error && !payments.length) return <ErrorState message={error} onRetry={load} />;

  const totalPages = Math.max(1, Math.ceil(total / perPage));

  return (
    <div>
      <PageHeader
        title={t('finance.title')}
        description={t('finance.description')}
        icon={<Wallet className="w-5 h-5" />}
      />

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-3">
        {statsLoading && !stats.paidCount && !stats.pendingCount ? (
          Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)
        ) : (
          <>
            <KPICard label={t('finance.kpi_total_revenue')} value={0} display={formatCurrencyTotals(stats.revenue)} icon={<TrendingUp className="w-4 h-4" />} accent="success" />
            <KPICard label={t('finance.kpi_pending_review')} value={stats.pendingCount} format="num" icon={<Clock className="w-4 h-4" />} highlight={stats.pendingCount > 0} />
            <KPICard label={t('finance.kpi_pending_amount')} value={0} display={formatCurrencyTotals(stats.pendingAmount)} icon={<Wallet className="w-4 h-4" />} accent="warning" />
            <KPICard label={t('finance.kpi_rejected')} value={stats.rejectedCount} format="num" icon={<XCircle className="w-4 h-4" />} accent="danger" />
          </>
        )}
      </div>
      {stats.partial && (
        <p className="text-2xs text-ink-500 mb-6">{t('fin.partial_note', { n: STATS_SAMPLE })}</p>
      )}
      {!stats.partial && <div className="mb-3" />}

      {/* Revenue charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <div className="card p-6 rounded-2xl border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] lg:col-span-2">
          <h3 className="text-sm font-bold text-ink-100 mb-1">{t('finance.chart_rev_over_time')}</h3>
          <p className="text-xs text-ink-400 mb-4">{t('finance.chart_rev_over_time_sub')} · {stats.chartCurrency}</p>
          <LineChart data={stats.revenueHistory} height={200} color={CHART_COLORS.success} format={n => money(n, stats.chartCurrency)} />
        </div>
        <div className="card p-6 rounded-2xl border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
          <h3 className="text-sm font-bold text-ink-100 mb-1">{t('finance.chart_rev_by_product')}</h3>
          <p className="text-xs text-ink-400 mb-4">{t('finance.chart_rev_by_product_sub')} · {stats.chartCurrency}</p>
          <BarChart
            data={stats.productRevenue}
            height={200}
            format={n => compactMoney(n, stats.chartCurrency)}
          />
        </div>
      </div>

      {/* Tabs (Tactile Segmented Control) */}
      <div className="flex items-center gap-1.5 p-1.5 mb-6 rounded-2xl bg-ink-900/80 border border-ink-800/80 backdrop-blur-md shadow-inner overflow-x-auto scrollbar-none" role="tablist">
        {([
          { key: 'pending' as Tab, label: t('finance.tab_pending'), icon: <Clock className="w-4 h-4" />, badge: stats.pendingCount },
          { key: 'all' as Tab, label: t('finance.tab_all'), icon: <Wallet className="w-4 h-4" />, badge: 0 },
          { key: 'rejected' as Tab, label: t('finance.tab_rejected'), icon: <XCircle className="w-4 h-4" />, badge: stats.rejectedCount },
        ]).map(tItem => {
          const isActive = tab === tItem.key;
          return (
            <button
              key={tItem.key}
              role="tab"
              aria-selected={isActive}
              onClick={() => { setTab(tItem.key); setPage(1); }}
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
              {tItem.badge > 0 && (
                <span className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-3xs font-bold ${
                  tItem.key === 'pending'
                    ? 'bg-amber-400 text-ink-950 shadow-sm animate-pulse'
                    : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                }`}>
                  {tItem.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mb-6">
        <FilterBar filters={filters} />
      </div>

      {error && payments.length > 0 && (
        <div role="alert" className="mb-4 flex items-center gap-2 rounded-xl bg-danger-500/10 border border-danger-500/30 p-3 text-xs text-danger-300">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button onClick={load} className="btn-ghost text-xs">{t('state.try_again')}</button>
        </div>
      )}

      {/* Pending review special view */}
      {tab === 'pending' ? (
        <div className="space-y-3">
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => <div key={i} className="card p-4"><div className="flex gap-4"><div className="skeleton h-12 w-12 rounded-lg" /><div className="flex-1 space-y-2"><div className="skeleton h-4 w-1/3" /><div className="skeleton h-3 w-1/2" /></div></div></div>)
          ) : payments.length === 0 ? (
            <div className="card">
              {searchQuery ? (
                <EmptyState
                  icon={<Inbox className="w-5 h-5" />}
                  title={t('fin.no_matching_pending')}
                  message={t('fin.no_matching_pending_for', { q: searchQuery })}
                  action={
                    <button
                      onClick={() => setSearchInput('')}
                      className="btn-ghost text-xs text-brand-400 hover:text-brand-300 mt-2"
                    >
                      {t('table.reset_search')}
                    </button>
                  }
                />
              ) : (
                <EmptyState icon={<CheckCircle2 className="w-5 h-5 text-success-400" />} title={t('finance.all_caught_up')} message={t('finance.no_pending_msg')} />
              )}
            </div>
          ) : (
            <>
              {payments.map(p => (
                <PendingPaymentRow key={p.id} payment={p} canApprove={canApprove} onApprove={() => {
                  if (p.receipt_url) {
                    setReceiptModal({ payment: p, action: 'approve' });
                  } else {
                    setConfirm({ payment: p, action: 'approve' });
                  }
                }} onReject={() => setConfirm({ payment: p, action: 'reject' })} onViewReceipt={() => setReceiptModal({ payment: p, action: 'approve' })} />
              ))}
              {total > perPage && (
                <div className="card flex items-center justify-between px-4 py-3">
                  <p className="text-xs text-ink-400 tabular-nums">
                    {t('table.showing', { from: (page - 1) * perPage + 1, to: Math.min(page * perPage, total), total })}
                  </p>
                  <div className="flex items-center gap-1">
                    <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} className="btn-ghost p-1.5 disabled:opacity-30" aria-label={t('table.prev')} title={t('table.prev')}>
                      <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
                    </button>
                    <span className="text-xs text-ink-300 px-2 tabular-nums">{t('table.page_of', { page, pages: totalPages })}</span>
                    <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages} className="btn-ghost p-1.5 disabled:opacity-30" aria-label={t('table.next')} title={t('table.next')}>
                      <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <DataTable
          serverSearch
          searchable={false}
          columns={columns}
          rows={payments}
          loading={loading}
          page={page}
          perPage={perPage}
          total={total}
          onPageChange={setPage}
          emptyTitle={tab === 'rejected' ? t('fin.no_rejected') : t('fin.no_transactions')}
          rowActions={(r) => (
            tab === 'rejected' ? (
              <span className="text-xs text-ink-400 max-w-[200px] truncate block" title={r.reject_reason}>{r.reject_reason}</span>
            ) : undefined
          )}
        />
      )}

      <ConfirmActionModal
        open={!!confirm}
        payment={confirm?.payment ?? null}
        action={confirm?.action ?? 'approve'}
        onConfirm={handleConfirm}
        onClose={() => !acting && setConfirm(null)}
      />
      {confirmDialog}

      <ReceiptModal
        open={!!receiptModal}
        receiptUrl={receiptModal?.payment.receipt_url ?? null}
        onClose={() => setReceiptModal(null)}
      />
      {receiptModal && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[96] animate-scale-in">
          <button
            onClick={() => { setConfirm({ payment: receiptModal.payment, action: receiptModal.action }); setReceiptModal(null); }}
            className="btn-success px-6 min-h-[46px] rounded-2xl text-sm font-bold shadow-2xl flex items-center gap-2 active:scale-95 transition-all cursor-pointer"
          >
            <Check className="w-4 h-4" /> {t('fin.proceed_approve')}
          </button>
        </div>
      )}
    </div>
  );
}

function PendingPaymentRow({ payment, canApprove, onApprove, onReject, onViewReceipt }: {
  payment: Payment;
  canApprove: boolean;
  onApprove: () => void;
  onReject: () => void;
  onViewReceipt: () => void;
}) {
  const { t } = useLocale();
  const cur = curOf(payment);
  const mismatch = payment.expected_amount !== payment.submitted_amount;
  const isMonthlySub = payment.plan_name === 'Monthly Subscription' || payment.user_name === 'Monthly Subscription';
  const displayName = payment.user_name && payment.user_name !== 'Monthly Subscription'
    ? payment.user_name
    : (payment.user_email || t('fin.monthly_subscriber'));

  return (
    <div className="card p-5 rounded-2xl border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] hover:border-ink-700/80 transition-all duration-200 group">
      <div className="flex items-start gap-4">
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border ${
          mismatch
            ? 'bg-warning-500/15 border-warning-500/30 text-warning-400'
            : 'bg-ink-850 border-ink-700/60 text-ink-300'
        }`}>
          <Receipt className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <p className="text-sm font-bold text-ink-100 truncate">{displayName}</p>
            {payment.user_email && (
              <p className="text-2xs text-brand-400 font-mono tracking-tight mt-0.5 select-all" dir="ltr">{payment.user_email}</p>
            )}
            {isMonthlySub && (
              <span className="inline-flex items-center gap-1 mt-1 text-[10px] px-2 py-0.5 rounded-md bg-brand-500/15 text-brand-300 border border-brand-500/25 font-semibold">
                {t('fin.monthly_subscription')}
              </span>
            )}
            <p className="text-2xs text-ink-500 font-mono mt-0.5" dir="ltr">{payment.reference_id}</p>
          </div>
          <div className="flex items-center gap-2">
            <ProductBadge product={payment.product} />
            <span className="text-2xs font-medium text-ink-400 bg-ink-900 px-2 py-0.5 rounded-md border border-ink-800">{payment.method}</span>
          </div>
          <div>
            <p className="text-sm font-bold text-ink-100 tabular-nums">{money(payment.submitted_amount, cur)}</p>
            {mismatch && (
              <p className="text-2xs font-medium text-warning-400 mt-0.5">
                {t('fin.expected_amount', { amount: money(payment.expected_amount, cur) })}
              </p>
            )}
            {payment.receipt_url && (
              <button
                onClick={onViewReceipt}
                className="text-2xs font-semibold text-brand-400 hover:text-brand-300 flex items-center gap-1 mt-1 transition-colors active:scale-95"
              >
                <Receipt className="w-3.5 h-3.5" /> {t('finance.btn_view_receipt')}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2.5 sm:justify-end">
            {canApprove ? (
              <>
                <button
                  onClick={onApprove}
                  className="btn-success text-xs font-bold px-4 min-h-[40px] rounded-xl flex items-center gap-1.5 active:scale-95 transition-all shadow-sm"
                >
                  <Check className="w-3.5 h-3.5" /> {t('finance.btn_approve')}
                </button>
                <button
                  onClick={onReject}
                  className="btn-danger text-xs font-bold px-4 min-h-[40px] rounded-xl flex items-center gap-1.5 active:scale-95 transition-all shadow-sm"
                >
                  <X className="w-3.5 h-3.5" /> {t('finance.btn_reject')}
                </button>
              </>
            ) : (
              <div className="flex items-center gap-1.5 text-2xs text-ink-400 px-2.5 py-1.5 rounded-xl bg-ink-850 border border-ink-700/60" title={t('fin.requires_finance_role_long')}>
                <Lock className="w-3.5 h-3.5" />
                <span>{t('fin.requires_finance_role')}</span>
              </div>
            )}
          </div>
        </div>
      </div>
      {mismatch && (
        <div className="mt-3.5 flex items-start gap-2.5 rounded-xl bg-warning-500/10 border border-warning-500/25 p-3">
          <AlertCircle className="w-4 h-4 text-warning-400 mt-0.5 shrink-0" />
          <p className="text-xs text-ink-300">
            {t('finance.mismatch_warning', { sub: money(payment.submitted_amount, cur), exp: money(payment.expected_amount, cur) })}
          </p>
        </div>
      )}
      <div className="mt-3 flex items-center gap-2 text-2xs text-ink-500">
        <Clock className="w-3.5 h-3.5" /> {t('fin.submitted_ago', { ago: timeAgo(payment.created_at) })}
      </div>
    </div>
  );
}
