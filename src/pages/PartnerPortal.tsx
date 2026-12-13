import { useState, useEffect, useCallback } from 'react';
import {
  Briefcase, Copy, Plus, Zap, ShieldAlert, AlertTriangle,
  Users, Wallet, Calendar, CreditCard, RefreshCw,
} from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import type {
  PartnerItem, PartnerCustomer, PartnerLedgerEntry, PartnerAuditEntry,
} from '@/lib/types';
import { KPICard } from '@/components/KPICard';
import { Modal } from '@/components/Modal';
import { StatusBadge } from '@/components/Badge';
import { EmptyState } from '@/components/EmptyState';
import { useLocale } from '@/context/LocaleContext';
import { useToast } from '@/context/ToastContext';

function formatMoney(v: number | string | undefined): string {
  const n = Number(v || 0);
  return `${n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} EGP`;
}

export function PartnerPortal() {
  const { t, locale } = useLocale();
  const toast = useToast();

  const [partner, setPartner] = useState<(PartnerItem & { total_credits: number; total_debits: number; customers_count: number }) | null>(null);
  const [customers, setCustomers] = useState<PartnerCustomer[]>([]);
  const [ledger, setLedger] = useState<PartnerLedgerEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<PartnerAuditEntry[]>([]);
  const [tab, setTab] = useState<'customers' | 'ledger' | 'audit'>('customers');
  const [loading, setLoading] = useState(true);

  // Create customer modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [custName, setCustName] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custPassword, setCustPassword] = useState('');
  const [storeName, setStoreName] = useState('');

  // Manual activation modal
  const [activateTarget, setActivateTarget] = useState<PartnerCustomer | null>(null);
  const [actPlan, setActPlan] = useState<'monthly' | 'yearly'>('monthly');
  const [actAmount, setActAmount] = useState('300');
  const [actNote, setActNote] = useState('');
  const [activating, setActivating] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [dash, custs, led, aud] = await Promise.all([
        api.partnerPortal.dashboard(),
        api.partnerPortal.customers(),
        api.partnerPortal.ledger(),
        api.partnerPortal.auditLogs(),
      ]);
      setPartner(dash.data.partner);
      setCustomers(custs.data || []);
      setLedger(led.data || []);
      setAuditLogs(aud.data || []);
    } catch (err) {
      toast.error(t('common.error'), errorMessage(err, t('common.load_failed')));
    } finally {
      setLoading(false);
    }
  }, [toast, t]);

  useEffect(() => { loadAll(); }, [loadAll]);

  const copyText = (val: string) => {
    navigator.clipboard?.writeText(val);
    toast.success(t('common.copied'), val);
  };

  const handleCreateCustomer = async () => {
    if (!custName.trim() || !custEmail.trim() || !storeName.trim() || custPassword.length < 8) {
      toast.error(t('common.error'), locale === 'ar' ? 'يرجى ملء جميع الحقول وكلمة مرور 8 أحرف على الأقل.' : 'All required fields and 8+ char password are required.');
      return;
    }
    setCreating(true);
    try {
      await api.partnerPortal.createCustomer({
        name: custName.trim(),
        email: custEmail.trim(),
        phone: custPhone.trim() || undefined,
        password: custPassword,
        store_name: storeName.trim(),
      });
      toast.success(t('portal.create_customer'), locale === 'ar' ? 'تم تسجيل العميل وربطه بحسابك بنجاح.' : 'Customer created and linked to your account.');
      setCreateOpen(false);
      setCustName('');
      setCustEmail('');
      setCustPhone('');
      setCustPassword('');
      setStoreName('');
      await loadAll();
    } catch (err) {
      toast.error(t('common.error'), errorMessage(err, t('common.action_failed')));
    } finally {
      setCreating(false);
    }
  };

  const handleActivate = async () => {
    if (!activateTarget) return;
    setActivating(true);
    try {
      await api.partnerPortal.activateCustomer(activateTarget.id, {
        plan: actPlan,
        amount: Number(actAmount) || undefined,
        note: actNote.trim() || undefined,
      });
      toast.success(t('portal.activate_sub'), locale === 'ar' ? 'تم تفعيل الاشتراك وتسجيل حصة الشركة في كشف حسابك.' : 'Subscription activated and recorded in your ledger.');
      setActivateTarget(null);
      setActNote('');
      await loadAll();
    } catch (err) {
      toast.error(t('common.error'), errorMessage(err, t('common.action_failed')));
    } finally {
      setActivating(false);
    }
  };

  if (loading && !partner) {
    return <div className="py-16 text-center text-sm text-ink-400">{t('common.loading')}</div>;
  }

  if (!partner) {
    return (
      <EmptyState
        icon={<Briefcase className="w-5 h-5" />}
        title={t('portal.title')}
        message={t('common.load_failed')}
      />
    );
  }

  const canActivateNow = partner.status === 'active' && partner.can_manual_activate && !partner.activation_locked;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-ink-50 flex items-center gap-2.5">
            <Briefcase className="w-5 h-5 text-brand-400" />
            {t('portal.title')} · {partner.name}
          </h1>
          <p className="text-sm text-ink-400 mt-1">{t('portal.subtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={loadAll} className="btn-ghost" title={t('common.refresh')}>
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button onClick={() => setCreateOpen(true)} className="btn-primary flex items-center gap-2">
            <Plus className="w-4 h-4" />
            {t('portal.create_customer')}
          </button>
        </div>
      </div>

      {/* Lock / Weekly Reminder Banners */}
      {partner.activation_locked && (
        <div className="p-4 rounded-xl bg-danger-500/10 border border-danger-500/30 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-danger-400 shrink-0 mt-0.5" />
          <div className="text-sm text-danger-200">
            <p className="font-bold">{t('partners.locked')}</p>
            <p className="text-xs text-danger-300/90 mt-1">
              {partner.pending_reminder_message || t('portal.locked_banner')}
            </p>
          </div>
        </div>
      )}

      {!partner.activation_locked && partner.pending_reminder_message && (
        <div className="p-4 rounded-xl bg-warning-500/10 border border-warning-500/30 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-warning-400 shrink-0 mt-0.5" />
          <div className="text-sm text-warning-200">
            <p className="font-bold">{t('partners.settlement_day')}</p>
            <p className="text-xs text-warning-300/90 mt-1">{partner.pending_reminder_message}</p>
          </div>
        </div>
      )}

      {/* Referral Card */}
      <div className="card p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs text-ink-400">{t('partners.referral_code')} & {t('partners.referral_link')}</div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => copyText(partner.referral_code)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-brand-500/15 border border-brand-500/30 text-brand-300 font-mono text-sm font-bold"
            >
              <span>{partner.referral_code}</span>
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => copyText(partner.referral_link)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-ink-800 text-ink-200 text-xs hover:bg-ink-700"
              dir="ltr"
            >
              <span>{partner.referral_link}</span>
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {partner.rates.filter(r => r.is_enabled).map(r => (
            <span key={r.product} className="px-2.5 py-1 rounded-lg bg-ink-800/80 border border-ink-700 text-xs text-ink-200" dir="ltr">
              {r.product}: <strong className="text-brand-300">{r.commission_value}{r.commission_type === 'percentage' ? '%' : ' EGP'}</strong>
            </span>
          ))}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KPICard
          label={t('partners.net_balance')}
          value={partner.net_balance}
          display={`${partner.net_balance > 0 ? '+' : ''}${formatMoney(partner.net_balance)}`}
          accent={partner.net_balance > 0 ? 'success' : partner.net_balance < 0 ? 'danger' : 'default'}
          icon={<Wallet className="w-4 h-4" />}
        />
        <KPICard
          label={t('partners.remaining_credit')}
          value={partner.remaining_credit}
          display={`${formatMoney(partner.remaining_credit)} / ${formatMoney(partner.credit_limit)}`}
          accent={partner.remaining_credit <= 0 ? 'warning' : 'default'}
          icon={<CreditCard className="w-4 h-4" />}
        />
        <KPICard
          label={t('portal.my_customers')}
          value={partner.customers_count}
          icon={<Users className="w-4 h-4" />}
        />
        <KPICard
          label={t('partners.settlement_day')}
          value={0}
          display={partner.settlement_day}
          icon={<Calendar className="w-4 h-4" />}
        />
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-ink-800">
        {(['customers', 'ledger', 'audit'] as const).map(k => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
              tab === k ? 'border-brand-500 text-brand-300' : 'border-transparent text-ink-400 hover:text-ink-200'
            }`}
          >
            {k === 'customers' ? t('portal.my_customers') : k === 'ledger' ? t('portal.my_ledger') : t('portal.my_audit')}
          </button>
        ))}
      </div>

      {/* My Customers */}
      {tab === 'customers' && (
        <div className="card overflow-hidden">
          {customers.length === 0 ? (
            <div className="p-8">
              <EmptyState icon={<Users className="w-5 h-5" />} title={t('portal.my_customers')} message={t('common.no_data')} />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-ink-900/70 border-b border-ink-800 text-xs text-ink-400">
                  <tr>
                    <th className="text-start px-4 py-3 font-semibold">{t('portal.store_name')}</th>
                    <th className="text-start px-4 py-3 font-semibold">{t('portal.customer_name')}</th>
                    <th className="text-start px-4 py-3 font-semibold">{t('common.status')}</th>
                    <th className="text-start px-4 py-3 font-semibold">{locale === 'ar' ? 'تاريخ الانتهاء' : 'Expires'}</th>
                    <th className="text-end px-4 py-3 font-semibold">{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-800/70">
                  {customers.map(c => (
                    <tr key={c.id} className="hover:bg-ink-800/30">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-ink-100">{c.store_name}</div>
                        <div className="text-2xs text-ink-500 font-mono" dir="ltr">/{c.slug}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-xs text-ink-200">{c.owner_name}</div>
                        <div className="text-2xs text-ink-400" dir="ltr">{c.owner_email}</div>
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                      <td className="px-4 py-3 text-xs text-ink-300" dir="ltr">
                        {c.expires_at ? new Date(c.expires_at).toLocaleDateString() : '—'}
                      </td>
                      <td className="px-4 py-3 text-end">
                        <button
                          disabled={!canActivateNow}
                          onClick={() => {
                            setActivateTarget(c);
                            setActPlan('monthly');
                            setActAmount('300');
                            setActNote('');
                          }}
                          className="btn-primary text-xs py-1.5 px-3 inline-flex items-center gap-1.5 disabled:opacity-40"
                        >
                          <Zap className="w-3.5 h-3.5" />
                          {t('portal.activate_sub')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Ledger */}
      {tab === 'ledger' && (
        <div className="card overflow-hidden">
          {ledger.length === 0 ? (
            <div className="p-8 text-center text-xs text-ink-400">{t('common.no_data')}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-ink-900/70 border-b border-ink-800 text-xs text-ink-400">
                  <tr>
                    <th className="text-start px-4 py-3">{t('common.date')}</th>
                    <th className="text-start px-4 py-3">{t('partners.rate_type')}</th>
                    <th className="text-start px-4 py-3">{t('portal.customer_name')}</th>
                    <th className="text-start px-4 py-3">{t('partners.gross_amount')}</th>
                    <th className="text-start px-4 py-3">{t('partners.partner_share')}</th>
                    <th className="text-start px-4 py-3">{t('partners.company_share')}</th>
                    <th className="text-end px-4 py-3">{t('pay.amount')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-800/70">
                  {ledger.map(e => (
                    <tr key={e.id} className="hover:bg-ink-800/30">
                      <td className="px-4 py-3 text-xs text-ink-400" dir="ltr">{new Date(e.created_at).toLocaleString()}</td>
                      <td className="px-4 py-3 text-xs font-semibold text-ink-200">{e.type}</td>
                      <td className="px-4 py-3 text-xs text-ink-300">{e.customer_name || e.note || '—'}</td>
                      <td className="px-4 py-3 text-xs text-ink-300" dir="ltr">{formatMoney(e.gross_amount)}</td>
                      <td className="px-4 py-3 text-xs text-success-400" dir="ltr">{formatMoney(e.partner_share)}</td>
                      <td className="px-4 py-3 text-xs text-ink-300" dir="ltr">{formatMoney(e.company_share)}</td>
                      <td className={`px-4 py-3 text-end font-bold ${e.direction === 'credit' ? 'text-success-400' : 'text-danger-400'}`} dir="ltr">
                        {e.direction === 'credit' ? '+' : '-'}{formatMoney(e.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Audit Logs */}
      {tab === 'audit' && (
        <div className="card p-4 space-y-2">
          {auditLogs.length === 0 ? (
            <p className="text-xs text-ink-400 py-6 text-center">{t('common.no_data')}</p>
          ) : auditLogs.map(log => (
            <div key={log.id} className="p-3 rounded-xl bg-ink-800/40 border border-ink-800 text-xs flex items-center justify-between gap-2">
              <span className="font-semibold text-ink-100">{log.action}</span>
              <span className="text-2xs text-ink-400" dir="ltr">{new Date(log.created_at).toLocaleString()}</span>
            </div>
          ))}
        </div>
      )}

      {/* Register Customer Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t('portal.create_customer')}
        footer={
          <>
            <button onClick={() => setCreateOpen(false)} className="btn-ghost">{t('common.cancel')}</button>
            <button onClick={handleCreateCustomer} disabled={creating} className="btn-primary">
              {creating ? t('common.saving') : t('common.confirm')}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="text-xs text-ink-300 block mb-1">{t('portal.store_name')} *</label>
            <input value={storeName} onChange={e => setStoreName(e.target.value)} className="input w-full" />
          </div>
          <div>
            <label className="text-xs text-ink-300 block mb-1">{t('portal.customer_name')} *</label>
            <input value={custName} onChange={e => setCustName(e.target.value)} className="input w-full" />
          </div>
          <div>
            <label className="text-xs text-ink-300 block mb-1">{t('portal.customer_email')} *</label>
            <input type="email" value={custEmail} onChange={e => setCustEmail(e.target.value)} className="input w-full" dir="ltr" />
          </div>
          <div>
            <label className="text-xs text-ink-300 block mb-1">{t('portal.customer_phone')}</label>
            <input value={custPhone} onChange={e => setCustPhone(e.target.value)} className="input w-full" dir="ltr" />
          </div>
          <div>
            <label className="text-xs text-ink-300 block mb-1">{t('portal.customer_password')} *</label>
            <input type="password" value={custPassword} onChange={e => setCustPassword(e.target.value)} className="input w-full" dir="ltr" />
          </div>
        </div>
      </Modal>

      {/* Manual Activation Modal */}
      <Modal
        open={Boolean(activateTarget)}
        onClose={() => setActivateTarget(null)}
        title={t('portal.activate_sub')}
        description={activateTarget?.store_name}
        footer={
          <>
            <button onClick={() => setActivateTarget(null)} className="btn-ghost">{t('common.cancel')}</button>
            <button onClick={handleActivate} disabled={activating} className="btn-primary">
              {activating ? t('common.saving') : t('common.confirm')}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-warning-500/10 border border-warning-500/30 text-xs text-warning-200">
            {t('portal.activation_warning')}
          </div>
          <div>
            <label className="text-xs text-ink-300 block mb-1">{t('portal.plan')}</label>
            <select
              value={actPlan}
              onChange={e => {
                const p = e.target.value as 'monthly' | 'yearly';
                setActPlan(p);
                setActAmount(p === 'yearly' ? '3000' : '300');
              }}
              className="input w-full"
            >
              <option value="monthly">{t('portal.plan_monthly')}</option>
              <option value="yearly">{t('portal.plan_yearly')}</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-ink-300 block mb-1">{t('portal.amount')}</label>
            <input type="number" min="1" value={actAmount} onChange={e => setActAmount(e.target.value)} className="input w-full" dir="ltr" />
          </div>
          <div>
            <label className="text-xs text-ink-300 block mb-1">{t('partners.note')}</label>
            <input value={actNote} onChange={e => setActNote(e.target.value)} className="input w-full" />
          </div>
        </div>
      </Modal>
    </div>
  );
}
