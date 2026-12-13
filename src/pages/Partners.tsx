import { useState, useEffect, useCallback } from 'react';
import {
  Handshake, Plus, Search, Copy, Lock, Unlock, Wallet, Eye, Edit3,
  RefreshCw, ShieldAlert, CheckCircle2, Users, ArrowUpRight, ArrowDownLeft,
} from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import type {
  PartnerItem, PartnerSummary, PartnerDetail, PartnerRate, Product,
} from '@/lib/types';
import { KPICard } from '@/components/KPICard';
import { Modal } from '@/components/Modal';
import { Drawer } from '@/components/Drawer';
import { StatusBadge } from '@/components/Badge';
import { EmptyState } from '@/components/EmptyState';
import { useLocale } from '@/context/LocaleContext';
import { useToast } from '@/context/ToastContext';

const PRODUCTS: { id: Product; labelAr: string; labelEn: string }[] = [
  { id: 'digital_menu', labelAr: 'المنيو الرقمي', labelEn: 'Digital Menu' },
  { id: 'cv_maker', labelAr: 'صانع السيرة الذاتية', labelEn: 'CV Maker' },
  { id: 'dawaty', labelAr: 'دعوتي', labelEn: 'Dawaty' },
  { id: 'qr_me', labelAr: 'كيو آر مي', labelEn: 'QR Me' },
  { id: 'local_store', labelAr: 'متجر البراندات', labelEn: 'Local Store' },
];

const SETTLEMENT_DAYS = [
  { id: 'saturday', ar: 'السبت', en: 'Saturday' },
  { id: 'sunday', ar: 'الأحد', en: 'Sunday' },
  { id: 'monday', ar: 'الإثنين', en: 'Monday' },
  { id: 'tuesday', ar: 'الثلاثاء', en: 'Tuesday' },
  { id: 'wednesday', ar: 'الأربعاء', en: 'Wednesday' },
  { id: 'thursday', ar: 'الخميس', en: 'Thursday' },
  { id: 'friday', ar: 'الجمعة', en: 'Friday' },
];

function defaultRates(): PartnerRate[] {
  return [
    { product: 'digital_menu', commission_type: 'percentage', commission_value: 50, renewal_commission_value: null, is_enabled: true },
    { product: 'cv_maker', commission_type: 'percentage', commission_value: 30, renewal_commission_value: null, is_enabled: true },
    { product: 'dawaty', commission_type: 'percentage', commission_value: 30, renewal_commission_value: null, is_enabled: true },
    { product: 'qr_me', commission_type: 'percentage', commission_value: 30, renewal_commission_value: null, is_enabled: true },
    { product: 'local_store', commission_type: 'percentage', commission_value: 30, renewal_commission_value: null, is_enabled: true },
  ];
}

function mergeRates(existing?: PartnerRate[]): PartnerRate[] {
  const map = new Map<Product, PartnerRate>();
  for (const r of defaultRates()) map.set(r.product, { ...r, is_enabled: false });
  if (existing && existing.length > 0) {
    for (const r of existing) map.set(r.product, { ...r });
  } else {
    for (const r of defaultRates()) map.set(r.product, { ...r });
  }
  return PRODUCTS.map(p => map.get(p.id)!);
}

function formatMoney(v: number | string | undefined): string {
  const n = Number(v || 0);
  return `${n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} EGP`;
}

export function Partners() {
  const { t, locale } = useLocale();
  const toast = useToast();

  const [partners, setPartners] = useState<PartnerItem[]>([]);
  const [summary, setSummary] = useState<PartnerSummary>({
    total_partners: 0,
    active_partners: 0,
    locked_partners: 0,
    total_owed_to_partners: 0,
    total_owed_by_partners: 0,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');

  // Create / Edit Modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PartnerItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [creditLimit, setCreditLimit] = useState('1000');
  const [settlementDay, setSettlementDay] = useState('thursday');
  const [canManualActivate, setCanManualActivate] = useState(true);
  const [discountPercent, setDiscountPercent] = useState('0');
  const [discountBearer, setDiscountBearer] = useState<'company' | 'shared'>('company');
  const [statusVal, setStatusVal] = useState<'active' | 'suspended'>('active');
  const [notes, setNotes] = useState('');
  const [rates, setRates] = useState<PartnerRate[]>(defaultRates());

  // Detail Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<PartnerDetail | null>(null);
  const [detailTab, setDetailTab] = useState<'ledger' | 'customers' | 'audit' | 'rates'>('ledger');

  // Settlement Modal state
  const [settleTarget, setSettleTarget] = useState<PartnerItem | null>(null);
  const [settleKind, setSettleKind] = useState<'payout' | 'collection'>('payout');
  const [settleAmount, setSettleAmount] = useState('');
  const [settleNote, setSettleNote] = useState('');
  const [settleReceipt, setSettleReceipt] = useState('');
  const [settling, setSettling] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.partners.list({
        search: search.trim() || undefined,
        status: statusFilter || undefined,
      });
      setPartners(res.data || []);
      if (res.summary) setSummary(res.summary);
    } catch (err) {
      toast.error(t('common.error'), errorMessage(err, t('common.load_failed')));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, toast, t]);

  useEffect(() => {
    const timer = setTimeout(() => { load(); }, 180);
    return () => clearTimeout(timer);
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setEmail('');
    setPassword('');
    setPhone('');
    setReferralCode('');
    setCreditLimit('1000');
    setSettlementDay('thursday');
    setCanManualActivate(true);
    setDiscountPercent('0');
    setDiscountBearer('company');
    setStatusVal('active');
    setNotes('');
    setRates(defaultRates());
    setFormOpen(true);
  };

  const openEdit = (p: PartnerItem) => {
    setEditing(p);
    setName(p.name);
    setEmail(p.email);
    setPassword('');
    setPhone(p.phone || '');
    setReferralCode(p.referral_code);
    setCreditLimit(String(p.credit_limit));
    setSettlementDay(p.settlement_day || 'thursday');
    setCanManualActivate(p.can_manual_activate);
    setDiscountPercent(String(p.discount_percent || 0));
    setDiscountBearer(p.discount_bearer || 'company');
    setStatusVal(p.status);
    setNotes(p.notes || '');
    setRates(mergeRates(p.rates));
    setFormOpen(true);
  };

  const openDetail = async (id: number) => {
    setDrawerOpen(true);
    setDetailTab('ledger');
    setDetailLoading(true);
    try {
      const res = await api.partners.detail(id);
      setDetail(res.data);
    } catch (err) {
      toast.error(t('common.error'), errorMessage(err, t('common.load_failed')));
      setDrawerOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const openSettle = (p: PartnerItem) => {
    setSettleTarget(p);
    setSettleKind(p.net_balance < 0 ? 'collection' : 'payout');
    setSettleAmount(p.net_balance !== 0 ? String(Math.abs(p.net_balance)) : '');
    setSettleNote('');
    setSettleReceipt('');
  };

  const handleSavePartner = async () => {
    if (!name.trim() || !email.trim() || (!editing && password.length < 8)) {
      toast.error(t('common.error'), locale === 'ar' ? 'يرجى استكمال الاسم والبريد وكلمة المرور (8 أحرف على الأقل).' : 'Name, email and password (8+ chars) are required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        email: email.trim(),
        ...(password ? { password } : {}),
        phone: phone.trim() || undefined,
        referral_code: referralCode.trim() || undefined,
        credit_limit: Number(creditLimit) || 0,
        settlement_day: settlementDay,
        can_manual_activate: canManualActivate,
        discount_percent: Number(discountPercent) || 0,
        discount_bearer: discountBearer,
        status: statusVal,
        notes: notes.trim() || undefined,
        rates: rates.map(r => ({
          product: r.product,
          commission_type: r.commission_type,
          commission_value: Number(r.commission_value) || 0,
          renewal_commission_value: r.renewal_commission_value !== null && r.renewal_commission_value !== undefined && String(r.renewal_commission_value) !== ''
            ? Number(r.renewal_commission_value)
            : null,
          is_enabled: r.is_enabled,
        })),
      };

      if (editing) {
        await api.partners.update(editing.id, payload);
        toast.success(t('common.save'), locale === 'ar' ? 'تم تحديث بيانات الشريك.' : 'Partner updated.');
      } else {
        await api.partners.create({ ...payload, password });
        toast.success(t('partners.add'), locale === 'ar' ? 'تم إنشاء حساب الشريك بنجاح.' : 'Partner created.');
      }
      setFormOpen(false);
      await load();
      if (detail && editing && detail.id === editing.id) {
        openDetail(editing.id);
      }
    } catch (err) {
      toast.error(t('common.error'), errorMessage(err, t('common.action_failed')));
    } finally {
      setSaving(false);
    }
  };

  const handleSettle = async () => {
    if (!settleTarget) return;
    const amt = Number(settleAmount);
    if (!amt || amt <= 0) {
      toast.error(t('common.error'), locale === 'ar' ? 'أدخل مبلغاً صحيحاً أكبر من صفر.' : 'Enter a valid amount greater than 0.');
      return;
    }
    setSettling(true);
    try {
      await api.partners.settlement(settleTarget.id, {
        kind: settleKind,
        amount: amt,
        note: settleNote.trim() || undefined,
        receipt_url: settleReceipt.trim() || undefined,
      });
      toast.success(t('partners.settle'), locale === 'ar' ? 'تم تسجيل التسوية في دفتر الحساب.' : 'Settlement recorded in ledger.');
      const targetId = settleTarget.id;
      setSettleTarget(null);
      await load();
      if (detail && detail.id === targetId) openDetail(targetId);
    } catch (err) {
      toast.error(t('common.error'), errorMessage(err, t('common.action_failed')));
    } finally {
      setSettling(false);
    }
  };

  const handleToggleLock = async (p: PartnerItem) => {
    try {
      await api.partners.toggleLock(p.id, !p.activation_locked);
      toast.success(
        !p.activation_locked ? t('partners.lock') : t('partners.unlock'),
        locale === 'ar' ? 'تم تحديث حالة قفل التفعيل.' : 'Activation lock status updated.'
      );
      await load();
      if (detail && detail.id === p.id) openDetail(p.id);
    } catch (err) {
      toast.error(t('common.error'), errorMessage(err, t('common.action_failed')));
    }
  };

  const copyText = (value: string) => {
    navigator.clipboard?.writeText(value);
    toast.success(t('common.copied'), value);
  };

  const dayLabel = (day: string) => {
    const found = SETTLEMENT_DAYS.find(d => d.id === day);
    return found ? (locale === 'ar' ? found.ar : found.en) : day;
  };

  const updateRate = (product: Product, patch: Partial<PartnerRate>) => {
    setRates(prev => prev.map(r => (r.product === product ? { ...r, ...patch } : r)));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-ink-50 flex items-center gap-2.5">
            <Handshake className="w-5 h-5 text-brand-400" />
            {t('partners.title')}
          </h1>
          <p className="text-sm text-ink-400 mt-1">{t('partners.subtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={load} className="btn-ghost" title={t('common.refresh')}>
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button onClick={openCreate} className="btn-primary flex items-center gap-2">
            <Plus className="w-4 h-4" />
            {t('partners.add')}
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KPICard
          label={t('partners.total_partners')}
          value={summary.active_partners}
          icon={<Users className="w-4 h-4" />}
        />
        <KPICard
          label={t('partners.owed_to_partners')}
          value={summary.total_owed_to_partners}
          format="egp"
          accent="success"
          icon={<ArrowUpRight className="w-4 h-4" />}
        />
        <KPICard
          label={t('partners.owed_by_partners')}
          value={summary.total_owed_by_partners}
          format="egp"
          accent={summary.total_owed_by_partners > 0 ? 'danger' : 'default'}
          icon={<ArrowDownLeft className="w-4 h-4" />}
        />
        <KPICard
          label={t('partners.locked_count')}
          value={summary.locked_partners}
          accent={summary.locked_partners > 0 ? 'warning' : 'default'}
          icon={<Lock className="w-4 h-4" />}
        />
      </div>

      {/* Filters */}
      <div className="card p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-ink-400 absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={t('common.search_placeholder')}
            className="input ps-9 w-full"
          />
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {(['', 'active', 'locked', 'suspended'] as const).map(st => (
            <button
              key={st || 'all'}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                statusFilter === st
                  ? 'bg-brand-500/20 text-brand-300 border border-brand-500/40'
                  : 'bg-ink-800/60 text-ink-300 hover:bg-ink-800 border border-transparent'
              }`}
            >
              {st === '' ? t('common.all') : st === 'locked' ? t('partners.locked') : t(`status.${st}`)}
            </button>
          ))}
        </div>
      </div>

      {/* Partners Table */}
      <div className="card overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-ink-400">{t('common.loading')}</div>
        ) : partners.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<Handshake className="w-5 h-5" />}
              title={t('partners.title')}
              message={t('common.no_data')}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-ink-900/70 border-b border-ink-800 text-xs text-ink-400">
                <tr>
                  <th className="text-start px-4 py-3 font-semibold">{locale === 'ar' ? 'الشريك' : 'Partner'}</th>
                  <th className="text-start px-4 py-3 font-semibold">{t('partners.referral_code')}</th>
                  <th className="text-start px-4 py-3 font-semibold">{t('partners.net_balance')}</th>
                  <th className="text-start px-4 py-3 font-semibold">{t('partners.credit_limit')}</th>
                  <th className="text-start px-4 py-3 font-semibold">{t('partners.settlement_day')}</th>
                  <th className="text-start px-4 py-3 font-semibold">{t('partners.tab_customers')}</th>
                  <th className="text-start px-4 py-3 font-semibold">{t('common.status')}</th>
                  <th className="text-end px-4 py-3 font-semibold">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800/70">
                {partners.map(p => {
                  const netColor = p.net_balance > 0
                    ? 'text-success-400'
                    : p.net_balance < 0
                    ? 'text-danger-400'
                    : 'text-ink-300';
                  const netLabel = p.net_balance > 0
                    ? t('partners.company_owes')
                    : p.net_balance < 0
                    ? t('partners.partner_owes')
                    : t('partners.settled');
                  return (
                    <tr key={p.id} className="hover:bg-ink-800/30 transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-ink-100">{p.name}</div>
                        <div className="text-xs text-ink-400" dir="ltr">{p.email}</div>
                        {p.phone && <div className="text-2xs text-ink-500" dir="ltr">{p.phone}</div>}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => copyText(p.referral_code)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-ink-800 text-brand-300 font-mono text-xs hover:bg-ink-700"
                          title={t('common.copy')}
                        >
                          <span>{p.referral_code}</span>
                          <Copy className="w-3 h-3" />
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <div className={`font-bold ${netColor}`} dir="ltr">
                          {p.net_balance > 0 ? '+' : ''}{formatMoney(p.net_balance)}
                        </div>
                        <div className="text-2xs text-ink-400">{netLabel}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-xs text-ink-200" dir="ltr">
                          {formatMoney(p.current_debt)} / {formatMoney(p.credit_limit)}
                        </div>
                        <div className="w-24 h-1.5 rounded-full bg-ink-800 mt-1 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${p.current_debt >= p.credit_limit && p.credit_limit > 0 ? 'bg-danger-500' : 'bg-brand-500'}`}
                            style={{ width: `${Math.min(100, p.credit_limit > 0 ? (p.current_debt / p.credit_limit) * 100 : 0)}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-300">{dayLabel(p.settlement_day)}</td>
                      <td className="px-4 py-3 text-xs font-semibold text-ink-200">{p.referred_restaurants_count}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1 items-start">
                          <StatusBadge status={p.status} />
                          {p.activation_locked && (
                            <span className="badge bg-danger-500/15 text-danger-400 border border-danger-500/30">
                              <Lock className="w-3 h-3" /> {t('partners.locked')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openDetail(p.id)} className="btn-ghost p-1.5" title={t('common.view')}>
                            <Eye className="w-4 h-4" />
                          </button>
                          <button onClick={() => openEdit(p)} className="btn-ghost p-1.5" title={t('common.edit')}>
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button onClick={() => openSettle(p)} className="btn-ghost p-1.5 text-success-400" title={t('partners.settle')}>
                            <Wallet className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleToggleLock(p)}
                            className={`btn-ghost p-1.5 ${p.activation_locked ? 'text-warning-400' : 'text-ink-400'}`}
                            title={p.activation_locked ? t('partners.unlock') : t('partners.lock')}
                          >
                            {p.activation_locked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Partner Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t('partners.edit') : t('partners.add')}
        size="lg"
        footer={
          <>
            <button onClick={() => setFormOpen(false)} className="btn-ghost">{t('common.cancel')}</button>
            <button onClick={handleSavePartner} disabled={saving} className="btn-primary">
              {saving ? t('common.saving') : t('common.save')}
            </button>
          </>
        }
      >
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-ink-300 block mb-1">{locale === 'ar' ? 'اسم الشريك *' : 'Partner Name *'}</label>
              <input value={name} onChange={e => setName(e.target.value)} className="input w-full" />
            </div>
            <div>
              <label className="text-xs text-ink-300 block mb-1">{t('login.email')} *</label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} className="input w-full" dir="ltr" />
            </div>
            <div>
              <label className="text-xs text-ink-300 block mb-1">
                {t('login.password')} {editing ? '' : '*'}
              </label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder={editing ? t('partners.password_hint') : '••••••••'}
                className="input w-full"
                dir="ltr"
              />
            </div>
            <div>
              <label className="text-xs text-ink-300 block mb-1">{locale === 'ar' ? 'رقم الهاتف' : 'Phone'}</label>
              <input value={phone} onChange={e => setPhone(e.target.value)} className="input w-full" dir="ltr" />
            </div>
            <div>
              <label className="text-xs text-ink-300 block mb-1">{t('partners.referral_code')}</label>
              <input
                value={referralCode}
                onChange={e => setReferralCode(e.target.value.toUpperCase())}
                placeholder={locale === 'ar' ? 'توليد تلقائي إن تُرك فارغاً' : 'Auto-generated if empty'}
                className="input w-full font-mono"
                dir="ltr"
              />
            </div>
            <div>
              <label className="text-xs text-ink-300 block mb-1">{t('partners.credit_limit')} (EGP)</label>
              <input type="number" min="0" value={creditLimit} onChange={e => setCreditLimit(e.target.value)} className="input w-full" dir="ltr" />
            </div>
            <div>
              <label className="text-xs text-ink-300 block mb-1">{t('partners.settlement_day')}</label>
              <select value={settlementDay} onChange={e => setSettlementDay(e.target.value)} className="input w-full">
                {SETTLEMENT_DAYS.map(d => (
                  <option key={d.id} value={d.id}>{locale === 'ar' ? d.ar : d.en}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-ink-300 block mb-1">{t('common.status')}</label>
              <select value={statusVal} onChange={e => setStatusVal(e.target.value as 'active' | 'suspended')} className="input w-full">
                <option value="active">{t('status.active')}</option>
                <option value="suspended">{t('status.suspended')}</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-ink-300 block mb-1">{t('partners.discount_percent')}</label>
              <input type="number" min="0" max="100" value={discountPercent} onChange={e => setDiscountPercent(e.target.value)} className="input w-full" dir="ltr" />
            </div>
            <div>
              <label className="text-xs text-ink-300 block mb-1">{t('partners.discount_bearer')}</label>
              <select value={discountBearer} onChange={e => setDiscountBearer(e.target.value as 'company' | 'shared')} className="input w-full">
                <option value="company">{t('partners.bearer_company')}</option>
                <option value="shared">{t('partners.bearer_shared')}</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-ink-200 cursor-pointer">
            <input
              type="checkbox"
              checked={canManualActivate}
              onChange={e => setCanManualActivate(e.target.checked)}
              className="rounded border-ink-600 bg-ink-900 text-brand-500"
            />
            <span>{t('partners.manual_activation')}</span>
          </label>

          {/* Per-product commission rules */}
          <div className="border border-ink-800 rounded-xl p-3.5 space-y-3 bg-ink-950/40">
            <h4 className="text-xs font-bold text-ink-200">{t('partners.rates')}</h4>
            <div className="space-y-2.5">
              {rates.map(rate => {
                const prod = PRODUCTS.find(p => p.id === rate.product);
                return (
                  <div key={rate.product} className="grid grid-cols-12 gap-2 items-center bg-ink-900/60 p-2.5 rounded-lg border border-ink-800/70">
                    <label className="col-span-12 sm:col-span-3 flex items-center gap-2 text-xs font-semibold text-ink-100 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rate.is_enabled}
                        onChange={e => updateRate(rate.product, { is_enabled: e.target.checked })}
                      />
                      <span>{locale === 'ar' ? prod?.labelAr : prod?.labelEn}</span>
                    </label>
                    <select
                      value={rate.commission_type}
                      disabled={!rate.is_enabled}
                      onChange={e => updateRate(rate.product, { commission_type: e.target.value as 'percentage' | 'fixed' })}
                      className="input col-span-4 sm:col-span-3 text-xs py-1.5"
                    >
                      <option value="percentage">{t('partners.percentage')}</option>
                      <option value="fixed">{t('partners.fixed')}</option>
                    </select>
                    <input
                      type="number"
                      min="0"
                      disabled={!rate.is_enabled}
                      value={rate.commission_value}
                      onChange={e => updateRate(rate.product, { commission_value: Number(e.target.value) })}
                      placeholder={t('partners.first_sale')}
                      title={t('partners.first_sale')}
                      className="input col-span-4 sm:col-span-3 text-xs py-1.5"
                      dir="ltr"
                    />
                    <input
                      type="number"
                      min="0"
                      disabled={!rate.is_enabled}
                      value={rate.renewal_commission_value ?? ''}
                      onChange={e => updateRate(rate.product, { renewal_commission_value: e.target.value === '' ? null : Number(e.target.value) })}
                      placeholder={t('partners.renewal')}
                      title={t('partners.renewal')}
                      className="input col-span-4 sm:col-span-3 text-xs py-1.5"
                      dir="ltr"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-xs text-ink-300 block mb-1">{t('partners.note')}</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} className="input w-full" />
          </div>
        </div>
      </Modal>

      {/* Settlement Modal */}
      <Modal
        open={Boolean(settleTarget)}
        onClose={() => setSettleTarget(null)}
        title={t('partners.settle')}
        description={settleTarget ? `${settleTarget.name} · ${formatMoney(settleTarget.net_balance)}` : undefined}
        footer={
          <>
            <button onClick={() => setSettleTarget(null)} className="btn-ghost">{t('common.cancel')}</button>
            <button onClick={handleSettle} disabled={settling} className="btn-primary">
              {settling ? t('common.saving') : t('common.confirm')}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="text-xs text-ink-300 block mb-1">{t('partners.rate_type')}</label>
            <select value={settleKind} onChange={e => setSettleKind(e.target.value as 'payout' | 'collection')} className="input w-full">
              <option value="payout">{t('partners.payout')}</option>
              <option value="collection">{t('partners.collection')}</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-ink-300 block mb-1">{t('pay.amount')} (EGP)</label>
            <input type="number" min="0.01" step="0.01" value={settleAmount} onChange={e => setSettleAmount(e.target.value)} className="input w-full" dir="ltr" />
          </div>
          <div>
            <label className="text-xs text-ink-300 block mb-1">{t('partners.receipt_url')}</label>
            <input value={settleReceipt} onChange={e => setSettleReceipt(e.target.value)} className="input w-full" dir="ltr" />
          </div>
          <div>
            <label className="text-xs text-ink-300 block mb-1">{t('partners.note')}</label>
            <input value={settleNote} onChange={e => setSettleNote(e.target.value)} className="input w-full" />
          </div>
        </div>
      </Modal>

      {/* Detail Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={detail?.name || t('common.loading')}
        subtitle={detail ? `${detail.referral_code} · ${detail.email}` : undefined}
        width="lg"
      >
        {detailLoading || !detail ? (
          <div className="py-12 text-center text-sm text-ink-400">{t('common.loading')}</div>
        ) : (
          <div className="space-y-5">
            {/* Quick Balance Summary */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-ink-800/60 border border-ink-700/60">
                <div className="text-xs text-ink-400">{t('partners.net_balance')}</div>
                <div className={`text-lg font-bold mt-1 ${detail.net_balance > 0 ? 'text-success-400' : detail.net_balance < 0 ? 'text-danger-400' : 'text-ink-100'}`} dir="ltr">
                  {detail.net_balance > 0 ? '+' : ''}{formatMoney(detail.net_balance)}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-ink-800/60 border border-ink-700/60">
                <div className="text-xs text-ink-400">{t('partners.remaining_credit')}</div>
                <div className="text-lg font-bold text-ink-100 mt-1" dir="ltr">
                  {formatMoney(detail.remaining_credit)} / {formatMoney(detail.credit_limit)}
                </div>
              </div>
            </div>

            {detail.activation_locked && (
              <div className="p-3 rounded-xl bg-danger-500/10 border border-danger-500/30 text-xs text-danger-300 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{detail.pending_reminder_message || detail.lock_reason || t('partners.locked')}</span>
              </div>
            )}

            <div className="flex items-center gap-2 flex-wrap">
              <button onClick={() => openSettle(detail)} className="btn-primary text-xs py-1.5 flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5" /> {t('partners.settle')}
              </button>
              <button onClick={() => handleToggleLock(detail)} className="btn-ghost text-xs py-1.5 flex items-center gap-1.5">
                {detail.activation_locked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                {detail.activation_locked ? t('partners.unlock') : t('partners.lock')}
              </button>
              <button onClick={() => copyText(detail.referral_link)} className="btn-ghost text-xs py-1.5 flex items-center gap-1.5">
                <Copy className="w-3.5 h-3.5" /> {t('partners.referral_link')}
              </button>
            </div>

            {/* Tabs */}
            <div className="flex gap-1 border-b border-ink-800">
              {(['ledger', 'customers', 'audit', 'rates'] as const).map(tab => (
                <button
                  key={tab}
                  onClick={() => setDetailTab(tab)}
                  className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                    detailTab === tab
                      ? 'border-brand-500 text-brand-300'
                      : 'border-transparent text-ink-400 hover:text-ink-200'
                  }`}
                >
                  {t(`partners.tab_${tab}`)}
                </button>
              ))}
            </div>

            {detailTab === 'ledger' && (
              <div className="space-y-2">
                {detail.ledger.length === 0 ? (
                  <p className="text-xs text-ink-400 py-6 text-center">{t('common.no_data')}</p>
                ) : detail.ledger.map(entry => (
                  <div key={entry.id} className="p-3 rounded-xl bg-ink-800/40 border border-ink-800 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-xs font-bold ${entry.direction === 'credit' ? 'text-success-400' : 'text-danger-400'}`}>
                          {entry.direction === 'credit' ? t('partners.credit') : t('partners.debit')}
                        </span>
                        <span className="text-xs text-ink-200 font-semibold">{entry.type}</span>
                        {entry.product && <span className="text-2xs px-1.5 py-0.5 rounded bg-ink-700 text-ink-300">{entry.product}</span>}
                      </div>
                      {entry.customer_name && <div className="text-xs text-ink-300 mt-1">{entry.customer_name}</div>}
                      {entry.note && <div className="text-2xs text-ink-400 mt-0.5">{entry.note}</div>}
                      <div className="text-2xs text-ink-500 mt-1" dir="ltr">
                        {new Date(entry.created_at).toLocaleString()} · Gross: {formatMoney(entry.gross_amount)}
                      </div>
                    </div>
                    <div className={`text-sm font-bold shrink-0 ${entry.direction === 'credit' ? 'text-success-400' : 'text-danger-400'}`} dir="ltr">
                      {entry.direction === 'credit' ? '+' : '-'}{formatMoney(entry.amount)}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {detailTab === 'customers' && (
              <div className="space-y-2">
                {detail.customers.length === 0 ? (
                  <p className="text-xs text-ink-400 py-6 text-center">{t('common.no_data')}</p>
                ) : detail.customers.map(c => (
                  <div key={c.id} className="p-3 rounded-xl bg-ink-800/40 border border-ink-800 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-ink-100">{c.store_name}</div>
                      <div className="text-xs text-ink-400">{c.owner_name} · {c.owner_email}</div>
                    </div>
                    <StatusBadge status={c.status} />
                  </div>
                ))}
              </div>
            )}

            {detailTab === 'audit' && (
              <div className="space-y-2">
                {detail.audit_logs.length === 0 ? (
                  <p className="text-xs text-ink-400 py-6 text-center">{t('common.no_data')}</p>
                ) : detail.audit_logs.map(log => (
                  <div key={log.id} className="p-2.5 rounded-lg bg-ink-800/40 border border-ink-800 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-ink-200">{log.action}</span>
                      <span className="text-2xs text-ink-500" dir="ltr">{new Date(log.created_at).toLocaleString()}</span>
                    </div>
                    {log.metadata && (
                      <pre className="text-2xs text-ink-400 mt-1 overflow-x-auto" dir="ltr">
                        {JSON.stringify(log.metadata)}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            )}

            {detailTab === 'rates' && (
              <div className="space-y-2">
                {detail.rates.map(r => (
                  <div key={r.product} className="p-3 rounded-xl bg-ink-800/40 border border-ink-800 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className={`w-4 h-4 ${r.is_enabled ? 'text-success-400' : 'text-ink-600'}`} />
                      <span className="font-semibold text-ink-100">{r.product}</span>
                    </div>
                    <div className="text-ink-200 font-mono" dir="ltr">
                      {r.commission_value}{r.commission_type === 'percentage' ? '%' : ' EGP'}
                      {r.renewal_commission_value !== null && r.renewal_commission_value !== undefined
                        ? ` (renewal: ${r.renewal_commission_value}${r.commission_type === 'percentage' ? '%' : ' EGP'})`
                        : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
