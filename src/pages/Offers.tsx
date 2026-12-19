import { useCallback, useEffect, useMemo, useState } from 'react';
import { Tag, Plus, RefreshCw, Edit3, Power, Trash2, Clock, BellRing, Sparkles } from 'lucide-react';
import {
  api, errorMessage, isApiError,
  type Offer, type OfferApp, type OfferPayload, OfferTheme, type OfferStatus, type OfferList,
} from '@/lib/api';
import { money } from '@/lib/format';
import { DataTable, type Column } from '@/components/DataTable';
import { Drawer } from '@/components/Drawer';
import { FilterBar } from '@/components/FilterBar';
import { useConfirm } from '@/components/ConfirmActionModal';
import { useLocale } from '@/context/LocaleContext';
import { useToast } from '@/context/ToastContext';

// ── C17 constants ────────────────────────────────────────────────────────────

const TZ = 'Africa/Cairo';
const APPS: OfferApp[] = ['digital_menu', 'dawaty', 'cv_maker'];
const PLANS: Record<OfferApp, string[]> = {
  digital_menu: ['monthly', 'yearly'],
  dawaty: ['invitation'],
  cv_maker: ['single', 'subscription'],
};
const STATUSES: OfferStatus[] = ['active', 'scheduled', 'ended', 'disabled'];
const PER_PAGE = 20;

const STATUS_STYLE: Record<OfferStatus, { cls: string; dot: string }> = {
  active: { cls: 'bg-success-500/15 text-success-400 border border-success-500/30', dot: 'bg-success-400' },
  scheduled: { cls: 'bg-accent-500/15 text-accent-400 border border-accent-500/30', dot: 'bg-accent-400' },
  ended: { cls: 'bg-ink-500/10 text-ink-400 border border-ink-700/40', dot: 'bg-ink-500' },
  disabled: { cls: 'bg-danger-500/10 text-danger-400 border border-danger-500/30', dot: 'bg-danger-400' },
};

// ── Cairo date helpers (the browser may be in any time zone) ─────────────────

const cairoParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

/** Instant -> Cairo wall time "YYYY-MM-DDTHH:mm" (for datetime-local inputs). */
function toCairoInput(value: string | Date): string {
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '';
  const p = Object.fromEntries(cairoParts.formatToParts(d).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** Cairo wall time "YYYY-MM-DDTHH:mm" -> the real instant (handles DST). */
function fromCairoInput(local: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local);
  if (!m) return null;
  const wallAsUtc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  let guess = wallAsUtc;
  for (let i = 0; i < 2; i++) {
    const shown = fromInputUtc(toCairoInput(new Date(guess)));
    guess += wallAsUtc - shown;
  }
  return new Date(guess);
}

function fromInputUtc(local: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : 0;
}

function cairoDisplay(value: string | Date, locale: string): string {
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(d);
}

function egpAmount(n: number): string {
  return money(n, 'EGP', { maxFraction: 2 });
}

// ── Form state ───────────────────────────────────────────────────────────────

interface FormState {
  app: OfferApp;
  plan: string;
  title_ar: string;
  title_en: string;
  subtitle_ar: string;
  subtitle_en: string;
  theme: OfferTheme;
  offer_price: string;
  starts_at: string;
  ends_at: string;
  is_enabled: boolean;
  notify: boolean;
}

function emptyForm(): FormState {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() + 1);
  const end = new Date(start.getTime() + 7 * 86400000);
  return {
    app: 'digital_menu', plan: 'yearly', title_ar: '', title_en: '', subtitle_ar: '', subtitle_en: '', theme: 'default',
    offer_price: '', starts_at: toCairoInput(start), ends_at: toCairoInput(end), is_enabled: true, notify: false,
  };
}

function formFromOffer(o: Offer): FormState {
  return {
    app: o.app, plan: o.plan, title_ar: o.title_ar, title_en: o.title_en,
    subtitle_ar: o.subtitle_ar ?? '', subtitle_en: o.subtitle_en ?? '', theme: o.theme ?? 'default',
    offer_price: String(o.offer_price), starts_at: toCairoInput(o.starts_at), ends_at: toCairoInput(o.ends_at),
    is_enabled: o.is_enabled, notify: false,
  };
}

// ── Page ─────────────────────────────────────────────────────────────────────

export function Offers() {
  const { t, locale } = useLocale();
  const toast = useToast();
  const { confirm, confirmDialog } = useConfirm();

  const [list, setList] = useState<OfferList | null>(null);
  const [loading, setLoading] = useState(true);
  const [appFilter, setAppFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Offer | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setList(await api.offers.list({ app: appFilter || undefined, status: statusFilter || undefined, page, per_page: PER_PAGE }));
    } catch (err) {
      toast.error(t('offers.load_failed'), errorMessage(err, ''));
    } finally {
      setLoading(false);
    }
  }, [appFilter, statusFilter, page, t, toast]);

  useEffect(() => { load(); }, [load]);

  const appLabel = useCallback((a: string) => t(`offers.app.${a}`), [t]);
  const planLabel = useCallback((p: string) => t(`offers.plan.${p}`), [t]);
  const title = useCallback((o: { title_ar: string; title_en: string }) => (locale === 'ar' ? o.title_ar || o.title_en : o.title_en || o.title_ar), [locale]);

  const regularFor = useCallback((app: OfferApp, plan: string): number | null => {
    const v = list?.regularPrices?.[app]?.[plan];
    return typeof v === 'number' ? v : (v != null ? Number(v) : null);
  }, [list]);

  // ── actions ────────────────────────────────────────────────────────────────

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setFormError(null);
    setDrawerOpen(true);
  };

  const openEdit = (o: Offer) => {
    setEditing(o);
    setForm(formFromOffer(o));
    setFormError(null);
    setDrawerOpen(true);
  };

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  const offerErrorText = useCallback((err: unknown): string => {
    if (isApiError(err) && err.code && err.code.startsWith('OFFER_')) {
      const body = err.body as { error?: { conflicting_offer_title?: string } } | null;
      const clash = body?.error?.conflicting_offer_title;
      const key = `offers.err.${err.code}`;
      const text = t(key, { title: clash ? ` («${clash}»)` : '' });
      return text === key ? errorMessage(err, t('offers.save_failed')) : text;
    }
    return errorMessage(err, t('offers.save_failed'));
  }, [t]);

  const save = async () => {
    const price = Number(form.offer_price);
    if (!form.title_ar.trim() || !form.title_en.trim() || !form.starts_at || !form.ends_at || !Number.isFinite(price)) {
      setFormError(t('offers.err.required'));
      return;
    }
    const regular = regularFor(form.app, form.plan);
    if (price <= 0 || (regular !== null && price >= regular)) {
      setFormError(t('offers.err.OFFER_PRICE_INVALID'));
      return;
    }
    const s = fromCairoInput(form.starts_at);
    const e = fromCairoInput(form.ends_at);
    if (!s || !e || e <= s) {
      setFormError(t('offers.err.OFFER_DATES_INVALID'));
      return;
    }

    const payload: OfferPayload = {
      app: form.app,
      plan: form.plan,
      title_ar: form.title_ar.trim(),
      title_en: form.title_en.trim(),
      subtitle_ar: form.subtitle_ar.trim() || null,
      subtitle_en: form.subtitle_en.trim() || null,
      theme: form.theme,
      offer_price: price,
      // Cairo wall time without an offset: the server interprets it as Africa/Cairo.
      starts_at: form.starts_at,
      ends_at: form.ends_at,
      is_enabled: form.is_enabled,
      notify: form.notify,
    };

    setSaving(true);
    setFormError(null);
    try {
      const res = editing ? await api.offers.update(editing.id, payload) : await api.offers.create(payload);
      toast.success(editing ? t('offers.saved') : t('offers.created'), title(res.data));
      if (res.notification) {
        if (res.notification.sent) toast.info(t('offers.notified', { topics: res.notification.topics.join(', ') }));
        else toast.warning(t('offers.notify_failed', { status: res.notification.status }));
      }
      setDrawerOpen(false);
      load();
    } catch (err) {
      setFormError(offerErrorText(err));
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (o: Offer) => {
    if (o.is_enabled && o.status === 'active') {
      const ok = await confirm({
        title: t('offers.disable'),
        message: t('offers.confirm_regular_change', { amount: egpAmount(o.regular_price) }),
        confirmLabel: t('offers.disable'),
        tone: 'warning',
      });
      if (!ok) return;
    }
    setBusyId(o.id);
    try {
      const updated = await api.offers.toggle(o.id);
      toast.success(updated.is_enabled ? t('offers.enabled_toast') : t('offers.disabled_toast'), title(updated));
      load();
    } catch (err) {
      toast.error(t('offers.save_failed'), offerErrorText(err));
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (o: Offer) => {
    if (o.orders_count > 0) {
      await offerInUse(o, o.orders_count);
      return;
    }
    const ok = await confirm({
      title: t('offers.confirm_delete_title'),
      message: t('offers.confirm_delete_msg', { title: title(o) }),
      confirmLabel: t('offers.delete'),
      tone: 'danger',
    });
    if (!ok) return;
    setBusyId(o.id);
    try {
      await api.offers.remove(o.id);
      toast.success(t('offers.deleted_toast'), title(o));
      load();
    } catch (err) {
      if (isApiError(err, 'OFFER_IN_USE')) {
        const body = err.body as { error?: { orders_count?: number } } | null;
        await offerInUse(o, Number(body?.error?.orders_count ?? 1));
      } else {
        toast.error(t('offers.save_failed'), errorMessage(err, ''));
      }
    } finally {
      setBusyId(null);
    }
  };

  /** OFFER_IN_USE: offer to disable instead of deleting. */
  const offerInUse = async (o: Offer, n: number) => {
    if (!o.is_enabled) {
      toast.info(t('offers.confirm_disable_title'), t('offers.in_use_disabled_msg', { n }));
      return;
    }
    const ok = await confirm({
      title: t('offers.confirm_disable_title'),
      message: t('offers.in_use_msg', { n }),
      confirmLabel: t('offers.disable'),
      tone: 'warning',
    });
    if (!ok) return;
    setBusyId(o.id);
    try {
      await api.offers.toggle(o.id);
      toast.success(t('offers.disabled_toast'), title(o));
      load();
    } catch (err) {
      toast.error(t('offers.save_failed'), offerErrorText(err));
    } finally {
      setBusyId(null);
    }
  };

  // ── table ──────────────────────────────────────────────────────────────────

  const columns: Column<Offer>[] = useMemo(() => [
    {
      key: 'title',
      header: t('offers.col_offer'),
      render: o => (
        <div className="min-w-0">
          <p className="font-semibold text-ink-100 truncate" dir="auto">{title(o)}</p>
          {(locale === 'ar' ? o.subtitle_ar : o.subtitle_en) && (
            <p className="text-2xs text-ink-400 truncate" dir="auto">{locale === 'ar' ? o.subtitle_ar : o.subtitle_en}</p>
          )}
        </div>
      ),
      sortValue: o => title(o),
    },
    {
      key: 'plan',
      header: t('offers.col_plan'),
      render: o => (
        <div className="text-xs">
          <p className="text-ink-200">{appLabel(o.app)}</p>
          <p className="text-ink-400">{planLabel(o.plan)}</p>
        </div>
      ),
    },
    {
      key: 'price',
      header: t('offers.col_price'),
      render: o => (
        <div className="text-xs whitespace-nowrap">
          <span className="text-ink-500 line-through me-1.5">{egpAmount(o.regular_price)}</span>
          <span className="font-bold text-success-400">{egpAmount(o.offer_price)}</span>
          <span className="ms-1.5 badge bg-warning-500/15 text-warning-400 border border-warning-500/30">-{o.discount_percent}%</span>
        </div>
      ),
      sortValue: o => o.offer_price,
    },
    {
      key: 'period',
      header: t('offers.col_period'),
      render: o => (
        <div className="text-2xs text-ink-300 leading-relaxed whitespace-nowrap">
          <p>{cairoDisplay(o.starts_at, locale)}</p>
          <p className="text-ink-500">→ {cairoDisplay(o.ends_at, locale)}</p>
        </div>
      ),
      sortValue: o => o.starts_at,
    },
    {
      key: 'status',
      header: t('offers.col_status'),
      render: o => <OfferStatusBadge status={o.status} />,
      sortValue: o => o.status,
    },
    {
      key: 'orders',
      header: t('offers.col_orders'),
      render: o => (
        <div className="text-xs">
          <p className="text-ink-200">{t('offers.orders_n', { n: o.orders_count })}</p>
          <p className="text-success-400 font-semibold">{egpAmount(o.revenue)}</p>
        </div>
      ),
      sortValue: o => o.revenue,
    },
  ], [t, locale, title, appLabel, planLabel]);

  const rowActions = (o: Offer) => (
    <div className="flex items-center gap-1 justify-end">
      <button className="btn-ghost p-1.5" title={t('offers.edit')} aria-label={t('offers.edit')} onClick={e => { e.stopPropagation(); openEdit(o); }}>
        <Edit3 className="w-4 h-4" />
      </button>
      <button
        className={`btn-ghost p-1.5 ${o.is_enabled ? 'text-warning-400' : 'text-success-400'}`}
        title={o.is_enabled ? t('offers.disable') : t('offers.enable')}
        aria-label={o.is_enabled ? t('offers.disable') : t('offers.enable')}
        disabled={busyId === o.id}
        onClick={e => { e.stopPropagation(); toggle(o); }}
      >
        <Power className="w-4 h-4" />
      </button>
      <button
        className="btn-ghost p-1.5 text-danger-400"
        title={t('offers.delete')}
        aria-label={t('offers.delete')}
        disabled={busyId === o.id}
        onClick={e => { e.stopPropagation(); remove(o); }}
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  );

  // ── form derived values ────────────────────────────────────────────────────

  const regular = regularFor(form.app, form.plan);
  const priceNum = Number(form.offer_price);
  const validPrice = form.offer_price !== '' && Number.isFinite(priceNum) && priceNum > 0 && (regular === null || priceNum < regular);
  const savings = regular !== null && validPrice ? Math.round((regular - priceNum) * 100) / 100 : 0;
  const pct = regular && validPrice ? Math.round(((regular - priceNum) / regular) * 100) : 0;
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm(f => ({ ...f, [k]: v }));

  return (
    <div className="space-y-6">
      {confirmDialog}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-ink-50 flex items-center gap-2.5">
            <Tag className="w-5 h-5 text-brand-400" />
            {t('offers.title')}
          </h1>
          <p className="text-sm text-ink-400 mt-1 max-w-2xl">{t('offers.subtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={load} className="btn-ghost" title={t('common.refresh')} aria-label={t('common.refresh')}>
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button onClick={openCreate} className="btn-primary flex items-center gap-2">
            <Plus className="w-4 h-4" />
            {t('offers.add')}
          </button>
        </div>
      </div>

      <div className="card p-4">
        <FilterBar filters={[
          {
            type: 'select', label: t('offers.filter_app'), value: appFilter,
            onChange: v => { setAppFilter(v); setPage(1); },
            options: [{ label: t('offers.all'), value: '' }, ...APPS.map(a => ({ label: appLabel(a), value: a }))],
          },
          {
            type: 'select', label: t('offers.filter_status'), value: statusFilter,
            onChange: v => { setStatusFilter(v); setPage(1); },
            options: [{ label: t('offers.all'), value: '' }, ...STATUSES.map(s => ({ label: t(`offers.status.${s}`), value: s }))],
          },
        ]} />

        <DataTable<Offer>
          columns={columns}
          rows={list?.data ?? []}
          loading={loading && !list}
          emptyTitle={t('offers.empty_title')}
          emptyMessage={t('offers.empty_msg')}
          onRowClick={openEdit}
          rowActions={rowActions}
          page={page}
          perPage={PER_PAGE}
          total={list?.meta.total ?? 0}
          onPageChange={setPage}
          searchable={false}
        />
      </div>

      <Drawer
        open={drawerOpen}
        onClose={closeDrawer}
        title={editing ? t('offers.edit') : t('offers.add')}
        subtitle={editing ? title(editing) : undefined}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button className="btn-secondary" onClick={closeDrawer} disabled={saving}>{t('common.cancel')}</button>
            <button className="btn-primary" onClick={save} disabled={saving}>
              {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : t('common.save')}
            </button>
          </div>
        }
      >
        <div className="space-y-5">
          {/* App + plan */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-ink-300 block mb-1">{t('offers.field_app')}</label>
              <select
                className="input w-full"
                value={form.app}
                onChange={e => {
                  const app = e.target.value as OfferApp;
                  setForm(f => ({ ...f, app, plan: PLANS[app][PLANS[app].length - 1] }));
                }}
              >
                {APPS.map(a => <option key={a} value={a}>{appLabel(a)}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-ink-300 block mb-1">{t('offers.field_plan')}</label>
              <select className="input w-full" value={form.plan} onChange={e => set('plan', e.target.value)}>
                {PLANS[form.app].map(p => <option key={p} value={p}>{planLabel(p)}</option>)}
              </select>
            </div>
          </div>

          {/* Price */}
          <div className="rounded-xl border border-ink-800 bg-ink-950/40 p-3 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-ink-400">{t('offers.regular_price')}</span>
              <span className="font-bold text-ink-100">{regular !== null ? egpAmount(regular) : '—'}</span>
            </div>
            <div>
              <label className="text-xs text-ink-300 block mb-1">{t('offers.field_price')}</label>
              <input
                type="number" min="1" step="0.01" inputMode="decimal"
                className="input w-full"
                value={form.offer_price}
                onChange={e => set('offer_price', e.target.value)}
              />
              <p className={`text-2xs mt-1.5 font-semibold ${validPrice ? 'text-success-400' : 'text-ink-500'}`}>
                {validPrice
                  ? t('offers.save_preview', { amount: egpAmount(savings), pct })
                  : t('offers.price_must_be_lower', { amount: regular !== null ? egpAmount(regular) : '—' })}
              </p>
            </div>
          </div>

          {/* Dates */}
          <div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-ink-300 block mb-1">{t('offers.field_starts')}</label>
                <input type="datetime-local" className="input w-full" value={form.starts_at} onChange={e => set('starts_at', e.target.value)} />
              </div>
              <div>
                <label className="text-xs text-ink-300 block mb-1">{t('offers.field_ends')}</label>
                <input type="datetime-local" className="input w-full" value={form.ends_at} min={form.starts_at} onChange={e => set('ends_at', e.target.value)} />
              </div>
            </div>
            <p className="text-2xs text-ink-500 mt-1.5 flex items-center gap-1"><Clock className="w-3 h-3" />{t('offers.dates_hint')}</p>
          </div>

          {/* Titles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-ink-300 block mb-1">{t('offers.field_title_ar')} *</label>
              <input dir="rtl" className="input w-full" maxLength={120} placeholder={t('offers.title_placeholder_ar')} value={form.title_ar} onChange={e => set('title_ar', e.target.value)} />
            </div>
            <div>
              <label className="text-xs text-ink-300 block mb-1">{t('offers.field_title_en')} *</label>
              <input dir="ltr" className="input w-full" maxLength={120} placeholder={t('offers.title_placeholder_en')} value={form.title_en} onChange={e => set('title_en', e.target.value)} />
            </div>
            <div>
              <label className="text-xs text-ink-300 block mb-1">{t('offers.field_subtitle_ar')}</label>
              <input dir="rtl" className="input w-full" maxLength={255} value={form.subtitle_ar} onChange={e => set('subtitle_ar', e.target.value)} />
            </div>
            <div>
              <label className="text-xs text-ink-300 block mb-1">{t('offers.field_subtitle_en')}</label>
              <input dir="ltr" className="input w-full" maxLength={255} value={form.subtitle_en} onChange={e => set('subtitle_en', e.target.value)} />
            </div>
          </div>

          {/* Look in the app */}
          <div>
            <p className="text-xs text-ink-300 mb-1">{t('offers.field_theme')}</p>
            <div className="grid grid-cols-2 gap-2">
              {(['default', 'new_year'] as const).map(theme => (
                <button
                  key={theme}
                  type="button"
                  aria-pressed={form.theme === theme}
                  onClick={() => set('theme', theme)}
                  className={`rounded-xl border px-3 py-2 text-sm font-medium ${form.theme === theme ? 'border-brand-500 text-ink-50 bg-brand-500/15' : 'border-ink-700 text-ink-300'}`}
                >
                  {t(`offers.theme.${theme}`)}
                </button>
              ))}
            </div>
          </div>

          {/* Switches */}
          <div className="space-y-2.5">
            <label className="flex items-start gap-3 cursor-pointer">
              <input type="checkbox" className="mt-0.5 w-4 h-4 accent-brand-500" checked={form.is_enabled} onChange={e => set('is_enabled', e.target.checked)} />
              <span>
                <span className="text-sm text-ink-100 font-medium block">{t('offers.field_enabled')}</span>
                <span className="text-2xs text-ink-400">{t('offers.field_enabled_desc')}</span>
              </span>
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <input type="checkbox" className="w-4 h-4 accent-brand-500" checked={form.notify} onChange={e => set('notify', e.target.checked)} />
              <span className="text-sm text-ink-100 font-medium flex items-center gap-1.5"><BellRing className="w-3.5 h-3.5 text-brand-400" />{t('offers.field_notify')}</span>
            </label>
          </div>

          {/* Live preview */}
          <div>
            <p className="text-xs text-ink-400 mb-2 flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5 text-brand-400" />{t('offers.preview')}</p>
            <OfferPreviewCard form={form} regular={regular} validPrice={validPrice} savings={savings} />
          </div>

          {formError && (
            <div className="rounded-xl border border-danger-500/30 bg-danger-500/10 text-danger-300 text-xs p-3" role="alert">{formError}</div>
          )}
        </div>
      </Drawer>
    </div>
  );
}

function OfferStatusBadge({ status }: { status: OfferStatus }) {
  const { t } = useLocale();
  const s = STATUS_STYLE[status] ?? STATUS_STYLE.ended;
  return (
    <span className={`badge ${s.cls}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
      {t(`offers.status.${status}`)}
    </span>
  );
}

/** Mirrors the app plan card: badge, struck regular price, offer price, savings, countdown. */
function OfferPreviewCard({ form, regular, validPrice, savings }: { form: FormState; regular: number | null; validPrice: boolean; savings: number }) {
  const { t, locale } = useLocale();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const start = fromCairoInput(form.starts_at);
  const end = fromCairoInput(form.ends_at);
  const isAr = locale === 'ar';
  const offerTitle = (isAr ? form.title_ar || form.title_en : form.title_en || form.title_ar) || t(isAr ? 'offers.title_placeholder_ar' : 'offers.title_placeholder_en');
  const subtitle = isAr ? form.subtitle_ar : form.subtitle_en;
  const price = validPrice ? Number(form.offer_price) : regular ?? 0;

  let timing = '';
  if (start && start.getTime() > now) {
    timing = t('offers.preview_starts_on', { date: cairoDisplay(start, locale) });
  } else if (end) {
    const left = end.getTime() - now;
    if (left <= 0) timing = t('offers.preview_ended');
    else if (left < 48 * 3600000) {
      const h = Math.floor(left / 3600000);
      timing = t('offers.preview_ends_in_hours', { h, m: Math.floor((left % 3600000) / 60000) });
    } else if (left < 7 * 86400000) {
      timing = t('offers.preview_ends_in_days', { n: Math.ceil(left / 86400000) });
    } else {
      timing = t('offers.preview_ends_on', { date: cairoDisplay(end, locale) });
    }
  }

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className={`relative rounded-2xl border-2 p-4 shadow-soft overflow-hidden ${form.theme === 'new_year' ? 'border-[#FFD66B] bg-gradient-to-br from-[#0B1437] to-[#2A1B5E]' : 'border-brand-500/60 bg-gradient-to-br from-ink-900 to-ink-950'}`}>
      <span className="absolute top-3 end-3 badge bg-warning-500 text-ink-970 border-0 font-black">{offerTitle}</span>
      <p className="text-sm font-bold text-ink-100">{t(`offers.plan.${form.plan}`)}</p>
      <p className="text-2xs text-ink-400">{t(`offers.app.${form.app}`)}</p>
      {subtitle && <p className="text-xs text-ink-300 mt-2" dir="auto">{subtitle}</p>}
      <div className="mt-3 flex items-baseline gap-2 flex-wrap">
        {validPrice && regular !== null && (
          <span className="text-sm text-ink-500 line-through">{egpAmount(regular)}</span>
        )}
        <span className="text-2xl font-black text-ink-50">{egpAmount(price)}</span>
        <span className="text-2xs text-ink-400">{t(`offers.per_plan.${form.plan}`)}</span>
      </div>
      {validPrice && savings > 0 && (
        <p className="mt-1.5 inline-block rounded-lg bg-success-500/15 text-success-400 text-xs font-bold px-2 py-0.5">
          {t('offers.preview_save', { amount: egpAmount(savings) })}
        </p>
      )}
      {timing && (
        <p className="mt-2 text-2xs text-warning-400 flex items-center gap-1"><Clock className="w-3 h-3" />{timing}</p>
      )}
    </div>
  );
}
