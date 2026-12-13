const EGP = new Intl.NumberFormat('en-EG', {
  style: 'currency',
  currency: 'EGP',
  maximumFractionDigits: 0,
});

const EGP_precise = new Intl.NumberFormat('en-EG', {
  style: 'currency',
  currency: 'EGP',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const number_fmt = new Intl.NumberFormat('en-US');

export function egp(n: number, precise = false): string {
  return precise ? EGP_precise.format(n) : EGP.format(n);
}

/**
 * DASH-05: format an amount with the record's own currency (falls back to EGP).
 * Never assume EGP when the record carries a currency (SAR, AED, USD...).
 */
const moneyCache = new Map<string, Intl.NumberFormat>();
export function money(n: number | string | null | undefined, currency?: string | null, opts?: { precise?: boolean; maxFraction?: number }): string {
  const value = typeof n === 'string' ? Number(n) : (n ?? 0);
  const cur = (currency || 'EGP').toUpperCase();
  const minF = opts?.precise ? 2 : 0;
  const maxF = opts?.maxFraction ?? (opts?.precise ? 2 : 0);
  const key = `${cur}|${minF}|${maxF}`;
  let fmt = moneyCache.get(key);
  if (!fmt) {
    try {
      fmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, minimumFractionDigits: minF, maximumFractionDigits: Math.max(minF, maxF) });
    } catch {
      fmt = new Intl.NumberFormat('en-US', { minimumFractionDigits: minF, maximumFractionDigits: Math.max(minF, maxF) });
      const f = fmt;
      return `${cur} ${f.format(Number.isFinite(value) ? value : 0)}`;
    }
    moneyCache.set(key, fmt);
  }
  return fmt.format(Number.isFinite(value) ? value : 0);
}

/** DASH-05: AI provider cost is billed in USD and is usually fractional (e.g. $0.0042). */
export function usd(n: number | null | undefined): string {
  const v = Number(n ?? 0);
  const abs = Math.abs(v);
  const digits = abs === 0 ? 2 : abs < 0.01 ? 4 : abs < 1 ? 3 : 2;
  return money(v, 'USD', { precise: true, maxFraction: digits });
}

/** Groups amounts by currency so mixed currencies are never summed together. */
export function sumByCurrency<T>(rows: T[], amount: (r: T) => number, currency: (r: T) => string | null | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) {
    const c = (currency(r) || 'EGP').toUpperCase();
    out[c] = (out[c] ?? 0) + (Number(amount(r)) || 0);
  }
  return out;
}

/** Renders a per-currency total map like "EGP 1,200 · SAR 300". */
export function formatCurrencyTotals(totals: Record<string, number>, compact = false): string {
  const entries = Object.entries(totals).filter(([, v]) => v !== 0);
  if (entries.length === 0) return money(0, 'EGP');
  return entries.map(([c, v]) => (compact ? compactMoney(v, c) : money(v, c))).join(' · ');
}

export function compactMoney(n: number, currency?: string | null): string {
  const cur = (currency || 'EGP').toUpperCase();
  if (Math.abs(n) >= 1_000_000) return `${cur} ${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `${cur} ${(n / 1_000).toFixed(1)}K`;
  return money(n, cur);
}

/** DASH-05: YYYY-MM-DD in the browser's local timezone (toISOString() is UTC and can be "yesterday"). */
export function localDateISO(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysLocalISO(days: number, from: Date = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  return localDateISO(d);
}

export function compactEGP(n: number): string {
  if (n >= 1_000_000) return `EGP ${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `EGP ${(n / 1_000).toFixed(1)}K`;
  return EGP.format(n);
}

export function num(n: number): string {
  return number_fmt.format(n);
}

export function compactNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return number_fmt.format(n);
}

export function pct(n: number, digits = 1): string {
  return `${n.toFixed(digits)}%`;
}

export function durationSec(ms?: number | null): string {
  if (ms === undefined || ms === null) return '—';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function date(iso: string): string {
  return new Date(iso).toLocaleDateString('en-EG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Africa/Cairo',
  });
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-EG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Cairo',
  });
}

export function timeAgo(iso: string, locale?: string): string {
  const isAr = locale ? locale === 'ar' : (typeof window !== 'undefined' && localStorage.getItem('ouonex-dashboard-locale') === 'ar');
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return isAr ? 'الآن' : 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) {
    if (!isAr) return `${m}m ago`;
    if (m === 1) return 'منذ دقيقة';
    if (m === 2) return 'منذ دقيقتين';
    if (m <= 10) return `منذ ${m} دقائق`;
    return `منذ ${m} دقيقة`;
  }
  const h = Math.floor(m / 60);
  if (h < 24) {
    if (!isAr) return `${h}h ago`;
    if (h === 1) return 'منذ ساعة';
    if (h === 2) return 'منذ ساعتين';
    if (h <= 10) return `منذ ${h} ساعات`;
    return `منذ ${h} ساعة`;
  }
  const d = Math.floor(h / 24);
  if (d < 30) {
    if (!isAr) return `${d}d ago`;
    if (d === 1) return 'منذ يوم';
    if (d === 2) return 'منذ يومين';
    if (d <= 10) return `منذ ${d} أيام`;
    return `منذ ${d} يوم`;
  }
  const mo = Math.floor(d / 30);
  if (mo < 12) {
    if (!isAr) return `${mo}mo ago`;
    if (mo === 1) return 'منذ شهر';
    if (mo === 2) return 'منذ شهرين';
    if (mo <= 10) return `منذ ${mo} أشهر`;
    return `منذ ${mo} شهر`;
  }
  const y = Math.floor(mo / 12);
  if (!isAr) return `${y}y ago`;
  if (y === 1) return 'منذ سنة';
  if (y === 2) return 'منذ سنتين';
  if (y <= 10) return `منذ ${y} سنوات`;
  return `منذ ${y} سنة`;
}

export function formatHealthName(h: { name: string; product?: string; name_ar?: string }, locale?: string): string {
  const isAr = locale ? locale === 'ar' : (typeof window !== 'undefined' && localStorage.getItem('ouonex-dashboard-locale') === 'ar');
  if (isAr) {
    if (h.name_ar) return `${h.name_ar} · ${h.name}`;
    if (h.product === 'digital_menu' || h.name.toLowerCase().includes('digital menu')) {
      return 'واجهة المنيو الرقمي (Digital Menu API)';
    }
    if (h.product === 'dawaty' || h.name.toLowerCase().includes('dawaty')) {
      return 'واجهة تطبيق دعوتي (Dawaty API)';
    }
    if (h.product === 'sms_gateway' || h.name.toLowerCase().includes('sms gateway')) {
      return 'هاتف بوابة الرسائل (SMS Gateway)';
    }
  }
  return h.name;
}

export function formatProductLabel(product: string, productAr?: string, locale?: string): string {
  const isAr = locale ? locale === 'ar' : (typeof window !== 'undefined' && localStorage.getItem('ouonex-dashboard-locale') === 'ar');
  if (isAr) {
    if (productAr) return `${productAr} (${product})`;
    switch (product) {
      case 'digital_menu':
        return 'المنيو الرقمي (digital_menu)';
      case 'dawaty':
        return 'دعوتي (dawaty)';
      case 'cv_maker':
        return 'منشئ السيرة الذاتية (cv_maker)';
      case 'qr_me':
        return 'باركود QR الذكي (qr_me)';
      case 'local_store':
        return 'متجر البراندات (local_store)';
      case 'sms_gateway':
        return 'بوابة الرسائل (sms_gateway)';
      default:
        return product;
    }
  }
  return product;
}

export function relativeDays(iso: string, locale?: string): string {
  const isAr = locale ? locale === 'ar' : (typeof window !== 'undefined' && localStorage.getItem('ouonex-dashboard-locale') === 'ar');
  const d = new Date(iso);
  const today = new Date();
  const diff = Math.ceil((d.getTime() - today.getTime()) / 86_400_000);
  if (isAr) {
    if (diff === 0) return 'اليوم (today)';
    if (diff === 1) return 'غداً (tomorrow)';
    if (diff === -1) return 'أمس (yesterday)';
    if (diff > 0) return `خلال ${diff} يوم (in ${diff} days)`;
    return `منذ ${Math.abs(diff)} يوم (${Math.abs(diff)} days ago)`;
  }
  if (diff === 0) return 'today';
  if (diff === 1) return 'tomorrow';
  if (diff === -1) return 'yesterday';
  if (diff > 0) return `in ${diff} days`;
  return `${Math.abs(diff)} days ago`;
}
