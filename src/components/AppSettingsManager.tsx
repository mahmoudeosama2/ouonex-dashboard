import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Settings, Save, Loader2, CheckCircle2, AlertTriangle, Tag,
  Smartphone, ExternalLink, Zap, ToggleLeft, ToggleRight,
  Check, Globe, CreditCard,
  Bell, Send, History, Phone, Link2, Wallet, Wrench, Users,
} from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { useLocale } from '@/context/LocaleContext';

export interface AppSettingsManagerProps {
  appId: 'dawaty' | 'digital_menu' | 'cv_maker' | 'qr_me';
  appNameAr: string;
  appNameEn: string;
  icon: React.ReactNode;
  descriptionAr?: string;
  onNavigateGlobalSettings?: () => void;
}

type SettingsMap = Record<string, unknown>;
type SettingValue = string | number | boolean | null;

interface NotificationHistoryItem {
  id?: string | number;
  title?: string;
  body?: string;
  sent_at?: string;
}

/** C4: flat platform-settings key prefix per app. */
const PREFIX: Record<AppSettingsManagerProps['appId'], 'menu' | 'cv' | 'dawety' | 'qr_me'> = {
  digital_menu: 'menu',
  cv_maker: 'cv',
  dawaty: 'dawety',
  qr_me: 'qr_me',
};

/**
 * Legacy key prefixes still read as a fallback when loading (older dashboard/app builds
 * wrote `cv_maker_*` and `dawaty_*`). New writes always use the C4 contract key and also
 * mirror to the legacy alias so apps already on the stores keep working.
 */
const LEGACY_PREFIX: Partial<Record<AppSettingsManagerProps['appId'], string>> = {
  cv_maker: 'cv_maker',
  dawaty: 'dawaty',
};

function isSet(v: unknown): boolean {
  return v !== undefined && v !== null && v !== '';
}

const REGIONS = [
  { id: 'tr', currency: 'try', phone: '905537880375' },
  { id: 'world', currency: 'usd', phone: '201019603225' },
] as const;

export function AppSettingsManager({
  appId,
  appNameAr,
  appNameEn,
  icon,
  descriptionAr,
}: AppSettingsManagerProps) {
  const { t, locale } = useLocale();
  const toast = useToast();
  const appName = locale === 'ar' ? appNameAr : appNameEn;

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [phoneInvalid, setPhoneInvalid] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLoadedRef = useRef(false);
  // Only keys changed since load are sent (POST /admin/settings merges server-side), so the
  // dashboard never writes defaults or kill-switch "effective" values back into storage.
  const pendingRef = useRef<SettingsMap>({});

  // C11: `settings` mirrors the stored `data` (the only thing edited); `effective` is display-only.
  const [settings, setSettings] = useState<SettingsMap>({});
  const [effective, setEffective] = useState<SettingsMap>({});

  const prefix = PREFIX[appId];
  const legacy = LEGACY_PREFIX[appId];

  const loadSettings = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    isLoadedRef.current = false;
    api.settings.get().then(res => {
      setSettings(res.data || {});
      setEffective(res.effective || res.data || {});
      setLoading(false);
      setTimeout(() => {
        isLoadedRef.current = true;
      }, 350);
    }).catch(err => {
      setLoadError(errorMessage(err, t('appset.load_failed')));
      setLoading(false);
    });
  }, [t]);

  useEffect(() => {
    loadSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appId]);

  // Notification broadcasting states (Bilingual Arabic & English)
  const [notifTitleAr, setNotifTitleAr] = useState('');
  const [notifBodyAr, setNotifBodyAr] = useState('');
  const [notifTitleEn, setNotifTitleEn] = useState('');
  const [notifBodyEn, setNotifBodyEn] = useState('');
  const [previewLang, setPreviewLang] = useState<'ar' | 'en'>('ar');
  // C12: target ∈ all | subscribers | free; app_id ∈ digital_menu | cv_maker | dawaty | qr_me.
  const [notifTarget, setNotifTarget] = useState<'all' | 'subscribers' | 'free'>('all');
  const [notifDeepLink, setNotifDeepLink] = useState('');
  const [sendingNotif, setSendingNotif] = useState(false);
  const [notifHistory, setNotifHistory] = useState<NotificationHistoryItem[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const loadNotificationHistory = useCallback(() => {
    setHistoryError(null);
    api.notifications.history(appId)
      .then(res => {
        setNotifHistory((res?.data || []) as NotificationHistoryItem[]);
      })
      .catch(err => setHistoryError(errorMessage(err, t('appset.history_failed'))));
  }, [appId, t]);

  useEffect(() => {
    loadNotificationHistory();
  }, [loadNotificationHistory]);

  const handleSendNotification = async () => {
    const hasAr = notifTitleAr.trim() || notifBodyAr.trim();
    const hasEn = notifTitleEn.trim() || notifBodyEn.trim();

    if (!hasAr && !hasEn) {
      toast.error(t('appset.notif_required'), t('appset.notif_required_desc'));
      return;
    }

    setSendingNotif(true);
    try {
      const titleArFinal = notifTitleAr.trim() || notifTitleEn.trim();
      const bodyArFinal = notifBodyAr.trim() || notifBodyEn.trim();
      const titleEnFinal = notifTitleEn.trim() || notifTitleAr.trim();
      const bodyEnFinal = notifBodyEn.trim() || notifBodyAr.trim();

      const res = await api.notifications.send({
        appId,
        title: titleArFinal,
        body: bodyArFinal,
        title_ar: titleArFinal,
        body_ar: bodyArFinal,
        title_en: titleEnFinal,
        body_en: bodyEnFinal,
        target: notifTarget,
        deep_link: notifDeepLink.trim() || undefined,
      });

      if (res?.fcm_dispatched) {
        toast.success(t('appset.notif_pushed'), t('appset.notif_pushed_desc', { app: appName }));
      } else {
        toast.success(t('appset.notif_saved'), t('appset.notif_saved_desc'));
      }

      if (res?.data) {
        setNotifHistory(prev => [res.data, ...prev]);
      } else {
        loadNotificationHistory();
      }

      setNotifTitleAr('');
      setNotifBodyAr('');
      setNotifTitleEn('');
      setNotifBodyEn('');
      setNotifDeepLink('');
    } catch (err) {
      toast.error(t('appset.notif_failed'), errorMessage(err, t('appset.notif_failed_desc')));
    } finally {
      setSendingNotif(false);
    }
  };

  /** Flushes the pending changed keys to the server. */
  const flushPending = async (showToast = false) => {
    const payload = pendingRef.current;
    if (Object.keys(payload).length === 0) {
      if (showToast) toast.success(t('appset.saved'), t('appset.saved_desc', { app: appName }));
      return;
    }
    pendingRef.current = {};
    setAutoSaveStatus('saving');
    setSaving(true);
    try {
      await api.settings.save(payload);
      setAutoSaveStatus('saved');
      if (showToast) toast.success(t('appset.saved'), t('appset.saved_desc', { app: appName }));
      // Refresh `effective` (kill-switch overrides) without touching the edited data.
      api.settings.get().then(res => setEffective(res.effective || res.data || {})).catch(() => {
        // Display-only refresh; the save itself already succeeded and was reported.
      });
      setTimeout(() => {
        setAutoSaveStatus(prev => (prev === 'saved' ? 'idle' : prev));
      }, 2500);
    } catch (err) {
      // Put the failed keys back so the next save retries them.
      pendingRef.current = { ...payload, ...pendingRef.current };
      setAutoSaveStatus('error');
      toast.error(t('appset.save_failed'), errorMessage(err, t('appset.save_failed_desc')));
    } finally {
      setSaving(false);
    }
  };

  /** Applies changes locally, queues them, and saves (debounced or immediately). */
  const applyChanges = (changes: SettingsMap, immediate: boolean) => {
    setSettings(prev => ({ ...prev, ...changes }));
    pendingRef.current = { ...pendingRef.current, ...changes };
    if (!isLoadedRef.current) return;
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    if (immediate) {
      flushPending(true);
    } else {
      setAutoSaveStatus('saving');
      debounceTimerRef.current = setTimeout(() => {
        flushPending(false);
      }, 800);
    }
  };

  /** Mirrors a contract key `${prefix}_x` to its legacy alias `${legacy}_x`. */
  const withLegacy = (key: string, val: SettingValue): SettingsMap => {
    const out: SettingsMap = { [key]: val };
    if (legacy && key.startsWith(`${prefix}_`) && !key.includes('_price')) {
      out[`${legacy}${key.slice(prefix.length)}`] = val;
    }
    return out;
  };

  // Field change with debounce
  const updateField = (key: string, val: SettingValue, extraKeys?: SettingsMap) => {
    applyChanges({ ...withLegacy(key, val), ...(extraKeys || {}) }, false);
  };

  // Immediate toggle
  const handleToggle = (key: string, explicitVal?: boolean, extraKeys?: SettingsMap) => {
    const nextVal = explicitVal !== undefined ? explicitVal : !readBool(key, false);
    applyChanges({ ...withLegacy(key, nextVal), ...(extraKeys || {}) }, true);
  };

  // Manual save button
  const handleManualSave = async () => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    await flushPending(true);
  };

  /** Reads `${prefix}_x`, falling back to the legacy alias. */
  function read(key: string): unknown {
    if (isSet(settings[key])) return settings[key];
    if (legacy && key.startsWith(`${prefix}_`)) {
      const alt = `${legacy}${key.slice(prefix.length)}`;
      if (isSet(settings[alt])) return settings[alt];
    }
    return undefined;
  }
  function readBool(key: string, fallback: boolean): boolean {
    const v = read(key);
    return v === undefined ? fallback : !!v;
  }
  function readStr(key: string, fallback = ''): string {
    const v = read(key);
    return v === undefined ? fallback : String(v);
  }
  function readNum(key: string, fallback: number): number {
    const v = read(key);
    const n = Number(v);
    return v === undefined || Number.isNaN(n) ? fallback : n;
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-6 h-6 text-brand-400 animate-spin" />
          <span className="text-xs text-ink-400">{t('appset.loading', { app: appName })}</span>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="p-5 rounded-2xl bg-danger-500/10 border border-danger-500/30 flex items-start gap-3" role="alert">
        <AlertTriangle className="w-5 h-5 text-danger-400 shrink-0 mt-0.5" />
        <div className="text-xs space-y-2">
          <p className="font-bold text-danger-300">{t('appset.load_failed')}</p>
          <p className="text-ink-300">{loadError}</p>
          <button type="button" onClick={loadSettings} className="btn-secondary text-xs">{t('state.try_again')}</button>
        </div>
      </div>
    );
  }

  // ── Kill switch (C4 `global_kill_switch`, legacy `global_emergency_free_mode`) ──
  const isGlobalFreeMode = !!(settings.global_kill_switch ?? settings.global_emergency_free_mode)
    || !!(effective.global_kill_switch ?? effective.global_emergency_free_mode);

  // App free mode (stored value from `data`)
  const freeKey = `${prefix}_free_mode`;
  let isAppFreeMode: boolean;
  if (appId === 'cv_maker') {
    isAppFreeMode = !!(read('cv_free_mode') ?? settings.cv_maker_free_mode ?? (settings.cv_maker_payment_enabled === false));
  } else if (appId === 'qr_me') {
    // PAY-17: default is paid (false) when nothing is stored.
    isAppFreeMode = !!(read('qr_me_free_mode') ?? (settings.qr_me_payment_enabled === false));
  } else {
    isAppFreeMode = readBool(freeKey, false);
  }
  const effectiveFreeValue = effective[freeKey] ?? (appId === 'dawaty' ? effective.dawaty_free_mode : undefined);
  const effectiveFreeMode = isGlobalFreeMode || isAppFreeMode || effectiveFreeValue === true;
  const forcedByKillSwitch = isGlobalFreeMode && !isAppFreeMode;

  // C14: maintenance mode per app
  const maintenanceKey = `${prefix}_maintenance_mode`;
  const isMaintenance = readBool(maintenanceKey, false);

  // Payment Gateway Keys per app (C4)
  const vcKey = `${prefix}_vodafone_cash_number`;
  const vcLinkKey = `${prefix}_vodafone_cash_link`;
  const vcEnabledKey = `${prefix}_vodafone_cash_enabled`;
  const ipAddrKey = `${prefix}_instapay_address`;
  const ipLinkKey = `${prefix}_instapay_link`;
  const ipEnabledKey = `${prefix}_instapay_enabled`;

  // Payment number fallback chain: app-specific -> global stored -> global effective.
  const appVcNumber = readStr(vcKey);
  const globalVcNumber = String(settings.vodafone_cash_number ?? effective.vodafone_cash_number ?? '');
  const appVcLink = readStr(vcLinkKey);
  const globalVcLink = String(settings.vodafone_cash_link ?? effective.vodafone_cash_link ?? '');
  const isVcEnabled = readBool(vcEnabledKey, true);

  const appIpAddress = readStr(ipAddrKey);
  const globalIpAddress = String(settings.instapay_address ?? effective.instapay_address ?? '');
  const appIpLink = readStr(ipLinkKey);
  const globalIpLink = String(settings.instapay_link ?? effective.instapay_link ?? '');
  const isIpEnabled = readBool(ipEnabledKey, true);

  const togglePaymentMethod = (methodKey: string) => {
    handleToggle(methodKey, !readBool(methodKey, true));
  };

  // Version Control Keys
  const latestKey = `${prefix}_latest_version`;
  const minKey = `${prefix}_min_version`;
  const forceKey = `${prefix}_force_update`;
  const titleArKey = `${prefix}_update_title_ar`;
  const msgArKey = `${prefix}_update_message_ar`;
  // Store URL keys keep their historical names (read by the public "Powered by" pages).
  const playKey = appId === 'cv_maker' ? 'cv_maker_play_store_url' : appId === 'dawaty' ? 'dawaty_play_store_url' : `${prefix}_play_store_url`;
  const iosKey = appId === 'cv_maker' ? 'cv_maker_app_store_url' : appId === 'dawaty' ? 'dawaty_app_store_url' : `${prefix}_app_store_url`;
  const storeAliases = (key: string, val: string): SettingsMap => {
    if (key === 'cv_maker_app_store_url') return { cv_app_store_url: val };
    if (key === 'cv_maker_play_store_url') return { cv_play_store_url: val };
    if (key === 'dawaty_app_store_url') return { dawety_app_store_url: val };
    if (key === 'dawaty_play_store_url') return { dawety_play_store_url: val };
    return {};
  };

  const latestVersion = readStr(latestKey, '1.0.0');
  const minVersion = readStr(minKey, '1.0.0');
  const isForceUpdate = readBool(forceKey, false);
  const updateTitleAr = readStr(titleArKey);
  const updateMsgAr = readStr(msgArKey);
  const playStoreUrl = String(settings[playKey] ?? '');
  const appStoreUrl = String(settings[iosKey] ?? '');

  const hasUpdatePending = latestVersion !== minVersion;

  // Toggle app free mode handler (writes contract key + legacy aliases)
  const toggleAppFreeMode = () => {
    const nextVal = !isAppFreeMode;
    if (appId === 'cv_maker') {
      handleToggle('cv_free_mode', nextVal, { cv_maker_free_mode: nextVal, cv_maker_payment_enabled: !nextVal });
    } else if (appId === 'dawaty') {
      handleToggle('dawety_free_mode', nextVal, { dawaty_free_mode: nextVal });
    } else if (appId === 'digital_menu') {
      handleToggle('menu_free_mode', nextVal);
    } else if (appId === 'qr_me') {
      handleToggle('qr_me_free_mode', nextVal, { qr_me_payment_enabled: !nextVal });
    }
  };

  // Quick Action: Stop all update popups
  const handleStopUpdates = () => {
    applyChanges({ ...withLegacy(minKey, latestVersion), ...withLegacy(forceKey, false) }, true);
  };

  // Quick Action: Enforce force update now
  const handleEnforceForceUpdate = () => {
    applyChanges({ ...withLegacy(minKey, latestVersion), ...withLegacy(forceKey, true) }, true);
  };

  const priceInput = (key: string, fallback: number, labelKey: string, currencyKey = 'appset.egp') => (
    <div>
      <label htmlFor={`price-${key}`} className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1.5">
        {t(labelKey)}
      </label>
      <div className="relative max-w-xs">
        <input
          id={`price-${key}`}
          type="number"
          min={0}
          step="any"
          value={readNum(key, fallback)}
          onChange={e => updateField(key, Number(e.target.value))}
          className="input w-full min-h-[42px] rounded-xl ps-3 pe-12 text-sm font-semibold"
        />
        <span className="absolute top-1/2 -translate-y-1/2 end-3 text-xs font-bold text-ink-400">
          {t(currencyKey)}
        </span>
      </div>
    </div>
  );

  // C18: price list and WhatsApp number for one group of countries outside Egypt
  const regionCard = (r: { id: 'tr' | 'world'; currency: 'try' | 'usd'; phone: string }) => {
    const on = readBool(`menu_${r.id}_enabled`, false);
    const monthlyKey = `menu_price_monthly_${r.currency}`;
    const yearlyKey = `menu_price_yearly_${r.currency}`;
    const phoneKey = `menu_${r.id}_whatsapp`;
    return (
      <div key={r.id} className={`p-5 rounded-xl border space-y-4 ${on ? 'bg-emerald-950/20 border-emerald-500/30' : 'bg-ink-950/60 border-ink-800/80'}`}>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-xs font-bold text-ink-100 flex items-center gap-2">
              <Globe className="w-4 h-4 text-brand-400" />
              <span>{t(`appset.${r.id}_title`)}</span>
            </h4>
            <p className="text-2xs text-ink-400 mt-1 max-w-xl">{t(`appset.${r.id}_desc`)}</p>
          </div>
          <button
            type="button"
            onClick={() => handleToggle(`menu_${r.id}_enabled`, !on)}
            aria-pressed={on}
            className={`min-h-[40px] flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all duration-200 shrink-0 active:scale-95 cursor-pointer ${
              on
                ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-500/40'
                : 'bg-ink-800 hover:bg-ink-700 text-ink-200 border border-ink-700'
            }`}
          >
            {on ? <ToggleRight className="w-4 h-4 text-emerald-400 rtl:-scale-x-100" /> : <ToggleLeft className="w-4 h-4 text-ink-400 rtl:-scale-x-100" />}
            <span>{on ? t('appset.on') : t('appset.off')}</span>
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {priceInput(monthlyKey, 0, `appset.${r.id}_price_monthly`, `appset.${r.currency}`)}
          {priceInput(yearlyKey, 0, `appset.${r.id}_price_yearly`, `appset.${r.currency}`)}
        </div>
        <div className="max-w-xs">
          <label htmlFor={phoneKey} className="block text-2xs font-semibold text-ink-300 mb-1.5">{t(`appset.${r.id}_whatsapp`)}</label>
          {/* Saved on blur: auto-saving a half-typed number would be rejected by the server. */}
          <input
            id={phoneKey}
            type="tel"
            dir="ltr"
            defaultValue={`+${readStr(phoneKey, r.phone)}`}
            onBlur={e => {
              let digits = e.target.value.replace(/\D/g, '').replace(/^00/, '');
              // The number for other countries is Egyptian, often typed as 010xxxxxxxx.
              if (r.id === 'world' && /^01[0125]\d{8}$/.test(digits)) digits = `2${digits}`;
              const valid = /^[1-9]\d{9,14}$/.test(digits);
              setPhoneInvalid(prev => ({ ...prev, [r.id]: !valid }));
              if (valid && digits !== readStr(phoneKey, r.phone)) updateField(phoneKey, digits);
            }}
            className="input w-full min-h-[42px] rounded-xl px-3 text-sm font-semibold"
          />
          {phoneInvalid[r.id] && <p role="alert" className="text-2xs text-rose-300 mt-1">{t('appset.tr_whatsapp_invalid')}</p>}
        </div>
        {on && !(readNum(monthlyKey, 0) > 0 && readNum(yearlyKey, 0) > 0) && (
          <p className="text-2xs text-amber-300 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{t(`appset.${r.id}_needs_prices`)}</span>
          </p>
        )}
        {r.id === 'world' && (
          <label className="flex items-start gap-2 text-xs text-ink-200 cursor-pointer">
            <input
              type="checkbox"
              checked={readBool('menu_world_local_currency', true)}
              onChange={e => handleToggle('menu_world_local_currency', e.target.checked)}
              className="rounded border-ink-600 mt-0.5"
            />
            <span>
              {t('appset.world_local')}
              <span className="block text-2xs text-ink-400 mt-0.5">{t('appset.world_local_desc')}</span>
            </span>
          </label>
        )}
        <p className="text-3xs text-ink-500">{t(`appset.${r.id}_offer_note`)}</p>
      </div>
    );
  };

  return (
    <div className="space-y-6 max-w-4xl animate-fade-in">
      {/* ── Top Header Card with Auto-Save Badge ── */}
      <div className="p-5 rounded-2xl bg-ink-900/80 border border-ink-800/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-soft shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-center text-brand-400 shrink-0 shadow-sm">
            {icon || <Settings className="w-5 h-5" />}
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-bold text-ink-50">
                {t('appset.appnameen_settings', { appNameAr, appNameEn })}
              </h2>
              <span className="text-2xs font-semibold px-2.5 py-0.5 rounded-full bg-ink-800 text-ink-300 border border-ink-700">
                {appId}
              </span>
            </div>
            <p className="text-xs text-ink-400 mt-0.5">
              {descriptionAr || (t('appset.manage_paywalls_forced_updates_and'))}
            </p>
          </div>
        </div>

        {/* Live Auto-Save Indicator */}
        <div className="flex items-center gap-3 self-end sm:self-auto shrink-0">
          {autoSaveStatus === 'saving' && (
            <span className="flex items-center gap-1.5 text-xs text-brand-400 bg-brand-500/10 px-3 py-1.5 rounded-full border border-brand-500/20 animate-pulse font-semibold">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{t('appset.saving')}</span>
            </span>
          )}
          {autoSaveStatus === 'saved' && (
            <span className="flex items-center gap-1.5 text-xs text-success-400 bg-success-500/10 px-3 py-1.5 rounded-full border border-success-500/20 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{t('appset.auto_saved')}</span>
            </span>
          )}
          {autoSaveStatus === 'idle' && (
            <span className="text-2xs text-ink-500 flex items-center gap-1 font-medium">
              <Zap className="w-3.5 h-3.5 text-brand-400" />
              <span>{t('appset.auto_synced')}</span>
            </span>
          )}
          <button
            onClick={handleManualSave}
            disabled={saving}
            className="btn-primary min-h-[42px] text-xs font-bold py-2 px-5 rounded-xl shadow-md shadow-brand-500/20 active:scale-95 transition-all cursor-pointer flex items-center gap-2"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? t('common.saving') : t('common.save')}</span>
          </button>
        </div>
      </div>

      {/* C11: kill switch forces values; the stored values below are unchanged. */}
      {isGlobalFreeMode && (
        <div role="status" className="p-4.5 rounded-2xl bg-rose-950/40 border border-rose-500/50 flex items-start gap-3.5 text-rose-200 shadow-md">
          <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-bold">{t('appset.kill_title')}</p>
            <p className="text-rose-300/80">{t('appset.kill_desc')}</p>
          </div>
        </div>
      )}

      {/* ── SECTION 1: PAYWALL & PRICING (الدفع والتسعير والوضع المجاني) ── */}
      <div className="card p-6 rounded-2xl space-y-5 border border-ink-800/80 bg-ink-900/40 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
        <div className="flex items-center justify-between border-b border-ink-800/70 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-brand-500/10 text-brand-400 border border-brand-500/20">
              <CreditCard className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-ink-100">
                {t('appset.paywall_pricing_control')}
              </h3>
              <p className="text-2xs text-ink-400 mt-0.5">
                {t('appset.toggle_between_free_and_paid')}
              </p>
            </div>
          </div>

          {/* Status Badge */}
          <span className={`text-xs font-semibold px-3 py-1 rounded-full border transition-all ${
            effectiveFreeMode
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
              : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
          }`}>
            {effectiveFreeMode
              ? (t('appset.current_100_free'))
              : (t('appset.current_paid_mode'))}
          </span>
        </div>

        {/* Free Mode Switch Card */}
        <div className={`p-4.5 rounded-xl border transition-all duration-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
          isAppFreeMode
            ? 'bg-emerald-950/20 border-emerald-500/30'
            : 'bg-ink-950/50 border-ink-800'
        }`}>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-bold text-ink-100">
                {t('appset.app_free_mode')}
              </h4>
              <span className={`text-3xs font-bold px-2.5 py-0.5 rounded-full ${
                isAppFreeMode ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-ink-800 text-ink-400'
              }`}>
                {isAppFreeMode ? (t('appset.enabled')) : (t('appset.disabled'))}
              </span>
            </div>
            <p className="text-2xs text-ink-400 mt-1 max-w-xl">
              {t('appset.when_enabled_all_users_can')}
            </p>
          </div>

          <button
            type="button"
            onClick={toggleAppFreeMode}
            className={`min-h-[40px] flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all duration-200 shrink-0 active:scale-95 cursor-pointer ${
              isAppFreeMode
                ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-500/40 shadow-sm'
                : 'bg-ink-800 hover:bg-ink-700 text-ink-200 border border-ink-700'
            }`}
          >
            {isAppFreeMode ? <ToggleRight className="w-4 h-4 text-emerald-400" /> : <ToggleLeft className="w-4 h-4 text-ink-400" />}
            <span>{isAppFreeMode ? (t('appset.switch_to_paid')) : (t('appset.switch_to_free'))}</span>
          </button>
        </div>

        {/* C14: Maintenance mode per app */}
        <div className={`p-4.5 rounded-xl border transition-all duration-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
          isMaintenance ? 'bg-amber-950/20 border-amber-500/40' : 'bg-ink-950/50 border-ink-800'
        }`}>
          <div>
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-amber-400" />
              <h4 className="text-xs font-bold text-ink-100">{t('appset.maintenance_title')}</h4>
              <span className={`text-3xs font-bold px-2.5 py-0.5 rounded-full ${isMaintenance ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-ink-800 text-ink-400'}`}>
                {isMaintenance ? t('appset.on') : t('appset.off')}
              </span>
            </div>
            <p className="text-2xs text-ink-400 mt-1 max-w-xl">{t('appset.maintenance_desc')}</p>
          </div>
          <button
            type="button"
            onClick={() => handleToggle(maintenanceKey, !isMaintenance)}
            aria-pressed={isMaintenance}
            className={`min-h-[40px] flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all duration-200 shrink-0 active:scale-95 cursor-pointer ${
              isMaintenance
                ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40'
                : 'bg-ink-800 hover:bg-ink-700 text-ink-200 border border-ink-700'
            }`}
          >
            {isMaintenance ? <ToggleRight className="w-4 h-4 text-amber-400 rtl:-scale-x-100" /> : <ToggleLeft className="w-4 h-4 text-ink-400 rtl:-scale-x-100" />}
            <span>{isMaintenance ? t('appset.maintenance_disable') : t('appset.maintenance_enable')}</span>
          </button>
        </div>

        {/* Pricing Inputs based on app (C4 keys) */}
        <div className="space-y-4 pt-1">
          {appId === 'dawaty' && (
            <div>
              {priceInput('dawaty_invitation_price', 150, 'appset.price_dawaty')}
              <p className="text-3xs text-ink-500 mt-1">{t('appset.price_dawaty_hint')}</p>
            </div>
          )}

          {appId === 'digital_menu' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {priceInput('menu_price_monthly', 100, 'appset.price_menu_monthly')}
              {priceInput('menu_price_yearly', 1000, 'appset.price_menu_yearly')}
            </div>
          )}

          {appId === 'cv_maker' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {priceInput('cv_price_single', Number(settings.cv_maker_pdf_price ?? 25), 'appset.price_cv_single')}
              {priceInput('cv_price_subscription', 120, 'appset.price_cv_subscription')}
            </div>
          )}

          {appId === 'qr_me' && priceInput('qr_me_vip_price', 15, 'appset.price_qr_vip')}

          {forcedByKillSwitch && (
            <p className="text-2xs text-rose-300 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{t('appset.prices_overridden')}</span>
            </p>
          )}
        </div>

        {/* C14: Dawety feature limits */}
        {appId === 'dawaty' && (
          <div className="p-4.5 rounded-xl bg-ink-950/60 border border-ink-800/80 space-y-3">
            <h4 className="text-xs font-bold text-ink-100 flex items-center gap-2">
              <Users className="w-4 h-4 text-brand-400" />
              <span>{t('appset.features_title')}</span>
            </h4>
            <p className="text-2xs text-ink-400">{t('appset.features_desc')}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { key: 'dawety_max_guests', fallback: 300, label: 'appset.max_guests' },
                { key: 'dawety_max_gallery_images', fallback: 10, label: 'appset.max_gallery' },
              ].map(f => (
                <div key={f.key}>
                  <label htmlFor={`feat-${f.key}`} className="block text-2xs font-semibold text-ink-300 mb-1">{t(f.label)}</label>
                  <input
                    id={`feat-${f.key}`}
                    type="number"
                    min={0}
                    step={1}
                    value={readNum(f.key, f.fallback)}
                    onChange={e => updateField(f.key, Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                    className="input w-full min-h-[42px] rounded-xl px-3 text-sm font-semibold"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* C18: Turkey in lira, every other country in dollars; both subscribe through WhatsApp */}
        {appId === 'digital_menu' && REGIONS.map(regionCard)}

        {/* C16: Digital Menu multi-restaurant limit */}
        {appId === 'digital_menu' && (
          <div className="p-4.5 rounded-xl bg-ink-950/60 border border-ink-800/80 space-y-3">
            <h4 className="text-xs font-bold text-ink-100 flex items-center gap-2">
              <Users className="w-4 h-4 text-brand-400" />
              <span>{t('appset.menu_limits_title')}</span>
            </h4>
            <p className="text-2xs text-ink-400">{t('appset.menu_max_restaurants_desc')}</p>
            <div className="max-w-xs">
              <label htmlFor="feat-menu_max_restaurants_per_account" className="block text-2xs font-semibold text-ink-300 mb-1">{t('appset.menu_max_restaurants')}</label>
              <input
                id="feat-menu_max_restaurants_per_account"
                type="number"
                min={1}
                step={1}
                value={readNum('menu_max_restaurants_per_account', 5)}
                onChange={e => updateField('menu_max_restaurants_per_account', Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                className="input w-full min-h-[42px] rounded-xl px-3 text-sm font-semibold"
              />
            </div>
          </div>
        )}

        {/* Dedicated Per-App Payment Gateways Card */}
        <div className="p-4.5 rounded-xl bg-ink-950/60 border border-ink-800/80 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-ink-800/70 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-brand-500/10 text-brand-400 border border-brand-500/20">
                <Wallet className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-ink-100 flex items-center gap-2">
                  <span>{t('appset.appnameen_dedicated_payment_gateways', { appNameAr, appNameEn })}</span>
                  <span className="text-3xs font-semibold px-2 py-0.5 rounded-full bg-brand-500/15 text-brand-300 border border-brand-500/20">
                    {t('appset.app_specific')}
                  </span>
                </h4>
                <p className="text-2xs text-ink-400 mt-0.5">
                  {t('appset.configure_dedicated_transfer_numbers_payment')}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Vodafone Cash Box */}
            <div className={`p-4 rounded-xl border transition-all duration-200 ${isVcEnabled ? 'bg-ink-900/70 border-rose-500/30' : 'bg-ink-950/40 border-ink-800 opacity-60'}`}>
              <div className="flex items-center justify-between mb-3.5 pb-2.5 border-b border-ink-800/60">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center justify-center font-bold text-xs shrink-0">
                    <Phone className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-ink-100 block">
                      {t('appset.vodafone_cash')}
                    </span>
                    <span className="text-3xs text-ink-400">
                      {t('appset.mobile_wallets')}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => togglePaymentMethod(vcEnabledKey)}
                  className={`min-h-[36px] flex items-center gap-1.5 px-3 py-1 rounded-full text-2xs font-semibold transition-all duration-200 active:scale-95 cursor-pointer ${
                    isVcEnabled
                      ? 'bg-success-500/20 text-success-300 border border-success-500/30 hover:bg-success-500/30'
                      : 'bg-ink-800 text-ink-400 border border-ink-700 hover:bg-ink-700'
                  }`}
                >
                  {isVcEnabled ? (
                    <>
                      <ToggleRight className="w-4 h-4 text-success-400" />
                      <span>{t('appset.active')}</span>
                    </>
                  ) : (
                    <>
                      <ToggleLeft className="w-4 h-4 text-ink-400" />
                      <span>{t('appset.disabled_2')}</span>
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-2xs font-semibold text-ink-300 mb-1">
                    {t('appset.dedicated_wallet_number')}
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      dir="ltr"
                      value={appVcNumber}
                      onChange={e => updateField(vcKey, e.target.value)}
                      placeholder={globalVcNumber || '01xxxxxxxxx'}
                      className="input w-full ps-9 pe-3 min-h-[42px] rounded-xl text-xs font-mono font-bold"
                      disabled={!isVcEnabled}
                    />
                    <Phone className="w-4 h-4 text-ink-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  {!appVcNumber && (
                    <p className="text-3xs text-brand-300 mt-1">
                      {globalVcNumber ? t('appset.using_global', { value: globalVcNumber }) : t('appset.no_number')}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-2xs font-semibold text-ink-300 mb-1">
                    {t('appset.direct_vodafone_cash_link')}
                  </label>
                  <div className="relative">
                    <input
                      type="url"
                      dir="ltr"
                      value={appVcLink}
                      onChange={e => updateField(vcLinkKey, e.target.value)}
                      placeholder={globalVcLink || 'http://vf.eg/vfcash?id=...'}
                      className="input w-full ps-9 pe-3 min-h-[42px] rounded-xl text-xs font-mono"
                      disabled={!isVcEnabled}
                    />
                    <Link2 className="w-4 h-4 text-ink-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  <p className="text-3xs text-ink-500 mt-1">
                    {t('appset.deep_links_users_directly_into')}
                  </p>
                </div>
              </div>
            </div>

            {/* InstaPay Box */}
            <div className={`p-4 rounded-xl border transition-all duration-200 ${isIpEnabled ? 'bg-ink-900/70 border-violet-500/30' : 'bg-ink-950/40 border-ink-800 opacity-60'}`}>
              <div className="flex items-center justify-between mb-3.5 pb-2.5 border-b border-ink-800/60">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-violet-500/20 text-violet-400 border border-violet-500/30 flex items-center justify-center font-bold text-xs shrink-0">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-ink-100 block">
                      {t('appset.instapay')}
                    </span>
                    <span className="text-3xs text-ink-400">
                      {t('appset.instant_payment_network')}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => togglePaymentMethod(ipEnabledKey)}
                  className={`min-h-[36px] flex items-center gap-1.5 px-3 py-1 rounded-full text-2xs font-semibold transition-all duration-200 active:scale-95 cursor-pointer ${
                    isIpEnabled
                      ? 'bg-success-500/20 text-success-300 border border-success-500/30 hover:bg-success-500/30'
                      : 'bg-ink-800 text-ink-400 border border-ink-700 hover:bg-ink-700'
                  }`}
                >
                  {isIpEnabled ? (
                    <>
                      <ToggleRight className="w-4 h-4 text-success-400" />
                      <span>{t('appset.active')}</span>
                    </>
                  ) : (
                    <>
                      <ToggleLeft className="w-4 h-4 text-ink-400" />
                      <span>{t('appset.disabled_2')}</span>
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-2xs font-semibold text-ink-300 mb-1">
                    {t('appset.instapay_address_ipa')}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={appIpAddress}
                    onChange={e => updateField(ipAddrKey, e.target.value)}
                    placeholder={globalIpAddress || 'username@instapay'}
                    className="input w-full px-3.5 min-h-[42px] rounded-xl text-xs font-mono font-bold"
                    disabled={!isIpEnabled}
                  />
                  {!appIpAddress && globalIpAddress && (
                    <p className="text-3xs text-brand-300 mt-1">{t('appset.using_global', { value: globalIpAddress })}</p>
                  )}
                </div>

                <div>
                  <label className="block text-2xs font-semibold text-ink-300 mb-1">
                    {t('appset.direct_instapay_link')}
                  </label>
                  <div className="relative">
                    <input
                      type="url"
                      dir="ltr"
                      value={appIpLink}
                      onChange={e => updateField(ipLinkKey, e.target.value)}
                      placeholder={globalIpLink || 'https://ipn.eg/...'}
                      className="input w-full ps-9 pe-3 min-h-[42px] rounded-xl text-xs font-mono"
                      disabled={!isIpEnabled}
                    />
                    <Link2 className="w-4 h-4 text-ink-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  <p className="text-3xs text-ink-500 mt-1">
                    {t('appset.deep_links_users_directly_into_2')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── SECTION 2: VERSION CONTROL & FORCE UPDATE (التحكم في التحديثات والإصدارات) ── */}
      <div className="card p-5 sm:p-6 rounded-2xl border border-ink-800/80 bg-ink-950/40 backdrop-blur-sm space-y-5 shadow-soft">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-ink-800/80 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-center text-brand-400 shrink-0">
              <Tag className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-ink-100">
                {t('appset.app_version_control')}
              </h3>
              <p className="text-2xs text-ink-400 mt-0.5">
                {t('appset.manage_force_updates_stop_updates')}
              </p>
            </div>
          </div>

          {/* Quick status pill */}
          <div className="flex items-center gap-2">
            {isForceUpdate ? (
              <span className="text-2xs font-bold px-3 py-1 rounded-full bg-danger-500/20 text-danger-300 border border-danger-500/30 flex items-center gap-1.5 shadow-sm">
                <AlertTriangle className="w-3.5 h-3.5 text-danger-400" /> {t('appset.forced_update_active')}
              </span>
            ) : hasUpdatePending ? (
              <span className="text-2xs font-bold px-3 py-1 rounded-full bg-warning-500/20 text-warning-300 border border-warning-500/30 flex items-center gap-1.5 shadow-sm">
                <Tag className="w-3.5 h-3.5 text-warning-400" /> {t('appset.optional_update_available')}
              </span>
            ) : (
              <span className="text-2xs font-bold px-3 py-1 rounded-full bg-success-500/15 text-success-400 border border-success-500/30 flex items-center gap-1.5 shadow-sm">
                <CheckCircle2 className="w-3.5 h-3.5 text-success-400" /> {t('appset.up_to_date')}
              </span>
            )}
          </div>
        </div>

        {/* Quick Action Buttons for Update Control */}
        <div className="flex flex-wrap items-center gap-2.5 p-3.5 rounded-2xl bg-ink-950/60 border border-ink-800/80">
          <span className="text-2xs font-bold text-ink-400 uppercase tracking-wider">
            {t('appset.quick_actions')}
          </span>
          <button
            type="button"
            onClick={handleStopUpdates}
            className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-ink-850 hover:bg-ink-800 text-ink-200 border border-ink-700/80 hover:border-ink-600 transition-all flex items-center gap-2 active:scale-95 cursor-pointer shadow-sm"
            title={t('appset.stop_updates_hint')}
          >
            <Check className="w-4 h-4 text-success-400" />
            <span>{t('appset.stop_update_prompt')}</span>
          </button>
          <button
            type="button"
            onClick={handleEnforceForceUpdate}
            className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-danger-950/40 hover:bg-danger-900/50 text-danger-300 border border-danger-500/30 hover:border-danger-500/50 transition-all flex items-center gap-2 active:scale-95 cursor-pointer shadow-sm"
            title={t('appset.force_update_hint')}
          >
            <AlertTriangle className="w-4 h-4 text-danger-400" />
            <span>{t('appset.enforce_force_update')}</span>
          </button>
        </div>

        {/* Versions Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-2xl bg-ink-950/40 border border-ink-800/60 space-y-2">
            <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300">
              {t('appset.latest_version_store')}
            </label>
            <div className="relative">
              <Tag className="absolute start-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-400 pointer-events-none" />
              <input
                type="text"
                placeholder="1.0.0"
                value={latestVersion}
                onChange={e => updateField(latestKey, e.target.value)}
                className="input w-full min-h-[42px] rounded-xl ps-10 pe-3.5 text-xs font-mono font-bold tracking-wider"
              />
            </div>
            <p className="text-3xs text-ink-500">
              {t('appset.highest_version_published')}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-ink-950/40 border border-ink-800/60 space-y-2">
            <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300">
              {t('appset.min_supported_version')}
            </label>
            <div className="relative">
              <AlertTriangle className="absolute start-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-400 pointer-events-none" />
              <input
                type="text"
                placeholder="1.0.0"
                value={minVersion}
                onChange={e => updateField(minKey, e.target.value)}
                className="input w-full min-h-[42px] rounded-xl ps-10 pe-3.5 text-xs font-mono font-bold tracking-wider"
              />
            </div>
            <p className="text-3xs text-ink-500">
              {t('appset.users_below_this_will_be')}
            </p>
          </div>
        </div>

        {/* Force Update Toggle Switch */}
        <div className={`p-4 sm:p-5 rounded-2xl border transition-all duration-200 flex items-center justify-between gap-3 ${
          isForceUpdate ? 'bg-danger-950/30 border-danger-500/40 shadow-sm' : 'bg-ink-950/50 border-ink-800/80'
        }`}>
          <div>
            <div className="flex items-center gap-2.5">
              <h4 className="text-xs font-bold text-ink-100">
                {t('appset.force_update')}
              </h4>
              <span className={`text-3xs font-bold px-2.5 py-0.5 rounded-full ${
                isForceUpdate ? 'bg-danger-500/20 text-danger-300 border border-danger-500/30' : 'bg-ink-800 text-ink-400'
              }`}>
                {isForceUpdate ? (t('appset.mandatory')) : (t('appset.optional'))}
              </span>
            </div>
            <p className="text-2xs text-ink-400 mt-1 max-w-xl">
              {isForceUpdate
                ? (t('appset.users_cannot_dismiss_the_update'))
                : (t('appset.users_can_dismiss_the_dialog'))}
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleToggle(forceKey)}
            aria-label={t('appset.toggle_force_update')}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all duration-200 active:scale-95 cursor-pointer shrink-0 ${
              isForceUpdate
                ? 'bg-danger-500/20 hover:bg-danger-500/30 text-danger-200 border border-danger-500/40 shadow-sm'
                : 'bg-ink-800 hover:bg-ink-750 text-ink-300 border border-ink-700'
            }`}
          >
            {isForceUpdate ? <ToggleRight className="w-5 h-5 text-danger-400" /> : <ToggleLeft className="w-5 h-5 text-ink-400" />}
            <span>{isForceUpdate ? (t('appset.forced_active')) : (t('appset.optional_update'))}</span>
          </button>
        </div>

        {/* Update Notice Message in Arabic */}
        <div className="space-y-4 pt-1">
          <div>
            <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1.5">
              {t('appset.update_dialog_title_arabic')}
            </label>
            <input
              type="text"
              value={updateTitleAr}
              onChange={e => updateField(titleArKey, e.target.value)}
              placeholder="تحديث جديد متوفر!"
              className="input w-full min-h-[42px] rounded-xl px-3.5 text-xs font-semibold"
              dir="rtl"
            />
          </div>

          <div>
            <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1.5">
              {t('appset.update_dialog_message_arabic')}
            </label>
            <textarea
              value={updateMsgAr}
              onChange={e => updateField(msgArKey, e.target.value)}
              placeholder="يرجى التحديث للحصول على أفضل تجربة والميزات الجديدة."
              className="input w-full rounded-xl p-3 text-xs leading-relaxed resize-none min-h-[72px]"
              rows={2}
              dir="rtl"
            />
          </div>
        </div>
      </div>

      {/* ── SECTION 3: STORE LINKS (روابط التطبيق على Google Play و App Store) ── */}
      <div className="card p-5 sm:p-6 rounded-2xl border border-ink-800/80 bg-ink-950/40 backdrop-blur-sm space-y-5 shadow-soft">
        <div className="flex items-center gap-3 border-b border-ink-800/80 pb-4">
          <div className="w-10 h-10 rounded-xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-center text-brand-400 shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-ink-100">
              {t('appset.store_download_links')}
            </h3>
            <p className="text-2xs text-ink-400 mt-0.5">
              {t('appset.target_urls_when_users_tap')}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Google Play */}
          <div className="p-4 rounded-2xl bg-ink-950/60 border border-ink-800/80 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-2xs font-bold text-ink-200 flex items-center gap-2">
                <Globe className="w-4 h-4 text-emerald-400" />
                <span>Google Play Store URL</span>
              </label>
              {playStoreUrl && (
                <a
                  href={playStoreUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[32px] px-2.5 py-1 rounded-lg text-3xs font-semibold text-brand-400 hover:text-brand-300 hover:bg-brand-500/10 flex items-center gap-1 transition-all active:scale-95"
                >
                  <span>{t('appset.open')}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            <input
              type="url"
              dir="ltr"
              placeholder="https://play.google.com/store/apps/details?id=..."
              value={playStoreUrl}
              onChange={e => updateField(playKey, e.target.value, storeAliases(playKey, e.target.value))}
              className="input w-full min-h-[42px] rounded-xl px-3.5 text-xs font-mono font-medium"
            />
          </div>

          {/* App Store */}
          <div className="p-4 rounded-2xl bg-ink-950/60 border border-ink-800/80 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-2xs font-bold text-ink-200 flex items-center gap-2">
                <Globe className="w-4 h-4 text-sky-400" />
                <span>Apple App Store URL</span>
              </label>
              {appStoreUrl && (
                <a
                  href={appStoreUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[32px] px-2.5 py-1 rounded-lg text-3xs font-semibold text-brand-400 hover:text-brand-300 hover:bg-brand-500/10 flex items-center gap-1 transition-all active:scale-95"
                >
                  <span>{t('appset.open')}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            <input
              type="url"
              dir="ltr"
              placeholder="https://apps.apple.com/app/..."
              value={appStoreUrl}
              onChange={e => updateField(iosKey, e.target.value, storeAliases(iosKey, e.target.value))}
              className="input w-full min-h-[42px] rounded-xl px-3.5 text-xs font-mono font-medium"
            />
          </div>
        </div>
      </div>

      {/* ── SECTION 4: INSTANT PUSH NOTIFICATIONS BROADCAST (إرسال الإشعارات الفورية للمستخدمين) ── */}
      <div className="card p-5 sm:p-6 rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-950/20 via-ink-900/90 to-ink-950/90 backdrop-blur-md space-y-5 shadow-soft">
        <div className="flex items-center justify-between border-b border-ink-800/80 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shadow-sm">
              <Bell className="w-5 h-5 animate-bounce" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-ink-100 flex items-center gap-2">
                <span>{t('appset.broadcast_push_notification_to_appnameen', { appNameAr, appNameEn })}</span>
                <span className="text-3xs font-bold px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  FCM Push & In-App
                </span>
              </h3>
              <p className="text-2xs text-ink-400 mt-0.5">
                {t('appset.broadcast_instant_push_alerts_that')}
              </p>
            </div>
          </div>
        </div>

        {/* Quick Pre-fill Template Pills */}
        <div>
          <label className="block text-2xs font-semibold text-ink-300 uppercase tracking-wider mb-2.5">
            {t('appset.quick_pre_fill_templates')}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {[
              {
                label: t('appset.tmpl_update'),
                titleAr: 'تحديث جديد متوفر الآن! 🚀',
                bodyAr: `قم بتحديث تطبيق ${appNameAr} الآن للاستمتاع بأحدث الميزات الحصرية وسرعة الأداء الفائقة.`,
                titleEn: 'New Update Available Now! 🚀',
                bodyEn: `Update ${appNameEn || appNameAr} now to enjoy the latest exclusive features and lightning-fast performance.`,
              },
              {
                label: t('appset.tmpl_offer'),
                titleAr: 'عرض حصري لفترة محدودة! 🎁',
                bodyAr: `استمتع بخصم خاص وحصري على باقات الاشتراك في ${appNameAr}. افتح التطبيق الآن للاستفادة من العرض!`,
                titleEn: 'Exclusive Limited-Time Offer! 🎁',
                bodyEn: `Enjoy a special exclusive discount on subscription plans in ${appNameEn || appNameAr}. Open the app now to claim your offer!`,
              },
              {
                label: t('appset.tmpl_tip'),
                titleAr: 'نصيحة مهمة لزيادة نجاحك 💡',
                bodyAr: `اكتشف كيف يمكنك مضاعفة نتائجك ومشاركاتك بخطوات بسيطة وفعالة عبر ${appNameAr}.`,
                titleEn: 'Pro Tip to Boost Your Success 💡',
                bodyEn: `Discover how to maximize your results and reach with simple, effective steps in ${appNameEn || appNameAr}.`,
              },
              {
                label: t('appset.tmpl_maintenance'),
                titleAr: 'تنبيه صيانة وتحسينات أمنية ⚠️',
                bodyAr: 'نقوم حالياً ببعض التحسينات الدورية السريعة لضمان أفضل استقرار وسرعة فائقة لخدمتك.',
                titleEn: 'Scheduled Maintenance & Upgrades ⚠️',
                bodyEn: `We are performing routine system upgrades to ensure maximum performance and stability for ${appNameEn || appNameAr}.`,
              },
            ].map((tmpl, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setNotifTitleAr(tmpl.titleAr);
                  setNotifBodyAr(tmpl.bodyAr);
                  setNotifTitleEn(tmpl.titleEn);
                  setNotifBodyEn(tmpl.bodyEn);
                }}
                className="min-h-[38px] text-2xs px-3.5 py-2 rounded-xl bg-ink-850 hover:bg-amber-500/20 hover:text-amber-200 hover:border-amber-500/40 border border-ink-750 text-ink-300 transition-all font-semibold active:scale-95 cursor-pointer shadow-sm"
              >
                {tmpl.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          {/* Notification Form (3 cols) */}
          <div className="lg:col-span-3 space-y-4">
            {/* Arabic Card */}
            <div className="p-4 rounded-2xl bg-ink-900/80 border border-ink-800/80 space-y-3.5 shadow-sm">
              <div className="flex items-center justify-between pb-2.5 border-b border-ink-800/80">
                <span className="flex items-center gap-2 text-xs font-bold text-ink-200">
                  <span className="text-sm">🇸🇦</span>
                  <span>{t('appset.arabic_version_for_arabic_users')}</span>
                </span>
                <span className="text-3xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-bold">
                  RTL Target
                </span>
              </div>

              <div>
                <label className="block text-2xs font-semibold text-ink-300 mb-1.5">
                  {t('appset.arabic_title')} <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  dir="rtl"
                  placeholder="مثال: عرض خاص ومميز ينتظرك اليوم! 🎉"
                  value={notifTitleAr}
                  onChange={e => setNotifTitleAr(e.target.value)}
                  className="input w-full min-h-[42px] rounded-xl px-3.5 text-xs font-semibold"
                />
              </div>

              <div>
                <label className="block text-2xs font-semibold text-ink-300 mb-1.5">
                  {t('appset.arabic_body')} <span className="text-rose-400">*</span>
                </label>
                <textarea
                  dir="rtl"
                  placeholder="اكتب الرسالة التي ستصل للعملاء على شاشة هاتفهم باللغة العربية..."
                  value={notifBodyAr}
                  onChange={e => setNotifBodyAr(e.target.value)}
                  className="input w-full rounded-xl p-3 text-xs leading-relaxed resize-none min-h-[72px]"
                />
              </div>
            </div>

            {/* English Card */}
            <div className="p-4 rounded-2xl bg-ink-900/80 border border-ink-800/80 space-y-3.5 shadow-sm">
              <div className="flex items-center justify-between pb-2.5 border-b border-ink-800/80">
                <span className="flex items-center gap-2 text-xs font-bold text-ink-200">
                  <span className="text-sm">🇬🇧</span>
                  <span>{t('appset.english_version_for_english_users')}</span>
                </span>
                <span className="text-3xs px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-400 border border-sky-500/30 font-bold">
                  LTR Target
                </span>
              </div>

              <div>
                <label className="block text-2xs font-semibold text-ink-300 mb-1.5">
                  {t('appset.english_title')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  placeholder="e.g. Special offer just for you! 🎉"
                  value={notifTitleEn}
                  onChange={e => setNotifTitleEn(e.target.value)}
                  className="input w-full min-h-[42px] rounded-xl px-3.5 text-xs font-semibold"
                />
              </div>

              <div>
                <label className="block text-2xs font-semibold text-ink-300 mb-1.5">
                  {t('appset.english_body')}
                </label>
                <textarea
                  dir="ltr"
                  placeholder="Enter the English notification message that will appear on lockscreens..."
                  value={notifBodyEn}
                  onChange={e => setNotifBodyEn(e.target.value)}
                  className="input w-full rounded-xl p-3 text-xs leading-relaxed resize-none min-h-[72px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-2xs font-semibold text-ink-300 mb-1.5">
                  {t('appset.target_audience')}
                </label>
                <select
                  value={notifTarget}
                  onChange={e => setNotifTarget(e.target.value as 'all' | 'subscribers' | 'free')}
                  className="input w-full min-h-[42px] rounded-xl px-3.5 text-xs font-medium cursor-pointer"
                >
                  <option value="all">{t('appset.all_app_users_broadcast')}</option>
                  <option value="subscribers">{t('appset.active_subscribers_only')}</option>
                  <option value="free">{t('appset.free_tier_users_only')}</option>
                </select>
              </div>

              <div>
                <label className="block text-2xs font-semibold text-ink-300 mb-1.5">
                  {t('appset.deep_link_url_optional')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  placeholder="app://offers | https://..."
                  value={notifDeepLink}
                  onChange={e => setNotifDeepLink(e.target.value)}
                  className="input w-full min-h-[42px] rounded-xl px-3.5 text-xs font-mono"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleSendNotification}
              disabled={sendingNotif || (!notifTitleAr.trim() && !notifTitleEn.trim())}
              className="btn-primary min-h-[46px] w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-ink-950 font-bold shadow-lg shadow-amber-500/20 active:scale-[0.98] disabled:opacity-50 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {sendingNotif ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t('appset.broadcasting_bilingual_notification')}</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>{t('appset.broadcast_bilingual_notification_to_appnameen', { appNameAr, appNameEn })}</span>
                </>
              )}
            </button>
          </div>

          {/* Interactive Mobile Lockscreen Preview (2 cols) */}
          <div className="lg:col-span-2 flex flex-col justify-between p-5 rounded-2xl bg-ink-950/80 border border-ink-800/90 shadow-2xl">
            <div>
              <div className="flex items-center justify-between pb-3.5 border-b border-ink-800/80 mb-4">
                <span className="flex items-center gap-1.5 text-amber-400 font-bold text-2xs">
                  <Smartphone className="w-4 h-4" />
                  <span>{t('appset.phone_lockscreen_preview')}</span>
                </span>
                
                {/* Preview Language Toggle */}
                <div className="flex items-center bg-ink-900 rounded-xl p-1 border border-ink-800 text-3xs">
                  <button
                    type="button"
                    onClick={() => setPreviewLang('ar')}
                    className={`min-h-[28px] px-2.5 py-0.5 rounded-lg font-bold transition-all active:scale-95 cursor-pointer ${
                      previewLang === 'ar' ? 'bg-amber-500 text-ink-950 shadow-sm' : 'text-ink-400 hover:text-ink-200'
                    }`}
                  >
                    🇸🇦 العربية
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewLang('en')}
                    className={`min-h-[28px] px-2.5 py-0.5 rounded-lg font-bold transition-all active:scale-95 cursor-pointer ${
                      previewLang === 'en' ? 'bg-amber-500 text-ink-950 shadow-sm' : 'text-ink-400 hover:text-ink-200'
                    }`}
                  >
                    🇬🇧 English
                  </button>
                </div>
              </div>

              {/* Realistic Mobile Push Banner */}
              <div className="p-4 rounded-xl bg-ink-900/95 border border-amber-500/30 shadow-xl backdrop-blur-md space-y-2.5 relative overflow-hidden group">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0 text-3xs shadow-sm">
                      {icon || <Bell className="w-3.5 h-3.5" />}
                    </div>
                    <span className="text-2xs font-bold text-ink-200 tracking-tight">
                      {previewLang === 'ar' ? (appNameAr || appNameEn) : (appNameEn || appNameAr)}
                    </span>
                  </div>
                  <span className="text-3xs text-ink-500 font-mono">
                    {previewLang === 'ar' ? 'الآن' : 'now'}
                  </span>
                </div>

                <div className="space-y-1 text-start" dir={previewLang === 'ar' ? 'rtl' : 'ltr'}>
                  <p className="text-xs font-bold text-white line-clamp-1">
                    {previewLang === 'ar'
                      ? (notifTitleAr.trim() || notifTitleEn.trim() || 'عنوان الإشعار بالعربية يظهر هنا')
                      : (notifTitleEn.trim() || notifTitleAr.trim() || 'Notification Title in English')}
                  </p>
                  <p className="text-2xs text-ink-300 line-clamp-2 leading-relaxed">
                    {previewLang === 'ar'
                      ? (notifBodyAr.trim() || notifBodyEn.trim() || 'نص الإشعار بالعربية سيصل للمستخدمين الذين لغة تطبيقهم عربية...')
                      : (notifBodyEn.trim() || notifBodyAr.trim() || 'Notification body will be delivered to users whose app is in English...')}
                  </p>
                </div>
              </div>
            </div>

            <p className="text-3xs text-ink-500 text-center mt-4">
              {t('appset.arabic_users_receive_arabic_copy')}
            </p>
          </div>
        </div>

        {historyError && (
          <p role="alert" className="text-2xs text-danger-300 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{historyError}</span>
            <button type="button" onClick={loadNotificationHistory} className="underline ms-1">{t('state.try_again')}</button>
          </p>
        )}

        {/* Recent Notification Dispatch History */}
        {notifHistory.length > 0 && (
          <div className="pt-4 border-t border-ink-800/80 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-ink-200 flex items-center gap-1.5">
                <History className="w-4 h-4 text-ink-400" />
                <span>{t('appset.recent_dispatched_notifications')}</span>
              </h4>
              <span className="text-3xs font-mono text-ink-400 font-bold">
                {notifHistory.length} {t('appset.sent')}
              </span>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto pe-1">
              {notifHistory.map((item, idx) => (
                <div
                  key={item.id || idx}
                  className="p-3 rounded-xl bg-ink-950/60 border border-ink-800/80 flex items-center justify-between text-xs hover:border-ink-700 transition-all"
                >
                  <div className="space-y-0.5 min-w-0 flex-1 pe-3">
                    <p className="font-bold text-ink-100 truncate">{item.title}</p>
                    <p className="text-2xs text-ink-400 truncate">{item.body}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-3xs">
                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{t('appset.delivered')}</span>
                    </span>
                    <span className="text-ink-500 font-mono">
                      {item.sent_at ? new Date(item.sent_at).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Save Bar */}
      <div className="flex items-center justify-between gap-4 pt-4 border-t border-ink-800/80">
        <div className="flex items-center gap-2">
          {autoSaveStatus === 'saving' && (
            <span className="flex items-center gap-1.5 text-xs text-brand-400 animate-pulse font-medium">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{t('appset.saving_to_server')}</span>
            </span>
          )}
          {autoSaveStatus === 'saved' && (
            <span className="flex items-center gap-1.5 text-xs text-success-400 font-medium">
              <CheckCircle2 className="w-4 h-4" />
              <span>{t('appset.all_settings_synced')}</span>
            </span>
          )}
        </div>
        <button
          onClick={handleManualSave}
          disabled={saving}
          className="btn-primary min-h-[44px] px-6 py-2.5 rounded-xl font-bold active:scale-95 transition-all shadow-md cursor-pointer flex items-center gap-2"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>{saving ? t('common.saving') : (t('appset.save_app_settings'))}</span>
        </button>
      </div>
    </div>
  );
}
