import { useMemo, useState } from 'react';
import {
  Link2, ExternalLink, Copy, Check, Search, UtensilsCrossed, Heart, Store,
  FileText, QrCode, Globe2, Sparkles, Tag,
} from 'lucide-react';
import { PageHeader } from '@/components/Layout';
import { useLocale } from '@/context/LocaleContext';
import { useRole } from '@/context/RoleContext';
import { useToast } from '@/context/ToastContext';

type RouteTag = 'landing' | 'demo' | 'get_started' | 'portal' | 'app' | 'legal';

interface AppRouteItem {
  id: string;
  labelAr: string;
  labelEn: string;
  descAr: string;
  descEn: string;
  url: string;
  tag: RouteTag;
  supportsRef?: boolean;
  ownerOnly?: boolean;
}

interface AppRouteGroup {
  appId: 'digital_menu' | 'dawaty' | 'local_store' | 'cv_maker' | 'qr_me' | 'ouonex';
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  accentClass: string;
  icon: React.ReactNode;
  routes: AppRouteItem[];
}

const TAG_META: Record<RouteTag, { ar: string; en: string; cls: string }> = {
  landing: { ar: 'صفحة هبوط', en: 'Landing', cls: 'bg-brand-500/15 text-brand-300 border-brand-500/30' },
  demo: { ar: 'تجريبي (Demo)', en: 'Demo', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  get_started: { ar: 'إنشاء حساب / بدء', en: 'Get Started', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  portal: { ar: 'لوحة / دخول', en: 'Portal', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  app: { ar: 'تطبيق المتجر', en: 'Store App', cls: 'bg-purple-500/15 text-purple-300 border-purple-500/30' },
  legal: { ar: 'قانوني / نظام', en: 'Legal / System', cls: 'bg-ink-700/40 text-ink-300 border-ink-600/40' },
};

const ROUTE_GROUPS: AppRouteGroup[] = [
  {
    appId: 'digital_menu',
    titleAr: 'المنيو الإلكتروني والمطاعم',
    titleEn: 'Digital Menu & Restaurants',
    subtitleAr: 'بوابة المنيو، المنيو التجريبي، تسجيل المطاعم، وتطبيق أصحاب المطاعم',
    subtitleEn: 'Storefront portal, live demo menu, owner signup & mobile app',
    accentClass: 'text-amber-400 bg-amber-500/10 border-amber-500/25',
    icon: <UtensilsCrossed className="w-5 h-5" />,
    routes: [
      {
        id: 'menu-landing',
        labelAr: 'بوابة المنيو الإلكتروني (Landing Page)',
        labelEn: 'Digital Menu Portal (Landing)',
        descAr: 'الصفحة الرئيسية لعرض المنصة للعملاء والمطاعم',
        descEn: 'Main public portal for restaurants and customers',
        url: 'https://menu.ouonex.com',
        tag: 'landing',
        supportsRef: true,
      },
      {
        id: 'menu-demo',
        labelAr: 'المنيو التجريبي التفاعلي (Live Demo)',
        labelEn: 'Interactive Live Demo Menu',
        descAr: 'منيو تجريبي جاهز لعرضه على أصحاب المطاعم أثناء البيع',
        descEn: 'Ready-to-show interactive menu demo for restaurant pitches',
        url: 'https://menu.ouonex.com/demo',
        tag: 'demo',
      },
      {
        id: 'menu-signup',
        labelAr: 'إنشاء حساب مطعم جديد (Get Started / Signup)',
        labelEn: 'Restaurant Owner Signup (Get Started)',
        descAr: 'رابط التسجيل المباشر لإنشاء منيو جديد بفترة تجريبية 14 يوم',
        descEn: 'Direct signup page to create a new restaurant menu with 14-day trial',
        url: 'https://digitalmenu.ouonex.com/signup',
        tag: 'get_started',
        supportsRef: true,
      },
      {
        id: 'menu-owner-login',
        labelAr: 'دخول لوحة صاحب المطعم (Owner Web)',
        labelEn: 'Restaurant Owner Web Login',
        descAr: 'إدارة المنيو والأقسام والطلبات من الويب مباشرة',
        descEn: 'Manage menu items, categories and settings from the web',
        url: 'https://digitalmenu.ouonex.com/login',
        tag: 'portal',
      },
      {
        id: 'menu-play',
        labelAr: 'تطبيق المنيو على Google Play',
        labelEn: 'Digital Menu on Google Play',
        descAr: 'تحميل تطبيق إدارة المنيو لأجهزة أندرويد',
        descEn: 'Download the Android restaurant owner app',
        url: 'https://play.google.com/store/apps/details?id=com.ouonex.digital_menu',
        tag: 'app',
      },
      {
        id: 'menu-privacy',
        labelAr: 'سياسة الخصوصية — المنيو الإلكتروني',
        labelEn: 'Privacy Policy — Digital Menu',
        descAr: 'صفحة سياسة الخصوصية الرسمية للتطبيق',
        descEn: 'Official privacy policy page',
        url: 'https://api.ouonex.com/privacy/digital-menu',
        tag: 'legal',
      },
    ],
  },
  {
    appId: 'dawaty',
    titleAr: 'منصة دعوتي الإلكترونية',
    titleEn: 'Dawaty Digital Invitations',
    subtitleAr: 'صفحة الدعوات الرقمية، تطبيق أندرويد، وسياسة الخصوصية',
    subtitleEn: 'Interactive invitation portal, Android app & privacy policy',
    accentClass: 'text-rose-400 bg-rose-500/10 border-rose-500/25',
    icon: <Heart className="w-5 h-5" />,
    routes: [
      {
        id: 'dawaty-landing',
        labelAr: 'بوابة دعوتي (Landing / Web)',
        labelEn: 'Dawaty Public Web Portal',
        descAr: 'الموقع الرسمي لعرض الدعوات الرقمية الفاخرة',
        descEn: 'Official web portal for interactive digital invitations',
        url: 'https://dawety.ouonex.com',
        tag: 'landing',
        supportsRef: true,
      },
      {
        id: 'dawaty-play',
        labelAr: 'تطبيق دعوتي على Google Play',
        labelEn: 'Dawaty on Google Play',
        descAr: 'تحميل تطبيق تصميم الدعوات لأجهزة أندرويد',
        descEn: 'Download the Dawaty Android app',
        url: 'https://play.google.com/store/apps/details?id=com.ouonex.dawety',
        tag: 'app',
      },
      {
        id: 'dawaty-privacy',
        labelAr: 'سياسة الخصوصية — دعوتي',
        labelEn: 'Privacy Policy — Dawaty',
        descAr: 'صفحة سياسة الخصوصية الرسمية لتطبيق دعوتي',
        descEn: 'Official privacy policy page for Dawaty',
        url: 'https://api.ouonex.com/privacy/dawaty',
        tag: 'legal',
      },
    ],
  },
  {
    appId: 'local_store',
    titleAr: 'متجر البراندات (براندك)',
    titleEn: 'Local Brand Store (Brandak)',
    subtitleAr: 'صفحة الهبوط، إنشاء متجر جديد، لوحة التاجر، وصفحات الخصوصية',
    subtitleEn: 'Landing page, merchant onboarding, merchant portal & legal pages',
    accentClass: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/25',
    icon: <Store className="w-5 h-5" />,
    routes: [
      {
        id: 'brandak-landing',
        labelAr: 'الصفحة الرئيسية — براندك (Landing Page)',
        labelEn: 'Brandak Landing Page',
        descAr: 'صفحة التعريف بمنصة المتاجر الإلكترونية للبراندات المحلية',
        descEn: 'Main landing page for local brand online stores',
        url: 'https://brandak.ouonex.com',
        tag: 'landing',
        supportsRef: true,
      },
      {
        id: 'brandak-register',
        labelAr: 'إنشاء متجر جديد (Get Started / Register)',
        labelEn: 'Create Merchant Store (Get Started)',
        descAr: 'رابط تسجيل تاجر جديد وإنشاء متجره الإلكتروني مباشرة',
        descEn: 'Direct merchant signup and store creation flow',
        url: 'https://brandak.ouonex.com/merchant/register',
        tag: 'get_started',
        supportsRef: true,
      },
      {
        id: 'brandak-login',
        labelAr: 'دخول لوحة التاجر (Merchant Portal)',
        labelEn: 'Merchant Dashboard Login',
        descAr: 'بوابة دخول أصحاب المتاجر لإدارة المنتجات والطلبات',
        descEn: 'Merchant admin portal login',
        url: 'https://brandak.ouonex.com/merchant/login',
        tag: 'portal',
      },
      {
        id: 'brandak-privacy',
        labelAr: 'سياسة الخصوصية — براندك',
        labelEn: 'Privacy Policy — Brandak',
        descAr: 'صفحة سياسة الخصوصية لمنصة براندك',
        descEn: 'Official privacy policy page',
        url: 'https://brandak.ouonex.com/privacy',
        tag: 'legal',
      },
      {
        id: 'brandak-delete',
        labelAr: 'صفحة طلب حذف الحساب — براندك',
        labelEn: 'Account Deletion Page — Brandak',
        descAr: 'رابط طلب حذف حسابات المستخدمين (متطلب Google Play)',
        descEn: 'Public account deletion request page',
        url: 'https://brandak.ouonex.com/delete-account',
        tag: 'legal',
      },
    ],
  },
  {
    appId: 'cv_maker',
    titleAr: 'صانع السيرة الذاتية (CV Maker)',
    titleEn: 'CV Maker Studio',
    subtitleAr: 'رابط التطبيق على المتجر وصفحة الخصوصية',
    subtitleEn: 'Store listing and privacy policy',
    accentClass: 'text-blue-400 bg-blue-500/10 border-blue-500/25',
    icon: <FileText className="w-5 h-5" />,
    routes: [
      {
        id: 'cv-play',
        labelAr: 'تطبيق CV Maker على Google Play',
        labelEn: 'CV Maker on Google Play',
        descAr: 'تحميل تطبيق إنشاء السير الذاتية الاحترافية لأندرويد',
        descEn: 'Download the CV Maker Android app',
        url: 'https://play.google.com/store/apps/details?id=com.softwareorinted.cvmaker',
        tag: 'app',
      },
      {
        id: 'cv-privacy',
        labelAr: 'سياسة الخصوصية — CV Maker',
        labelEn: 'Privacy Policy — CV Maker',
        descAr: 'صفحة سياسة الخصوصية الرسمية للتطبيق',
        descEn: 'Official privacy policy page',
        url: 'https://api.ouonex.com/privacy/cv-maker',
        tag: 'legal',
      },
    ],
  },
  {
    appId: 'qr_me',
    titleAr: 'الباركود الذكي (QR Me)',
    titleEn: 'QR Me Barcode',
    subtitleAr: 'روابط منصة الباركود الذكي وصفحة الخصوصية',
    subtitleEn: 'QR Me links and legal page',
    accentClass: 'text-purple-400 bg-purple-500/10 border-purple-500/25',
    icon: <QrCode className="w-5 h-5" />,
    routes: [
      {
        id: 'qr-privacy',
        labelAr: 'سياسة الخصوصية — QR Me',
        labelEn: 'Privacy Policy — QR Me',
        descAr: 'صفحة سياسة الخصوصية الرسمية لتطبيق QR Me',
        descEn: 'Official privacy policy page for QR Me',
        url: 'https://api.ouonex.com/privacy/qr-me',
        tag: 'legal',
      },
    ],
  },
  {
    appId: 'ouonex',
    titleAr: 'روابط OUONEX العامة',
    titleEn: 'OUONEX Corporate & Platform',
    subtitleAr: 'الموقع الرسمي للشركة، لوحة التحكم، والروابط العامة',
    subtitleEn: 'Official corporate website, dashboard and platform utilities',
    accentClass: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/25',
    icon: <Globe2 className="w-5 h-5" />,
    routes: [
      {
        id: 'ouonex-home',
        labelAr: 'الموقع الرسمي — OUONEX (Landing Page)',
        labelEn: 'OUONEX Official Website',
        descAr: 'الصفحة التعريفية الرئيسية للشركة وجميع المنتجات',
        descEn: 'Main corporate landing page showcasing all products',
        url: 'https://ouonex.com',
        tag: 'landing',
      },
      {
        id: 'ouonex-dashboard',
        labelAr: 'لوحة التحكم المركزية (Dashboard)',
        labelEn: 'Central Admin Dashboard',
        descAr: 'رابط الدخول المباشر للوحة التحكم',
        descEn: 'Direct login URL for Ouonex Dashboard',
        url: 'https://dashboard.ouonex.com',
        tag: 'portal',
      },
      {
        id: 'ouonex-datausage',
        labelAr: 'تطبيق Data Usage Tracker على Google Play',
        labelEn: 'Data Usage Tracker on Google Play',
        descAr: 'رابط تطبيق متابعة استهلاك البيانات على المتجر',
        descEn: 'Android store listing for Data Usage Tracker',
        url: 'https://play.google.com/store/apps/details?id=com.ouonex.datausage',
        tag: 'app',
        ownerOnly: true,
      },
      {
        id: 'ouonex-app-ads',
        labelAr: 'ملف التحقق من AdMob (app-ads.txt)',
        labelEn: 'AdMob Verification File (app-ads.txt)',
        descAr: 'ملف التحقق الرسمي لإعلانات AdMob على الدومين الرئيسي',
        descEn: 'Authorized sellers file for Google AdMob verification',
        url: 'https://ouonex.com/app-ads.txt',
        tag: 'legal',
        ownerOnly: true,
      },
    ],
  },
];

export function RoutesHub() {
  const { locale } = useLocale();
  const { isOwner, assignedApps, referralCode } = useRole();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [activeApp, setActiveApp] = useState<string>('all');
  const [attachRef, setAttachRef] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const visibleGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ROUTE_GROUPS
      .filter(g => g.appId === 'ouonex' || isOwner || assignedApps.includes(g.appId))
      .filter(g => activeApp === 'all' || g.appId === activeApp)
      .map(g => ({
        ...g,
        routes: g.routes
          .filter(r => isOwner || !r.ownerOnly)
          .filter(r => {
            if (!q) return true;
            return (
              r.labelAr.toLowerCase().includes(q) ||
              r.labelEn.toLowerCase().includes(q) ||
              r.descAr.toLowerCase().includes(q) ||
              r.descEn.toLowerCase().includes(q) ||
              r.url.toLowerCase().includes(q)
            );
          }),
      }))
      .filter(g => g.routes.length > 0);
  }, [isOwner, assignedApps, activeApp, search]);

  const filterButtons = useMemo(() => {
    return ROUTE_GROUPS.filter(g => g.appId === 'ouonex' || isOwner || assignedApps.includes(g.appId));
  }, [isOwner, assignedApps]);

  const resolveUrl = (item: AppRouteItem): string => {
    if (!isOwner && referralCode && attachRef && item.supportsRef) {
      const sep = item.url.includes('?') ? '&' : '?';
      return `${item.url}${sep}ref=${encodeURIComponent(referralCode)}`;
    }
    return item.url;
  };

  const handleCopy = (item: AppRouteItem) => {
    const finalUrl = resolveUrl(item);
    navigator.clipboard?.writeText(finalUrl);
    setCopiedId(item.id);
    toast.success(locale === 'ar' ? 'تم نسخ الرابط' : 'Link copied', finalUrl);
    setTimeout(() => setCopiedId(prev => (prev === item.id ? null : prev)), 1800);
  };

  return (
    <div className="space-y-6 pb-10 animate-fade-in">
      <PageHeader
        title={locale === 'ar' ? 'دليل الروابط والمسارات' : 'Links & Routes Hub'}
        description={
          locale === 'ar'
            ? 'جميع روابط صفحات الهبوط، الديمو، إنشاء الحسابات، والمتاجر لكل تطبيق في مكان واحد.'
            : 'All landing pages, live demos, signup flows, and store links organized per app.'
        }
        icon={<Link2 className="w-5 h-5" />}
      />

      {/* Employee Referral Toggle Banner */}
      {!isOwner && referralCode && (
        <div className="p-4 rounded-2xl bg-brand-500/10 border border-brand-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-brand-500/20 flex items-center justify-center text-brand-300 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-ink-100">
                {locale === 'ar'
                  ? `إرفاق كودك (${referralCode}) تلقائياً مع روابط التسجيل والهبوط`
                  : `Auto-attach your code (${referralCode}) to signup & landing links`}
              </p>
              <p className="text-2xs text-ink-400">
                {locale === 'ar'
                  ? 'أي عميل يفتح الرابط ويسجل منه هيتسند لحسابك مباشرة.'
                  : 'Any client who signs up through these links is automatically assigned to you.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAttachRef(v => !v)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all shrink-0 cursor-pointer ${
              attachRef
                ? 'bg-brand-500 text-white border-brand-400'
                : 'bg-ink-900 text-ink-400 border-ink-700 hover:text-ink-200'
            }`}
          >
            {attachRef
              ? (locale === 'ar' ? 'مُفعّل ✓' : 'Enabled ✓')
              : (locale === 'ar' ? 'غير مُفعّل' : 'Disabled')}
          </button>
        </div>
      )}

      {/* Search & App Filter Pills */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-ink-900/80 border border-ink-800/80 overflow-x-auto scrollbar-none">
          <button
            type="button"
            onClick={() => setActiveApp('all')}
            className={`px-3.5 min-h-[38px] text-xs font-semibold rounded-xl shrink-0 transition-all cursor-pointer ${
              activeApp === 'all'
                ? 'bg-ink-800 text-brand-300 border border-ink-700/60'
                : 'text-ink-400 hover:text-ink-200'
            }`}
          >
            {locale === 'ar' ? 'الكل' : 'All'}
          </button>
          {filterButtons.map(g => (
            <button
              key={g.appId}
              type="button"
              onClick={() => setActiveApp(g.appId)}
              className={`px-3.5 min-h-[38px] text-xs font-semibold rounded-xl shrink-0 transition-all cursor-pointer ${
                activeApp === g.appId
                  ? 'bg-ink-800 text-brand-300 border border-ink-700/60'
                  : 'text-ink-400 hover:text-ink-200'
              }`}
            >
              {locale === 'ar' ? g.titleAr : g.titleEn}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-ink-500 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={locale === 'ar' ? 'ابحث باسم المسار أو الرابط...' : 'Search route or URL...'}
            className="input w-full ps-10 min-h-[42px] rounded-xl text-xs"
          />
        </div>
      </div>

      {/* Groups */}
      <div className="space-y-6">
        {visibleGroups.map(group => (
          <div
            key={group.appId}
            className="card p-5 rounded-2xl border border-ink-800/80 bg-ink-900/50 space-y-4"
          >
            <div className="flex items-center gap-3 pb-3 border-b border-ink-800/70">
              <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${group.accentClass}`}>
                {group.icon}
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-ink-100">
                  {locale === 'ar' ? group.titleAr : group.titleEn}
                </h3>
                <p className="text-2xs text-ink-400">
                  {locale === 'ar' ? group.subtitleAr : group.subtitleEn}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {group.routes.map(item => {
                const finalUrl = resolveUrl(item);
                const tag = TAG_META[item.tag];
                const isCopied = copiedId === item.id;
                return (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl bg-ink-950/70 border border-ink-800/80 hover:border-ink-700 transition-all flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold text-ink-100 leading-snug">
                          {locale === 'ar' ? item.labelAr : item.labelEn}
                        </p>
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-3xs font-semibold border shrink-0 ${tag.cls}`}>
                          <Tag className="w-2.5 h-2.5" />
                          {locale === 'ar' ? tag.ar : tag.en}
                        </span>
                      </div>
                      <p className="text-2xs text-ink-400">
                        {locale === 'ar' ? item.descAr : item.descEn}
                      </p>
                      <p dir="ltr" className="text-3xs font-mono text-brand-300/90 truncate bg-ink-900/90 px-2.5 py-1.5 rounded-lg border border-ink-800/80">
                        {finalUrl}
                      </p>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(item)}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-lg bg-ink-850 hover:bg-ink-800 text-ink-200 border border-ink-750 text-2xs font-semibold transition-all cursor-pointer"
                      >
                        {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{isCopied ? (locale === 'ar' ? 'تم النسخ' : 'Copied') : (locale === 'ar' ? 'نسخ' : 'Copy')}</span>
                      </button>
                      <a
                        href={finalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-lg bg-brand-500/15 hover:bg-brand-500/25 text-brand-300 border border-brand-500/30 text-2xs font-bold transition-all"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>{locale === 'ar' ? 'فتح' : 'Open'}</span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
