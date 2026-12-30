import { useCallback, useEffect, useState } from 'react';
import {
  Receipt, Wallet, TrendingUp, AlertTriangle, CheckCircle2, Edit3,
  ArrowDownLeft, ArrowUpRight, ShieldCheck, Copy, Check, Eye, X, RefreshCw,
} from 'lucide-react';
import { PageHeader } from '@/components/Layout';
import { KPICard } from '@/components/KPICard';
import { CardSkeleton } from '@/components/Skeleton';
import { ErrorState } from '@/components/EmptyState';
import { Drawer } from '@/components/Drawer';
import { api, errorMessage } from '@/lib/api';
import { money, date } from '@/lib/format';
import { useLocale } from '@/context/LocaleContext';
import { useRole } from '@/context/RoleContext';
import { useToast } from '@/context/ToastContext';

interface DigitalMenuPricing {
  monthly_customer_price: number;
  monthly_company_share: number;
  monthly_staff_profit: number;
  yearly_offer_customer_price: number;
  yearly_offer_company_share: number;
  yearly_offer_staff_profit: number;
  yearly_regular_customer_price: number;
  yearly_regular_company_share: number;
  yearly_regular_staff_profit: number;
  offer_active: boolean;
}

interface StaffSummary {
  net_balance: number;
  owed_to_company: number;
  owed_to_staff: number;
  total_sales_volume: number;
  total_company_share: number;
  total_staff_profit: number;
  total_settled_to_company: number;
  total_paid_to_staff: number;
  activations_count: number;
  credit_limit: number;
  remaining_credit: number | null;
  credit_usage_pct: number;
  is_credit_blocked: boolean;
  currency: string;
}

interface LedgerEntry {
  id: string;
  admin_id: string;
  app_id: string;
  restaurant_name?: string | null;
  entry_type: 'manual_activation' | 'direct_payment' | 'settlement_to_company' | 'payout_to_staff' | 'adjustment';
  plan_tier?: string | null;
  customer_price: number;
  company_share: number;
  staff_profit: number;
  balance_delta: number;
  currency: string;
  note?: string | null;
  created_by?: string | null;
  created_at?: string | null;
}

interface StaffOverviewRow {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  status: string;
  referral_code?: string | null;
  assigned_restaurants_count: number;
  assigned_users_count: number;
  pricing: { digital_menu: DigitalMenuPricing };
  summary: StaffSummary;
}

function tierLabel(tier: string | null | undefined, ar: boolean): string {
  switch (tier) {
    case 'monthly': return ar ? 'شهري عادي' : 'Monthly';
    case 'yearly_offer': return ar ? 'سنوي (عرض)' : 'Yearly (Offer)';
    case 'yearly_regular': return ar ? 'سنوي (عادي)' : 'Yearly (Regular)';
    case 'custom': return ar ? 'مخصص' : 'Custom';
    default: return '—';
  }
}

function entryTypeBadge(type: LedgerEntry['entry_type'], ar: boolean) {
  switch (type) {
    case 'manual_activation':
      return <span className="badge bg-amber-500/15 text-amber-300 border border-amber-500/30">{ar ? 'تفعيل يدوي' : 'Manual Activation'}</span>;
    case 'direct_payment':
      return <span className="badge bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">{ar ? 'دفع مباشر للشركة' : 'Direct Payment'}</span>;
    case 'settlement_to_company':
      return <span className="badge bg-sky-500/15 text-sky-300 border border-sky-500/30">{ar ? 'توريد للشركة' : 'Settled to Company'}</span>;
    case 'payout_to_staff':
      return <span className="badge bg-purple-500/15 text-purple-300 border border-purple-500/30">{ar ? 'صرف ربح للموظف' : 'Payout to Staff'}</span>;
    default:
      return <span className="badge bg-ink-700 text-ink-200">{type}</span>;
  }
}

function PricingTableCard({ dm, ar }: { dm: DigitalMenuPricing; ar: boolean }) {
  const rows = [
    {
      label: ar ? 'شهري عادي (30 يوم)' : 'Monthly (30 days)',
      badge: null,
      cust: dm.monthly_customer_price,
      comp: dm.monthly_company_share,
      profit: dm.monthly_staff_profit,
    },
    {
      label: ar ? 'سنوي — وضع العرض (365 يوم)' : 'Yearly — Offer (365 days)',
      badge: dm.offer_active ? (ar ? 'العرض نشط' : 'Active Offer') : (ar ? 'العرض متوقف' : 'Offer Off'),
      badgeActive: dm.offer_active,
      cust: dm.yearly_offer_customer_price,
      comp: dm.yearly_offer_company_share,
      profit: dm.yearly_offer_staff_profit,
    },
    {
      label: ar ? 'سنوي — خارج العرض (365 يوم)' : 'Yearly — Regular (365 days)',
      badge: null,
      cust: dm.yearly_regular_customer_price,
      comp: dm.yearly_regular_company_share,
      profit: dm.yearly_regular_staff_profit,
    },
  ];

  return (
    <div className="card p-5 rounded-2xl border border-ink-800/80 bg-ink-900/50 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-ink-100">
            {ar ? 'جدول أسعار المنيو الإلكتروني وحصة الشركة' : 'Digital Menu Wholesale Pricing'}
          </h3>
          <p className="text-2xs text-ink-400 mt-0.5">
            {ar
              ? 'عند التفعيل اليدوي يتم احتساب حصة الشركة كمستحق عليك والباقي ربحك المباشر.'
              : 'On manual activation, company share is added to your due balance and the remainder is your profit.'}
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-ink-800 text-ink-400 text-2xs">
              <th className="text-start py-2.5 px-3 font-semibold">{ar ? 'الباقة' : 'Plan'}</th>
              <th className="text-center py-2.5 px-3 font-semibold">{ar ? 'سعر العميل' : 'Client Price'}</th>
              <th className="text-center py-2.5 px-3 font-semibold">{ar ? 'المستحق للشركة' : 'Company Share'}</th>
              <th className="text-center py-2.5 px-3 font-semibold">{ar ? 'ربح الموظف' : 'Staff Profit'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-800/60">
            {rows.map((r, i) => (
              <tr key={i} className="hover:bg-ink-850/40">
                <td className="py-3 px-3 font-semibold text-ink-100">
                  <div className="flex items-center gap-2">
                    <span>{r.label}</span>
                    {r.badge && (
                      <span className={`text-3xs px-2 py-0.5 rounded-full border font-bold ${
                        r.badgeActive
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : 'bg-ink-800 text-ink-400 border-ink-700'
                      }`}>
                        {r.badge}
                      </span>
                    )}
                  </div>
                </td>
                <td className="py-3 px-3 text-center font-mono text-ink-200">{money(r.cust, 'EGP')}</td>
                <td className="py-3 px-3 text-center font-mono font-bold text-amber-300">{money(r.comp, 'EGP')}</td>
                <td className="py-3 px-3 text-center font-mono font-bold text-emerald-400">{money(r.profit, 'EGP')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function LedgerTable({ entries, ar }: { entries: LedgerEntry[]; ar: boolean }) {
  if (entries.length === 0) {
    return (
      <div className="py-10 text-center text-xs text-ink-400">
        {ar ? 'لا توجد عمليات مسجلة في كشف الحساب حتى الآن.' : 'No ledger transactions recorded yet.'}
      </div>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-ink-800 text-ink-400 text-2xs">
            <th className="text-start py-2.5 px-3 font-semibold">{ar ? 'التاريخ' : 'Date'}</th>
            <th className="text-start py-2.5 px-3 font-semibold">{ar ? 'نوع العملية' : 'Type'}</th>
            <th className="text-start py-2.5 px-3 font-semibold">{ar ? 'المطعم / الباقة' : 'Restaurant / Tier'}</th>
            <th className="text-center py-2.5 px-3 font-semibold">{ar ? 'سعر العميل' : 'Client'}</th>
            <th className="text-center py-2.5 px-3 font-semibold">{ar ? 'حصة الشركة' : 'Company'}</th>
            <th className="text-center py-2.5 px-3 font-semibold">{ar ? 'ربح الموظف' : 'Profit'}</th>
            <th className="text-center py-2.5 px-3 font-semibold">{ar ? 'أثر الرصيد' : 'Balance Δ'}</th>
            <th className="text-start py-2.5 px-3 font-semibold">{ar ? 'ملاحظات' : 'Note'}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-800/60">
          {entries.map((e) => (
            <tr key={e.id} className="hover:bg-ink-850/40">
              <td className="py-3 px-3 text-ink-400 whitespace-nowrap">{e.created_at ? date(e.created_at) : '—'}</td>
              <td className="py-3 px-3 whitespace-nowrap">{entryTypeBadge(e.entry_type, ar)}</td>
              <td className="py-3 px-3">
                <p className="font-semibold text-ink-100">{e.restaurant_name || '—'}</p>
                {e.plan_tier && <p className="text-3xs text-ink-400">{tierLabel(e.plan_tier, ar)}</p>}
              </td>
              <td className="py-3 px-3 text-center font-mono text-ink-300">
                {e.customer_price > 0 ? money(e.customer_price, e.currency) : '—'}
              </td>
              <td className="py-3 px-3 text-center font-mono text-amber-300">
                {e.company_share > 0 ? money(e.company_share, e.currency) : '—'}
              </td>
              <td className="py-3 px-3 text-center font-mono text-emerald-400">
                {e.staff_profit > 0 ? money(e.staff_profit, e.currency) : '—'}
              </td>
              <td className="py-3 px-3 text-center font-mono font-bold">
                <span className={e.balance_delta > 0 ? 'text-amber-300' : 'text-emerald-400'}>
                  {e.balance_delta > 0 ? `+${money(e.balance_delta, e.currency)}` : money(e.balance_delta, e.currency)}
                </span>
              </td>
              <td className="py-3 px-3 text-ink-400 max-w-[220px] truncate" title={e.note || ''}>
                {e.note || '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function StaffBilling() {
  const { isOwner } = useRole();
  return isOwner ? <OwnerStaffBillingView /> : <EmployeeStaffBillingView />;
}

function EmployeeStaffBillingView() {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState<{
    admin: { name: string; referral_code?: string | null };
    pricing: { digital_menu: DigitalMenuPricing };
    summary: StaffSummary;
    ledger: LedgerEntry[];
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.staffBilling.me();
      setData(res?.data ?? null);
    } catch (err) {
      setError(errorMessage(err, ar ? 'فشل تحميل كشف الحساب' : 'Failed to load billing'));
    } finally {
      setLoading(false);
    }
  }, [ar]);

  useEffect(() => { load(); }, [load]);

  if (error && !data) return <ErrorState message={error} onRetry={load} />;

  const s = data?.summary;
  const dm = data?.pricing?.digital_menu;
  const code = data?.admin?.referral_code;

  return (
    <div className="space-y-6 pb-10 animate-fade-in">
      <PageHeader
        title={ar ? 'أسعاري والمستحقات' : 'My Pricing & Balances'}
        description={ar ? 'تابع أرباحك، المستحقات عليك للشركة، الحد الأقصى للتفعيل اليدوي، وكشف حسابك الكامل.' : 'Track your profits, company dues, credit limit, and full ledger.'}
        icon={<Receipt className="w-5 h-5" />}
        actions={
          <button onClick={load} className="btn-ghost min-h-[38px] px-3 rounded-xl text-xs flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{ar ? 'تحديث' : 'Refresh'}</span>
          </button>
        }
      />

      {code && (
        <div className="p-4 rounded-2xl bg-brand-500/10 border border-brand-500/30 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-ink-100">{ar ? 'كود الموظف الخاص بك' : 'Your Staff Referral Code'}</p>
            <p className="text-2xs text-ink-400">{ar ? 'استخدمه عند تسجيل أي عميل جديد ليرتبط بحسابك وأرباحك تلقائياً.' : 'Use when registering new clients to link them to your account.'}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-3.5 py-2 rounded-xl bg-ink-950 border border-ink-700 font-mono text-sm font-bold text-brand-300">{code}</span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(code);
                setCopied(true);
                toast.success(ar ? 'تم نسخ الكود' : 'Code copied', code);
                setTimeout(() => setCopied(false), 1800);
              }}
              className="btn-primary min-h-[38px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{ar ? 'نسخ' : 'Copy'}</span>
            </button>
          </div>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {loading || !s ? Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />) : (
          <>
            <KPICard
              label={ar ? 'المستحق عليك للشركة' : 'Owed to Company'}
              value={s.owed_to_company}
              display={money(s.owed_to_company, 'EGP')}
              icon={<ArrowUpRight className="w-4 h-4" />}
              accent={s.is_credit_blocked ? 'danger' : s.owed_to_company > 0 ? 'warning' : 'success'}
            />
            <KPICard
              label={ar ? 'مستحق لك عند الشركة' : 'Owed to You'}
              value={s.owed_to_staff}
              display={money(s.owed_to_staff, 'EGP')}
              icon={<ArrowDownLeft className="w-4 h-4" />}
              accent="success"
            />
            <KPICard
              label={ar ? 'إجمالي أرباحك' : 'Total Profit'}
              value={s.total_staff_profit}
              display={money(s.total_staff_profit, 'EGP')}
              icon={<TrendingUp className="w-4 h-4" />}
              accent="success"
            />
            <KPICard
              label={ar ? 'الحد الأقصى المتبقي' : 'Remaining Credit Limit'}
              value={s.remaining_credit ?? 0}
              display={s.credit_limit > 0 ? `${money(s.remaining_credit ?? 0, 'EGP')} / ${money(s.credit_limit, 'EGP')}` : (ar ? 'مفتوح' : 'Unlimited')}
              icon={<ShieldCheck className="w-4 h-4" />}
              accent={s.is_credit_blocked ? 'danger' : 'default'}
            />
          </>
        )}
      </div>

      {/* Credit Limit Progress Bar */}
      {s && s.credit_limit > 0 && (
        <div className={`p-4 rounded-2xl border ${s.is_credit_blocked ? 'bg-danger-500/10 border-danger-500/40' : 'bg-ink-900/60 border-ink-800/80'}`}>
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-bold text-ink-100 flex items-center gap-2">
              {s.is_credit_blocked && <AlertTriangle className="w-4 h-4 text-danger-400" />}
              {ar ? 'استهلاك الحد الأقصى للمستحقات (Credit Limit)' : 'Credit Limit Usage'}
            </span>
            <span className="font-mono font-bold text-ink-200">
              {money(s.owed_to_company, 'EGP')} / {money(s.credit_limit, 'EGP')} ({s.credit_usage_pct}%)
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-ink-950 overflow-hidden border border-ink-800">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                s.credit_usage_pct >= 90 ? 'bg-danger-500' : s.credit_usage_pct >= 70 ? 'bg-amber-500' : 'bg-brand-500'
              }`}
              style={{ width: `${Math.min(100, s.credit_usage_pct)}%` }}
            />
          </div>
          {s.is_credit_blocked && (
            <p className="text-2xs text-danger-300 mt-2 font-semibold">
              {ar
                ? 'تم إيقاف التفعيل اليدوي مؤقتاً لوصولك للحد الأقصى — يرجى توريد المستحقات للإدارة لإعادة الفتح.'
                : 'Manual activations are paused until you settle your balance with management.'}
            </p>
          )}
        </div>
      )}

      {/* Pricing Table */}
      {dm && <PricingTableCard dm={dm} ar={ar} />}

      {/* Ledger */}
      <div className="card p-5 rounded-2xl border border-ink-800/80 bg-ink-900/50 space-y-3">
        <h3 className="text-sm font-bold text-ink-100">{ar ? 'كشف الحساب وسجل العمليات' : 'Account Ledger'}</h3>
        <LedgerTable entries={data?.ledger ?? []} ar={ar} />
      </div>
    </div>
  );
}

function OwnerStaffBillingView() {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [totals, setTotals] = useState({ owed_to_company: 0, owed_to_staff: 0, net_company_receivable: 0, total_sales_volume: 0, staff_count: 0 });
  const [staffRows, setStaffRows] = useState<StaffOverviewRow[]>([]);

  // Modals / Drawer
  const [pricingModal, setPricingModal] = useState<StaffOverviewRow | null>(null);
  const [pricingForm, setPricingForm] = useState({
    credit_limit: '5000',
    monthly_customer_price: '300',
    monthly_company_share: '150',
    yearly_offer_customer_price: '1000',
    yearly_offer_company_share: '500',
    yearly_regular_customer_price: '2000',
    yearly_regular_company_share: '1300',
    offer_active: true,
  });
  const [savingPricing, setSavingPricing] = useState(false);

  const [settleModal, setSettleModal] = useState<StaffOverviewRow | null>(null);
  const [settleForm, setSettleForm] = useState<{ direction: 'settlement_to_company' | 'payout_to_staff'; amount: string; note: string }>({
    direction: 'settlement_to_company',
    amount: '',
    note: '',
  });
  const [savingSettle, setSavingSettle] = useState(false);

  const [ledgerDrawer, setLedgerDrawer] = useState<{ staff: StaffOverviewRow; entries: LedgerEntry[]; loading: boolean } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.staffBilling.overview();
      if (res?.data) {
        setTotals(res.data.totals);
        setStaffRows(res.data.staff || []);
      }
    } catch (err) {
      setError(errorMessage(err, ar ? 'فشل تحميل حسابات الموظفين' : 'Failed to load staff billing'));
    } finally {
      setLoading(false);
    }
  }, [ar]);

  useEffect(() => { load(); }, [load]);

  const openPricingModal = (row: StaffOverviewRow) => {
    const dm = row.pricing.digital_menu;
    setPricingForm({
      credit_limit: String(row.summary.credit_limit ?? 5000),
      monthly_customer_price: String(dm.monthly_customer_price),
      monthly_company_share: String(dm.monthly_company_share),
      yearly_offer_customer_price: String(dm.yearly_offer_customer_price),
      yearly_offer_company_share: String(dm.yearly_offer_company_share),
      yearly_regular_customer_price: String(dm.yearly_regular_customer_price),
      yearly_regular_company_share: String(dm.yearly_regular_company_share),
      offer_active: dm.offer_active,
    });
    setPricingModal(row);
  };

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pricingModal) return;
    setSavingPricing(true);
    try {
      await api.staffBilling.updatePricing(pricingModal.id, {
        credit_limit: Number(pricingForm.credit_limit) || 0,
        digital_menu: {
          monthly_customer_price: Number(pricingForm.monthly_customer_price) || 0,
          monthly_company_share: Number(pricingForm.monthly_company_share) || 0,
          yearly_offer_customer_price: Number(pricingForm.yearly_offer_customer_price) || 0,
          yearly_offer_company_share: Number(pricingForm.yearly_offer_company_share) || 0,
          yearly_regular_customer_price: Number(pricingForm.yearly_regular_customer_price) || 0,
          yearly_regular_company_share: Number(pricingForm.yearly_regular_company_share) || 0,
          offer_active: pricingForm.offer_active,
        },
      });
      toast.success(ar ? 'تم تحديث أسعار الموظف والحد الأقصى' : 'Staff pricing updated', pricingModal.name);
      setPricingModal(null);
      load();
    } catch (err) {
      toast.error(ar ? 'فشل الحفظ' : 'Save failed', errorMessage(err, ''));
    } finally {
      setSavingPricing(false);
    }
  };

  const openSettleModal = (row: StaffOverviewRow) => {
    const defaultDir = row.summary.owed_to_staff > 0 ? 'payout_to_staff' : 'settlement_to_company';
    const defaultAmt = row.summary.owed_to_staff > 0 ? row.summary.owed_to_staff : row.summary.owed_to_company;
    setSettleForm({
      direction: defaultDir,
      amount: defaultAmt > 0 ? String(defaultAmt) : '',
      note: '',
    });
    setSettleModal(row);
  };

  const handleSaveSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleModal) return;
    const amt = Number(settleForm.amount);
    if (!amt || amt <= 0) return;
    setSavingSettle(true);
    try {
      await api.staffBilling.settle(settleModal.id, {
        direction: settleForm.direction,
        amount: amt,
        note: settleForm.note.trim() || undefined,
      });
      toast.success(ar ? 'تم تسجيل التسوية بنجاح' : 'Settlement recorded', `${settleModal.name} — ${money(amt, 'EGP')}`);
      setSettleModal(null);
      load();
    } catch (err) {
      toast.error(ar ? 'فشل تسجيل التسوية' : 'Settlement failed', errorMessage(err, ''));
    } finally {
      setSavingSettle(false);
    }
  };

  const openLedgerDrawer = async (row: StaffOverviewRow) => {
    setLedgerDrawer({ staff: row, entries: [], loading: true });
    try {
      const res = await api.staffBilling.show(row.id);
      setLedgerDrawer({ staff: row, entries: res?.data?.ledger ?? [], loading: false });
    } catch (err) {
      toast.error(ar ? 'فشل تحميل كشف الحساب' : 'Failed to load ledger', errorMessage(err, ''));
      setLedgerDrawer(null);
    }
  };

  if (error && staffRows.length === 0) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-6 pb-10 animate-fade-in">
      <PageHeader
        title={ar ? 'حسابات وأسعار ومستحقات الموظفين' : 'Staff Pricing, Credit Limits & Balances'}
        description={ar ? 'تحكم كامل في أسعار الجملة لكل موظف، الحد الأقصى للمستحقات، ومتابعة وتصفية الحسابات.' : 'Manage wholesale rates, credit limits, and settlements for every staff member.'}
        icon={<Receipt className="w-5 h-5" />}
        actions={
          <button onClick={load} className="btn-ghost min-h-[38px] px-3 rounded-xl text-xs flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{ar ? 'تحديث' : 'Refresh'}</span>
          </button>
        }
      />

      {/* Owner Totals */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {loading ? Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />) : (
          <>
            <KPICard
              label={ar ? 'إجمالي المستحق للشركة عند الموظفين' : 'Total Owed to Company'}
              value={totals.owed_to_company}
              display={money(totals.owed_to_company, 'EGP')}
              icon={<Wallet className="w-4 h-4" />}
              accent="warning"
            />
            <KPICard
              label={ar ? 'إجمالي المستحق للموظفين' : 'Total Owed to Staff'}
              value={totals.owed_to_staff}
              display={money(totals.owed_to_staff, 'EGP')}
              icon={<ArrowDownLeft className="w-4 h-4" />}
              accent="default"
            />
            <KPICard
              label={ar ? 'صافي المستحق للشركة' : 'Net Company Receivable'}
              value={totals.net_company_receivable}
              display={money(totals.net_company_receivable, 'EGP')}
              icon={<CheckCircle2 className="w-4 h-4" />}
              accent="success"
            />
            <KPICard
              label={ar ? 'إجمالي مبيعات الموظفين' : 'Total Staff Sales'}
              value={totals.total_sales_volume}
              display={money(totals.total_sales_volume, 'EGP')}
              icon={<TrendingUp className="w-4 h-4" />}
            />
          </>
        )}
      </div>

      {/* Staff List */}
      <div className="space-y-4">
        {staffRows.map((row) => {
          const s = row.summary;
          const dm = row.pricing.digital_menu;
          return (
            <div key={row.id} className="card p-5 rounded-2xl border border-ink-800/80 bg-ink-900/50 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-ink-100">{row.name}</h3>
                    {row.referral_code && (
                      <span className="px-2 py-0.5 rounded-md bg-brand-500/10 border border-brand-500/30 font-mono text-3xs font-bold text-brand-300">
                        {row.referral_code}
                      </span>
                    )}
                    {s.is_credit_blocked && (
                      <span className="badge bg-danger-500/15 text-danger-300 border border-danger-500/30 text-3xs">
                        {ar ? 'وصل للحد الأقصى' : 'Credit Limit Reached'}
                      </span>
                    )}
                  </div>
                  <p className="text-2xs text-ink-400">
                    {row.email} · {ar ? `المطاعم: ${row.assigned_restaurants_count}` : `Restaurants: ${row.assigned_restaurants_count}`} · {ar ? `التفعيلات: ${s.activations_count}` : `Activations: ${s.activations_count}`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openPricingModal(row)}
                    className="btn-ghost min-h-[36px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 border border-ink-750"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-brand-400" />
                    <span>{ar ? 'الأسعار والحد الأقصى' : 'Pricing & Limit'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openSettleModal(row)}
                    className="btn-primary min-h-[36px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    <span>{ar ? 'تسجيل توريد / تسوية' : 'Record Settlement'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openLedgerDrawer(row)}
                    className="btn-ghost min-h-[36px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 border border-ink-750"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{ar ? 'كشف الحساب' : 'Ledger'}</span>
                  </button>
                </div>
              </div>

              {/* Financial Strip */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3 pt-3 border-t border-ink-800/70">
                <div className="p-3 rounded-xl bg-ink-950/70 border border-ink-800/80">
                  <p className="text-3xs text-ink-400">{ar ? 'مستحق للشركة عليه' : 'Owed to Company'}</p>
                  <p className="text-sm font-bold font-mono text-amber-300 mt-0.5">{money(s.owed_to_company, 'EGP')}</p>
                </div>
                <div className="p-3 rounded-xl bg-ink-950/70 border border-ink-800/80">
                  <p className="text-3xs text-ink-400">{ar ? 'الحد الأقصى' : 'Credit Limit'}</p>
                  <p className="text-sm font-bold font-mono text-ink-100 mt-0.5">
                    {s.credit_limit > 0 ? money(s.credit_limit, 'EGP') : (ar ? 'مفتوح' : 'Unlimited')}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-ink-950/70 border border-ink-800/80">
                  <p className="text-3xs text-ink-400">{ar ? 'شهري (شركة / عميل)' : 'Monthly (Co / Cust)'}</p>
                  <p className="text-xs font-bold font-mono text-ink-200 mt-1">
                    {dm.monthly_company_share} / {dm.monthly_customer_price}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-ink-950/70 border border-ink-800/80">
                  <p className="text-3xs text-ink-400">{ar ? 'سنوي عرض (شركة / عميل)' : 'Yearly Offer'}</p>
                  <p className="text-xs font-bold font-mono text-emerald-300 mt-1">
                    {dm.yearly_offer_company_share} / {dm.yearly_offer_customer_price}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-ink-950/70 border border-ink-800/80">
                  <p className="text-3xs text-ink-400">{ar ? 'سنوي عادي (شركة / عميل)' : 'Yearly Regular'}</p>
                  <p className="text-xs font-bold font-mono text-ink-200 mt-1">
                    {dm.yearly_regular_company_share} / {dm.yearly_regular_customer_price}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Pricing & Credit Limit Modal */}
      {pricingModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-ink-900 border border-ink-800 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-ink-800">
              <h3 className="text-sm font-bold text-ink-100">
                {ar ? `أسعار وحدود الموظف: ${pricingModal.name}` : `Pricing & Limit: ${pricingModal.name}`}
              </h3>
              <button onClick={() => setPricingModal(null)} className="text-ink-400 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSavePricing} className="space-y-4">
              <div>
                <label className="block text-2xs font-semibold text-ink-300 mb-1">
                  {ar ? 'الحد الأقصى للمستحقات (ج.م) — اكتب 0 ليكون مفتوح' : 'Credit Limit (EGP) — 0 for unlimited'}
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={pricingForm.credit_limit}
                  onChange={e => setPricingForm({ ...pricingForm, credit_limit: e.target.value })}
                  className="input w-full min-h-[40px] rounded-xl text-xs font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-2xs font-semibold text-ink-300 mb-1">{ar ? 'شهري — سعر العميل' : 'Monthly Client Price'}</label>
                  <input type="number" min={0} value={pricingForm.monthly_customer_price} onChange={e => setPricingForm({ ...pricingForm, monthly_customer_price: e.target.value })} className="input w-full min-h-[40px] rounded-xl text-xs font-mono" />
                </div>
                <div>
                  <label className="block text-2xs font-semibold text-amber-300 mb-1">{ar ? 'شهري — حصة الشركة' : 'Monthly Company Share'}</label>
                  <input type="number" min={0} value={pricingForm.monthly_company_share} onChange={e => setPricingForm({ ...pricingForm, monthly_company_share: e.target.value })} className="input w-full min-h-[40px] rounded-xl text-xs font-mono" />
                </div>

                <div>
                  <label className="block text-2xs font-semibold text-ink-300 mb-1">{ar ? 'سنوي عرض — سعر العميل' : 'Yearly Offer Client'}</label>
                  <input type="number" min={0} value={pricingForm.yearly_offer_customer_price} onChange={e => setPricingForm({ ...pricingForm, yearly_offer_customer_price: e.target.value })} className="input w-full min-h-[40px] rounded-xl text-xs font-mono" />
                </div>
                <div>
                  <label className="block text-2xs font-semibold text-amber-300 mb-1">{ar ? 'سنوي عرض — حصة الشركة' : 'Yearly Offer Company'}</label>
                  <input type="number" min={0} value={pricingForm.yearly_offer_company_share} onChange={e => setPricingForm({ ...pricingForm, yearly_offer_company_share: e.target.value })} className="input w-full min-h-[40px] rounded-xl text-xs font-mono" />
                </div>

                <div>
                  <label className="block text-2xs font-semibold text-ink-300 mb-1">{ar ? 'سنوي عادي — سعر العميل' : 'Yearly Regular Client'}</label>
                  <input type="number" min={0} value={pricingForm.yearly_regular_customer_price} onChange={e => setPricingForm({ ...pricingForm, yearly_regular_customer_price: e.target.value })} className="input w-full min-h-[40px] rounded-xl text-xs font-mono" />
                </div>
                <div>
                  <label className="block text-2xs font-semibold text-amber-300 mb-1">{ar ? 'سنوي عادي — حصة الشركة' : 'Yearly Regular Company'}</label>
                  <input type="number" min={0} value={pricingForm.yearly_regular_company_share} onChange={e => setPricingForm({ ...pricingForm, yearly_regular_company_share: e.target.value })} className="input w-full min-h-[40px] rounded-xl text-xs font-mono" />
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-ink-950/70 border border-ink-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pricingForm.offer_active}
                  onChange={e => setPricingForm({ ...pricingForm, offer_active: e.target.checked })}
                  className="rounded border-ink-600"
                />
                <span className="text-xs font-semibold text-ink-200">
                  {ar ? 'وضع العرض السنوي نشط حالياً لهذا الموظف' : 'Yearly offer pricing currently active'}
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPricingModal(null)} className="btn-ghost px-4 min-h-[40px] rounded-xl text-xs">
                  {ar ? 'إلغاء' : 'Cancel'}
                </button>
                <button type="submit" disabled={savingPricing} className="btn-primary px-5 min-h-[40px] rounded-xl text-xs font-bold">
                  {savingPricing ? (ar ? 'جاري الحفظ...' : 'Saving...') : (ar ? 'حفظ الأسعار' : 'Save Pricing')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Settlement Modal */}
      {settleModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-ink-900 border border-ink-800 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-ink-800">
              <h3 className="text-sm font-bold text-ink-100">
                {ar ? `تسوية حساب: ${settleModal.name}` : `Settle Account: ${settleModal.name}`}
              </h3>
              <button onClick={() => setSettleModal(null)} className="text-ink-400 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSaveSettle} className="space-y-4">
              <div>
                <label className="block text-2xs font-semibold text-ink-300 mb-1">{ar ? 'نوع التسوية' : 'Settlement Direction'}</label>
                <select
                  value={settleForm.direction}
                  onChange={e => setSettleForm({ ...settleForm, direction: e.target.value as 'settlement_to_company' | 'payout_to_staff' })}
                  className="input w-full min-h-[40px] rounded-xl text-xs bg-ink-950"
                >
                  <option value="settlement_to_company">{ar ? 'الموظف ورّد مبلغ للشركة (يقلل المستحق عليه)' : 'Staff remitted to company'}</option>
                  <option value="payout_to_staff">{ar ? 'الشركة صرفت ربح للموظف (يقلل المستحق له)' : 'Company paid out to staff'}</option>
                </select>
              </div>
              <div>
                <label className="block text-2xs font-semibold text-ink-300 mb-1">{ar ? 'المبلغ (ج.م)' : 'Amount (EGP)'}</label>
                <input
                  type="number"
                  required
                  min={1}
                  step="any"
                  value={settleForm.amount}
                  onChange={e => setSettleForm({ ...settleForm, amount: e.target.value })}
                  className="input w-full min-h-[40px] rounded-xl text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-2xs font-semibold text-ink-300 mb-1">{ar ? 'ملاحظة (مثل: تحويل إنستاباي / فودافون كاش)' : 'Note'}</label>
                <input
                  type="text"
                  value={settleForm.note}
                  onChange={e => setSettleForm({ ...settleForm, note: e.target.value })}
                  placeholder={ar ? 'رقم العملية أو طريقة التحويل...' : 'Transfer reference...'}
                  className="input w-full min-h-[40px] rounded-xl text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setSettleModal(null)} className="btn-ghost px-4 min-h-[40px] rounded-xl text-xs">
                  {ar ? 'إلغاء' : 'Cancel'}
                </button>
                <button type="submit" disabled={savingSettle} className="btn-primary px-5 min-h-[40px] rounded-xl text-xs font-bold">
                  {savingSettle ? (ar ? 'جاري التسجيل...' : 'Recording...') : (ar ? 'تأكيد التسوية' : 'Confirm Settlement')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Full Ledger Drawer */}
      <Drawer
        open={!!ledgerDrawer}
        onClose={() => setLedgerDrawer(null)}
        title={ledgerDrawer ? (ar ? `كشف حساب: ${ledgerDrawer.staff.name}` : `Ledger: ${ledgerDrawer.staff.name}`) : ''}
        subtitle={ledgerDrawer?.staff.email}
      >
        {ledgerDrawer?.loading ? (
          <div className="py-12 text-center text-xs text-ink-400">{ar ? 'جاري التحميل...' : 'Loading...'}</div>
        ) : ledgerDrawer ? (
          <div className="space-y-4">
            <PricingTableCard dm={ledgerDrawer.staff.pricing.digital_menu} ar={ar} />
            <LedgerTable entries={ledgerDrawer.entries} ar={ar} />
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
