import { useState, useEffect, useCallback } from 'react';
import { UtensilsCrossed, Sparkles, ShoppingBag, AlertCircle, Store, CheckCircle2, ExternalLink, Globe2, Edit3, Save, X, Trash2, FileSpreadsheet, LogIn, Copy, Check, Users, Mail, Phone, Zap, Loader2, Settings, CalendarClock, MessageCircle, Eye } from 'lucide-react';
import { exportToCsv } from '@/lib/exportCsv';
import { api, errorMessage, ApiError } from '@/lib/api';
import type { Restaurant, RestaurantSubscription, Order, AIUsageSummary, RestaurantStatus, TeamMember } from '@/lib/types';
import { DataTable, type Column } from '@/components/DataTable';
import { FilterBar, type FilterItem } from '@/components/FilterBar';
import { Drawer } from '@/components/Drawer';
import { StatusBadge, PlanBadge } from '@/components/Badge';
import { KPICard } from '@/components/KPICard';
import { LineChart, BarChart, CHART_COLORS } from '@/components/Charts';
import { CardSkeleton } from '@/components/Skeleton';
import { ErrorState } from '@/components/EmptyState';
import { PageHeader } from '@/components/Layout';
import { num, money, usd, date, localDateISO, addDaysLocalISO } from '@/lib/format';
import { useLocale } from '@/context/LocaleContext';
import { useRole } from '@/context/RoleContext';
import { useToast } from '@/context/ToastContext';
import { AppUsersManager } from '@/components/AppUsersManager';
import { AppSettingsManager } from '@/components/AppSettingsManager';
import { useConfirm } from '@/components/ConfirmActionModal';

const MENU_BASE = 'https://menu.ouonex.com';

/** Normalises a toggle-publish/update response into a partial Restaurant (C11/DASH-03). */
function publishPatch(d: Record<string, unknown> | undefined | null): Partial<Restaurant> {
  if (!d || typeof d !== 'object') return {};
  const patch: Partial<Restaurant> = {};
  const pub = d.menu_published ?? d.is_menu_published;
  if (typeof pub === 'boolean') patch.menu_published = pub;
  else if (pub === 0 || pub === 1) patch.menu_published = pub === 1;
  if (typeof d.status === 'string') patch.status = d.status as RestaurantStatus;
  if (d.subscription && typeof d.subscription === 'object') patch.subscription = d.subscription as Restaurant['subscription'];
  return patch;
}

/** A menu is publicly reachable only when published AND the restaurant is active (C9). */
function isPubliclyLive(r: Restaurant): boolean {
  return !!r.menu_published && r.status === 'active' && r.subscription?.lifecycle_state !== 'expired';
}


type SubTab = 'restaurants' | 'users' | 'ai' | 'orders' | 'settings';

export function DigitalMenu() {
  const { t } = useLocale();
  const { can } = useRole();
  const canViewAi = can('ai_usage');
  const canViewAppSettings = can('app_settings') || can('settings');
  const [tab, setTab] = useState<SubTab>('restaurants');
  const visibleTabs = ([
    { key: 'restaurants' as const, label: t('menu.tab_restaurants'), icon: <Store className="w-4 h-4" /> },
    { key: 'users' as const, label: t('menu.tab_users'), icon: <Users className="w-4 h-4" /> },
    ...(canViewAi ? [{ key: 'ai' as const, label: t('menu.tab_ai'), icon: <Sparkles className="w-4 h-4" /> }] : []),
    { key: 'orders' as const, label: t('menu.tab_orders'), icon: <ShoppingBag className="w-4 h-4" /> },
    ...(canViewAppSettings ? [{ key: 'settings' as const, label: t('menu.tab_settings'), icon: <Settings className="w-4 h-4" /> }] : []),
  ]);
  return (
    <div>
      <PageHeader title={t('menu.title')} description={t('menu.description')} icon={<UtensilsCrossed className="w-5 h-5" />} />
      {/* SubTab Segmented Control with Motion UI & Tactile Feedback */}
      <div className="flex items-center gap-1.5 p-1.5 mb-6 rounded-2xl bg-ink-900/80 border border-ink-800/80 backdrop-blur-md shadow-inner overflow-x-auto scrollbar-none">
        {visibleTabs.map(tItem => {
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
      {tab === 'restaurants' && <RestaurantsTab />}
      {tab === 'users' && <AppUsersManager product="digital_menu" productNameAr="المنيو الرقمي" productNameEn="Digital Menu" icon={<UtensilsCrossed className="w-4 h-4 text-amber-400" />} />}
      {tab === 'ai' && canViewAi && <AITab />}
      {tab === 'orders' && <OrdersTab />}
      {tab === 'settings' && canViewAppSettings && (
        <AppSettingsManager
          appId="digital_menu"
          appNameAr="المنيو الرقمي والمطاعم"
          appNameEn="Digital Menu"
          icon={<UtensilsCrossed className="w-5 h-5 text-amber-400" />}
          descriptionAr="إعدادات اشتراكات المطاعم، التحديث الإجباري، إيقاف التحديث، وروابط المتاجر الخاصة بتطبيق المنيو الرقمي."
        />
      )}
    </div>
  );
}

function RestaurantsTab() {
  const { t } = useLocale();
  const { isOwner, can } = useRole();
  const canViewAi = can('ai_usage');
  const toast = useToast();
  const { confirm, confirmDialog } = useConfirm();
  const [rows, setRows] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState('all');
  const [subscriptionFilter, setSubscriptionFilter] = useState('all');
  // C16: show all restaurants of one owner account.
  const [ownerFilter, setOwnerFilter] = useState<{ id: string; label: string } | null>(null);
  const [selected, setSelected] = useState<Restaurant | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [kpis, setKpis] = useState<{ total: number; active: number; aiScans: number; aiCost: number } | null>(null);
  const [usersCount, setUsersCount] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [assigningId, setAssigningId] = useState<string | null>(null);

  useEffect(() => {
    if (isOwner) {
      api.team.list()
        .then(m => setTeamMembers(Array.isArray(m) ? m : []))
        .catch(err => toast.error(t('menu.team_load_failed'), errorMessage(err, '')));
    }
  }, [isOwner, toast, t]);

  const handleAssignStaff = async (restaurantId: string, adminId: string | null) => {
    setAssigningId(restaurantId);
    try {
      await api.digitalMenu.assign(restaurantId, adminId || null);
      const assignedAdmin = adminId ? teamMembers.find(m => String(m.id) === String(adminId)) : null;
      setRows(prev => prev.map(r => r.id === restaurantId ? {
        ...r,
        assigned_admin_id: adminId ? Number(adminId) : null,
        assigned_admin: assignedAdmin ? {
          id: Number(assignedAdmin.id),
          name: assignedAdmin.name,
          email: assignedAdmin.email,
          role: assignedAdmin.role,
        } : null,
      } : r));
      if (selected?.id === restaurantId) {
        setSelected(prev => prev ? {
          ...prev,
          assigned_admin_id: adminId ? Number(adminId) : null,
          assigned_admin: assignedAdmin ? {
            id: Number(assignedAdmin.id),
            name: assignedAdmin.name,
            email: assignedAdmin.email,
            role: assignedAdmin.role,
          } : null,
        } : null);
      }
      toast.success(t('menu.x_staff_assigned'),
        assignedAdmin ? assignedAdmin.name : t('menu.x_unassigned')
      );
    } catch (err) {
      toast.error(t('common.error'), errorMessage(err, t('menu.assign_failed')));
    } finally {
      setAssigningId(null);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await api.digitalMenu.restaurants({
        status: statusFilter === 'all' ? undefined : statusFilter,
        subscription_filter: subscriptionFilter === 'all' ? undefined : subscriptionFilter,
        owner_id: ownerFilter?.id,
        page,
        per_page: 10,
      });

      setRows(res.data);
      setTotal(res.meta.total);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, subscriptionFilter, ownerFilter]);

  // DASH-04: KPIs come from server totals (meta.total / AI summary), never from a capped page.
  const loadKpis = useCallback(async () => {
    const [allRes, activeRes, aiRes, usersRes] = await Promise.allSettled([
      api.digitalMenu.restaurants({ page: 1, per_page: 1 }),
      api.digitalMenu.restaurants({ status: 'active', page: 1, per_page: 1 }),
      canViewAi ? api.ai.summary() : Promise.resolve({ totalScans: 0, totalCost: 0 }),
      api.users.search('', 1, 'digital_menu', undefined, 1),
    ]);
    setKpis({
      total: allRes.status === 'fulfilled' ? allRes.value.meta.total : 0,
      active: activeRes.status === 'fulfilled' ? activeRes.value.meta.total : 0,
      aiScans: aiRes.status === 'fulfilled' ? Number(aiRes.value?.totalScans ?? 0) : 0,
      aiCost: aiRes.status === 'fulfilled' ? Number(aiRes.value?.totalCost ?? 0) : 0,
    });
    if (usersRes.status === 'fulfilled') setUsersCount(usersRes.value.meta.total);
    const failed = [allRes, activeRes, ...(canViewAi ? [aiRes] : []), usersRes].find(r => r.status === 'rejected') as PromiseRejectedResult | undefined;
    if (failed) toast.error(t('menu.kpi_load_failed'), errorMessage(failed.reason, ''));
  }, [toast, t, canViewAi]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadKpis(); }, [loadKpis]);

  const handleSelectRow = (id: string) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const handleSelectAll = () => {
    if (selectedIds.length === rows.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(rows.map(r => r.id));
    }
  };

  const handleBulkDelete = async () => {
    const ok = await confirm({
      title: t('menu.bulk_delete_title'),
      message: t('menu.bulk_delete_confirm', { count: selectedIds.length }),
      confirmLabel: t('common.delete'),
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await api.digitalMenu.bulkDelete(selectedIds);
      const count = selectedIds.length;
      setRows(prev => prev.filter(r => !selectedIds.includes(r.id)));
      setSelectedIds([]);
      setTotal(prev => Math.max(0, prev - count));
      toast.success(t('menu.x_successfully_deleted_restaurants', { p0: count }));
    } catch (err) {
      toast.error(t('menu.bulk_delete_failed'), errorMessage(err, ''));
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteSingle = async (r: Restaurant) => {
    const ok = await confirm({
      title: t('menu.delete_title'),
      message: t('menu.delete_confirm', { name: r.store_name }),
      confirmLabel: t('common.delete'),
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await api.digitalMenu.delete(r.id);
      setRows(prev => prev.filter(item => item.id !== r.id));
      setDrawerOpen(false);
      setSelected(null);
      setTotal(prev => Math.max(0, prev - 1));
      toast.success(t('menu.x_restaurant_deleted_successfully'));
    } catch (err) {
      toast.error(t('menu.delete_failed'), errorMessage(err, ''));
    } finally {
      setDeleting(false);
    }
  };

  const handleExportRestaurants = () => {
    const headers = ['ID', 'Store Name', 'Owner', 'Slug', 'Status', 'Plan', 'Categories', 'Products', 'Orders', 'AI Scans', 'AI Cost (USD)', 'Currency', 'Created Date', 'Live Menu URL'];
    const data = rows.map(r => [
      r.id,
      r.store_name,
      r.owner,
      r.slug,
      r.status,
      r.plan,
      r.categories_count,
      r.products_count,
      r.orders_count,
      r.ai_scans_count,
      r.ai_cost,
      r.currency ?? '',
      date(r.created_at),
      `${MENU_BASE}/${r.slug}`,
    ]);
    exportToCsv('ouonex_restaurants_database', headers, data);
  };

  const handleRowClick = async (r: Restaurant) => {
    setSelected(r);
    setDrawerOpen(true);
    try {
      const detail = await api.digitalMenu.restaurant(r.id);
      if (detail && typeof detail === 'object') {
        setSelected(prev => (prev ? { ...prev, ...detail } : detail));
      }
    } catch (err) {
      toast.error(t('menu.detail_load_failed'), errorMessage(err, ''));
    }
  };

  // C11/DASH-03: toggle-publish only flips is_menu_published (never status). The row is
  // updated from the server response; 422 ACCESS_EXPIRED / TRIAL_PENDING are shown as-is.
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const handleTogglePublish = async (r: Restaurant) => {
    setPublishingId(r.id);
    try {
      const res = await api.digitalMenu.togglePublish(r.id);
      const patch = publishPatch(res?.data as Record<string, unknown>);
      if (patch.menu_published === undefined) patch.menu_published = !r.menu_published;
      setRows(prev => prev.map(row => row.id === r.id ? { ...row, ...patch } : row));
      if (selected?.id === r.id) {
        setSelected(prev => (prev ? { ...prev, ...patch } : prev));
      }
      toast.success(patch.menu_published ? t('menu.published_ok') : t('menu.unpublished_ok'));
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      const msg = code === 'ACCESS_EXPIRED'
        ? t('menu.publish_access_expired')
        : code === 'TRIAL_PENDING'
          ? t('menu.publish_trial_pending')
          : errorMessage(err, t('menu.publish_failed'));
      toast.error(t('menu.publish_failed'), msg);
    } finally {
      setPublishingId(null);
    }
  };

  if (error) return <ErrorState message={t('menu.x_failed_to_load_restaurants')} onRetry={load} />;

  const filters: FilterItem[] = [
    {
      type: 'select', label: t('menu.th_status'), value: statusFilter,
      options: [
        { label: t('common.all'), value: 'all' },
        { label:t('menu.x_active'), value: 'active' },
        { label:t('menu.x_trial'), value: 'trial' },
        { label:t('menu.x_pending_payment'), value: 'pending_payment' },
        { label:t('menu.x_suspended'), value: 'suspended' },
      ],
      onChange: v => { setStatusFilter(v); setPage(1); },
    },
    {
      type: 'select', label:t('menu.x_subscription'), value: subscriptionFilter,
      options: [
        { label:t('menu.x_all_subscriptions'), value: 'all' },
        { label:t('menu.x_expiring_soon_3d'), value: 'expiring_soon' },
        { label:t('menu.x_in_grace_period_7d'), value: 'grace_period' },
        { label:t('menu.x_expired'), value: 'expired' },
        { label:t('menu.x_active_sub'), value: 'active' },
      ],
      onChange: v => { setSubscriptionFilter(v); setPage(1); },
    },
  ];

  const columns: Column<Restaurant>[] = [
    { key: 'name', header: t('menu.th_restaurant'), sortValue: r => r.store_name, render: r => <span className="font-medium text-ink-100">{r.store_name}</span> },
    { key: 'slug', header: t('menu.th_slug'), render: r => (
      isPubliclyLive(r) ? (
        <a
          dir="ltr"
          href={`${MENU_BASE}/${r.slug}`}
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono text-xs text-brand-400 hover:text-brand-300 hover:underline flex items-center gap-1 transition-colors"
          onClick={e => e.stopPropagation()}
        >
          menu.ouonex.com/{r.slug} <ExternalLink className="w-3 h-3" />
        </a>
      ) : (
        <span dir="ltr" className="font-mono text-xs text-ink-600" title={t('menu.not_public_hint')}>menu.ouonex.com/{r.slug}</span>
      )
    ) },
    { key: 'status', header: t('menu.th_status'), sortValue: r => r.status, align: 'center', render: r => <StatusBadge status={r.status} /> },
    { key: 'plan', header: t('menu.th_plan'), sortValue: r => r.plan, align: 'center', render: r => <PlanBadge plan={r.plan} /> },
    {
      key: 'subscription_lifecycle',
      header:t('menu.x_subscription_window'),
      sortValue: r => r.subscription?.expires_at || '',
      align: 'center',
      render: r => {
        const sub = r.subscription;
        if (!sub) {
          return <span className="text-2xs text-ink-500">—</span>;
        }
        const st = sub.lifecycle_state;
        const badgeStyle =
          st === 'grace_period'
            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
            : st === 'expiring_soon'
              ? 'bg-orange-500/15 text-orange-300 border-orange-500/30'
              : st === 'expired'
                ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
        const label =
          st === 'grace_period'
            ? (t('menu.x_grace_d', { p0: sub.grace_days_remaining ?? 0 }))
            : st === 'expiring_soon'
              ? (t('menu.x_d_left', { p0: sub.days_remaining ?? 0 }))
              : st === 'expired'
                ? t('menu.x_expired_2')
                : (sub.days_remaining && sub.days_remaining > 0
                    ? (t('menu.x_active_d', { p0: sub.days_remaining }))
                    : t('menu.x_active_2'));
        const shortDate = (st === 'grace_period' ? sub.grace_ends_at : sub.expires_at)?.slice(0, 10);
        return (
          <div className="flex flex-col items-center gap-0.5">
            <span className={`px-2 py-0.5 rounded-md text-2xs font-bold border ${badgeStyle}`}>
              {label}
            </span>
            {shortDate && <span className="text-[10px] text-ink-400 tabular-nums">{shortDate}</span>}
          </div>
        );
      },
    },
    { key: 'menu', header:t('menu.x_menu_published'), align: 'center', render: r => (
      <button
        type="button"
        disabled={publishingId === r.id}
        onClick={e => { e.stopPropagation(); handleTogglePublish(r); }}
        title={r.menu_published ? t('menu.click_unpublish') : t('menu.click_publish')}
        aria-label={r.menu_published ? t('menu.click_unpublish') : t('menu.click_publish')}
        aria-pressed={!!r.menu_published}
        className="px-2 py-1 rounded hover:bg-ink-800 transition-colors mx-auto flex items-center justify-center gap-1 group disabled:opacity-50"
      >
        {publishingId === r.id ? (
          <Loader2 className="w-4 h-4 animate-spin text-brand-400" />
        ) : r.menu_published ? (
          <CheckCircle2 className="w-4 h-4 text-success-400 group-hover:text-amber-400" />
        ) : (
          <span className="text-2xs text-ink-500 group-hover:text-brand-400 font-medium">{t('menu.x_unpublished')}</span>
        )}
      </button>
    ) },
    { key: 'owner', header:t('menu.x_owner'), sortValue: r => r.owner_info?.name ?? r.owner, render: r => {
      const ownerName = r.owner_info?.name || r.owner;
      const ownerEmail = r.owner_info?.email || r.owner_email || '';
      const count = Number(r.owner_restaurants_count ?? 0);
      const ownerId = r.owner_info?.id ?? r.owner_id;
      return (
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="text-xs text-ink-200 truncate">{ownerName}</span>
          {ownerEmail && <span className="text-3xs text-ink-500 truncate" dir="ltr">{ownerEmail}</span>}
          {count > 1 && ownerId && (
            <button
              type="button"
              onClick={e => { e.stopPropagation(); setOwnerFilter({ id: String(ownerId), label: ownerEmail || ownerName }); setPage(1); }}
              title={t('menu.owner_filter_hint')}
              className="self-start mt-0.5 px-1.5 py-0.5 rounded-md text-3xs font-bold bg-brand-500/15 text-brand-300 border border-brand-500/30 hover:bg-brand-500/25 transition-colors"
            >
              {t('menu.owner_restaurants_badge', { count })}
            </button>
          )}
        </div>
      );
    } },
    ...(isOwner ? [{
      key: 'assigned_admin',
      header:t('menu.x_assigned_staff'),
      render: (r: Restaurant) => (
        <div onClick={e => e.stopPropagation()} className="flex items-center gap-1.5">
          {assigningId === r.id ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-400" />
          ) : (
            <select
              value={r.assigned_admin_id ? String(r.assigned_admin_id) : ''}
              onChange={e => handleAssignStaff(r.id, e.target.value || null)}
              aria-label={t('menu.assigned_staff')}
              className="bg-ink-850 border border-ink-700 hover:border-ink-600 rounded px-2 py-1 text-2xs text-ink-200 focus:outline-none focus:border-brand-500"
            >
              <option value="">{t('menu.x_unassigned_2')}</option>
              {teamMembers.map(m => (
                <option key={m.id} value={String(m.id)}>
                  {m.name} ({m.role})
                </option>
              ))}
            </select>
          )}
        </div>
      )
    }] : []),
    { key: 'orders', header: t('menu.th_orders'), sortValue: r => r.orders_count, align: 'center', render: r => <span className="tabular-nums text-ink-200">{num(r.orders_count)}</span> },
    ...(canViewAi ? [{ key: 'ai', header: t('menu.kpi_ai_scans'), sortValue: (r: Restaurant) => r.ai_scans_count, align: 'center' as const, render: (r: Restaurant) => <span className="tabular-nums text-ink-200">{num(r.ai_scans_count)}</span> }] : []),
    { key: 'created', header: t('menu.th_created'), sortValue: r => r.created_at, align: 'center', render: r => <span className="text-xs text-ink-400">{date(r.created_at)}</span> },
  ];

  return (
    <>
      <div className={`grid grid-cols-2 ${canViewAi ? 'lg:grid-cols-5' : 'lg:grid-cols-3'} gap-4 mb-6`}>
        {!kpis ? Array.from({ length: canViewAi ? 5 : 3 }).map((_, i) => <CardSkeleton key={i} />) : (
          <>
            <KPICard label={t('menu.x_total_users')} value={usersCount} format="num" icon={<Users className="w-4 h-4" />} />
            <KPICard label={t('menu.kpi_total_restaurants')} value={kpis.total} format="num" icon={<Store className="w-4 h-4" />} />
            <KPICard label={t('menu.kpi_active_menus')} value={kpis.active} format="num" icon={<UtensilsCrossed className="w-4 h-4" />} accent="success" />
            {canViewAi && (
              <>
                <KPICard label={t('menu.kpi_ai_scans')} value={kpis.aiScans} format="compactNum" icon={<Sparkles className="w-4 h-4" />} />
                <KPICard label={`${t('menu.kpi_ai_cost')} (USD)`} value={kpis.aiCost} display={usd(kpis.aiCost)} icon={<AlertCircle className="w-4 h-4" />} accent="warning" />
              </>
            )}
          </>
        )}
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 mb-6">
        <FilterBar filters={filters} />

        <button
          onClick={handleExportRestaurants}
          className="flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl text-xs font-bold bg-ink-900/90 hover:bg-ink-850 text-emerald-400 border border-emerald-500/30 hover:border-emerald-500/50 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)] transition-all duration-200 ease-out active:scale-[0.97] self-end sm:self-auto cursor-pointer"
        >
          <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
          <span>{t('menu.x_export_to_excel_csv')}</span>
        </button>
      </div>

      {/* Floating Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="flex items-center justify-between p-4 mb-6 rounded-2xl bg-ink-900/95 border border-brand-500/40 shadow-xl backdrop-blur-md animate-scale-in">
          <div className="flex items-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-radar-ping" />
            <span className="text-xs sm:text-sm font-semibold text-ink-100">
              {t('menu.x_selected', { p0: selectedIds.length, p1: selectedIds.length === 1 ? 'restaurant' : 'restaurants' })}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setSelectedIds([])}
              className="px-4 min-h-[40px] rounded-xl text-xs font-semibold text-ink-400 hover:text-white hover:bg-ink-800/60 transition-all duration-150 active:scale-95"
            >
              {t('common.cancel')}
            </button>
            <button
              onClick={handleBulkDelete}
              disabled={deleting}
              className="flex items-center gap-2 px-4 min-h-[40px] rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white transition-all duration-200 shadow-md active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {deleting ? t('menu.x_deleting') : (t('menu.x_delete_selected', { p0: selectedIds.length }))}
            </button>
          </div>
        </div>
      )}

      {ownerFilter && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 mb-4 rounded-xl bg-brand-500/10 border border-brand-500/30">
          <span className="text-xs text-ink-200">
            {t('menu.owner_filter_active', { owner: ownerFilter.label })}
          </span>
          <button
            type="button"
            onClick={() => { setOwnerFilter(null); setPage(1); }}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-2xs font-semibold text-ink-300 hover:text-white hover:bg-ink-800/60 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            {t('menu.owner_filter_clear')}
          </button>
        </div>
      )}

      <DataTable
        columns={columns}
        rows={rows}
        loading={loading}
        onRowClick={handleRowClick}
        page={page}
        perPage={10}
        total={total}
        onPageChange={setPage}
        selectedIds={selectedIds}
        onSelectRow={handleSelectRow}
        onSelectAll={handleSelectAll}
        emptyTitle={t('menu.empty_title')}
      />

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={selected?.store_name ?? 'Restaurant'}
        subtitle={selected?.slug ? `menu.ouonex.com/${selected.slug}` : ''}
      >
        {selected && (
          <RestaurantDetail
            r={selected}
            onDelete={() => handleDeleteSingle(selected)}
            onOwnerDeleted={() => {
              setRows(prev => prev.filter(item => item.id !== selected.id));
              setDrawerOpen(false);
              setSelected(null);
              setTotal(prev => Math.max(0, prev - 1));
            }}
            onUpdated={(updated) => {
              setSelected({ ...selected, ...updated });
              setRows(prev => prev.map(item => item.id === selected.id ? { ...item, ...updated } : item));
            }}
            onTogglePublish={() => handleTogglePublish(selected)}
            publishing={publishingId === selected.id}
          />
        )}
      </Drawer>
      {confirmDialog}
    </>
  );
}

type ImpersonationSession = {
  impersonation_token?: string;
  owner?: { name?: string; email?: string };
  restaurant?: { store_name?: string };
};

type EditForm = { store_name: string; slug: string; status: RestaurantStatus; currency: string; delivery_fee: string; show_floating_whatsapp: boolean };

/** DASH-02: the edit form is seeded from the restaurant's real values (never hardcoded defaults). */
function initialEditForm(r: Restaurant): EditForm {
  return {
    store_name: r.store_name ?? '',
    slug: r.slug ?? '',
    status: (r.status ?? 'active') as RestaurantStatus,
    currency: r.currency ? String(r.currency).toUpperCase() : '',
    delivery_fee: r.delivery_fee === null || r.delivery_fee === undefined || r.delivery_fee === '' ? '' : String(r.delivery_fee),
    show_floating_whatsapp: Boolean(r.show_floating_whatsapp),
  };
}

const CURRENCIES = ['EGP', 'SAR', 'AED', 'KWD', 'QAR', 'BHD', 'OMR', 'JOD', 'IQD', 'LBP', 'ILS', 'SYP', 'YER', 'LYD', 'TND', 'DZD', 'MAD', 'SDG', 'MRU', 'SOS', 'DJF', 'KMF', 'TRY', 'USD', 'CAD', 'GBP', 'EUR', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'RON', 'RSD', 'BAM', 'ALL', 'UAH', 'RUB', 'KZT', 'GEL', 'AZN', 'AMD', 'UZS', 'IRR', 'PKR', 'INR', 'BDT', 'LKR', 'NPR', 'AFN', 'IDR', 'MYR', 'SGD', 'THB', 'VND', 'PHP', 'CNY', 'HKD', 'TWD', 'JPY', 'KRW', 'AUD', 'NZD', 'MXN', 'BRL', 'ARS', 'CLP', 'COP', 'PEN', 'NGN', 'GHS', 'KES', 'TZS', 'UGX', 'ETB', 'ZAR', 'XOF', 'XAF'];

function RestaurantDetail({
  r,
  onUpdated,
  onDelete,
  onOwnerDeleted,
  onTogglePublish,
  publishing,
}: {
  r: Restaurant;
  onUpdated: (updated: Partial<Restaurant>) => void;
  onDelete: () => void;
  onOwnerDeleted: () => void;
  onTogglePublish: () => void;
  publishing: boolean;
}) {
  const { t } = useLocale();
  const toast = useToast();
  const { confirm, confirmDialog } = useConfirm();
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isEditingOwner, setIsEditingOwner] = useState(false);
  const [savingOwner, setSavingOwner] = useState(false);
  const [deletingOwner, setDeletingOwner] = useState(false);
  const [impersonating, setImpersonating] = useState(false);
  const [impersonationModal, setImpersonationModal] = useState<ImpersonationSession | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const [formData, setFormData] = useState<EditForm>(() => initialEditForm(r));
  const [saveError, setSaveError] = useState('');
  const [togglingWaDock, setTogglingWaDock] = useState(false);

  const handleQuickToggleWaDock = async (checked: boolean) => {
    if (!r.id || togglingWaDock) return;
    setTogglingWaDock(true);
    try {
      const res = await api.digitalMenu.update(r.id, { show_floating_whatsapp: checked });
      const server = (res?.data ?? {}) as unknown as Record<string, unknown>;
      onUpdated({ show_floating_whatsapp: checked, ...publishPatch(server) });
      setFormData((prev) => ({ ...prev, show_floating_whatsapp: checked }));
      toast.success(t('menu.updated_ok'));
    } catch (err) {
      toast.error(t('menu.update_failed'), errorMessage(err, ''));
    } finally {
      setTogglingWaDock(false);
    }
  };

  const [ownerFormData, setOwnerFormData] = useState({
    name: r.owner ?? '',
    email: r.owner_email ?? '',
    phone: r.owner_phone ?? '',
    password: '',
  });

  useEffect(() => {
    setFormData(initialEditForm(r));
    setSaveError('');
    setOwnerFormData({
      name: r.owner ?? '',
      email: r.owner_email ?? '',
      phone: r.owner_phone ?? '',
      password: '',
    });
    setIsEditing(false);
    setIsEditingOwner(false);
    setSuccessMsg('');
    setImpersonationModal(null);
  }, [r]);

  // DASH-02: send ONLY the fields the admin actually changed.
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!r.id) return;
    const initial = initialEditForm(r);
    const payload: Record<string, unknown> = {};
    if (formData.store_name.trim() !== initial.store_name) payload.store_name = formData.store_name.trim();
    if (formData.slug.trim() !== initial.slug) payload.slug = formData.slug.trim();
    if (formData.status !== initial.status) payload.status = formData.status;
    if (formData.currency && formData.currency !== initial.currency) payload.currency = formData.currency;
    if (formData.show_floating_whatsapp !== initial.show_floating_whatsapp) {
      payload.show_floating_whatsapp = formData.show_floating_whatsapp;
    }
    if (formData.delivery_fee !== initial.delivery_fee && formData.delivery_fee.trim() !== '') {
      const fee = Number(formData.delivery_fee);
      if (!Number.isFinite(fee) || fee < 0) {
        setSaveError(t('menu.delivery_fee_invalid'));
        return;
      }
      payload.delivery_fee = fee;
    }
    if (Object.keys(payload).length === 0) {
      setIsEditing(false);
      toast.info(t('menu.nothing_changed'));
      return;
    }
    setSaving(true);
    setSuccessMsg('');
    setSaveError('');
    try {
      const res = await api.digitalMenu.update(r.id, payload);
      const server = (res?.data ?? {}) as unknown as Record<string, unknown>;
      onUpdated({
        ...(payload.store_name !== undefined ? { store_name: String(payload.store_name) } : {}),
        ...(payload.slug !== undefined ? { slug: String(payload.slug) } : {}),
        ...(payload.status !== undefined ? { status: payload.status as RestaurantStatus } : {}),
        ...(payload.currency !== undefined ? { currency: String(payload.currency) } : {}),
        ...(payload.delivery_fee !== undefined ? { delivery_fee: Number(payload.delivery_fee) } : {}),
        ...(payload.show_floating_whatsapp !== undefined ? { show_floating_whatsapp: Boolean(payload.show_floating_whatsapp) } : {}),
        ...publishPatch(server),
      });
      setSuccessMsg(t('menu.updated_ok'));
      toast.success(t('menu.updated_ok'));
      setIsEditing(false);
    } catch (err) {
      const msg = errorMessage(err, t('menu.update_failed'));
      setSaveError(msg);
      toast.error(t('menu.update_failed'), msg);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!r.owner_id) return;
    setSavingOwner(true);
    try {
      const payload: Record<string, unknown> = {
        name: ownerFormData.name,
        email: ownerFormData.email,
        phone: ownerFormData.phone,
      };
      if (ownerFormData.password.trim()) {
        payload.password = ownerFormData.password.trim();
      }
      await api.users.update(r.owner_id, payload, 'digital_menu');
      onUpdated({
        owner: ownerFormData.name,
        owner_email: ownerFormData.email,
        owner_phone: ownerFormData.phone,
      });
      setIsEditingOwner(false);
      setSuccessMsg(t('menu.x_owner_details_updated_successfully'));
      toast.success(t('menu.x_owner_details_updated_successfully_2'));
    } catch (err) {
      toast.error(t('menu.owner_update_failed'), errorMessage(err, ''));
    } finally {
      setSavingOwner(false);
    }
  };

  const handleDeleteOwner = async () => {
    if (!r.owner_id) return;
    const ok = await confirm({
      title: t('menu.owner_delete_title'),
      message: t('menu.owner_delete_confirm', { name: r.owner }),
      confirmLabel: t('common.delete'),
    });
    if (!ok) return;

    setDeletingOwner(true);
    try {
      await api.users.delete(r.owner_id, 'digital_menu');
      toast.success(t('menu.x_owner_account_deleted_successfully'));
      onOwnerDeleted();
    } catch (err) {
      toast.error(t('menu.owner_delete_failed'), errorMessage(err, ''));
      setDeletingOwner(false);
    }
  };

  const handleImpersonate = async () => {
    if (!r.id) return;
    setImpersonating(true);
    try {
      const res = await api.digitalMenu.impersonate(r.id);
      setImpersonationModal(res.data);
    } catch (err) {
      toast.error(t('menu.impersonate_failed'), errorMessage(err, ''));
    } finally {
      setImpersonating(false);
    }
  };

  const [activatingSub, setActivatingSub] = useState(false);
  const [renewOpen, setRenewOpen] = useState(false);
  const { isOwner } = useRole();
  const [yearlyTier, setYearlyTier] = useState<'yearly_offer' | 'yearly_regular'>('yearly_offer');
  const [staffBillingInfo, setStaffBillingInfo] = useState<{
    pricing?: {
      digital_menu?: {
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
      };
    };
    summary?: {
      owed_to_company: number;
      credit_limit: number;
      remaining_credit: number | null;
      is_credit_blocked: boolean;
    };
  } | null>(null);

  useEffect(() => {
    if (renewOpen && !isOwner && !staffBillingInfo) {
      api.staffBilling.me()
        .then(res => {
          const d = res?.data ?? null;
          setStaffBillingInfo(d);
          if (d?.pricing?.digital_menu && !d.pricing.digital_menu.offer_active) {
            setYearlyTier('yearly_regular');
          }
        })
        .catch(() => {});
    }
  }, [renewOpen, isOwner, staffBillingInfo]);
  const [renewPlan, setRenewPlan] = useState<'monthly' | 'yearly' | 'grace' | 'custom' | 'until_date'>('monthly');
  const [customDays, setCustomDays] = useState<number>(30);
  // DASH-05: local calendar date (toISOString() is UTC and can yield "yesterday" after midnight).
  const [untilDate, setUntilDate] = useState<string>(() => addDaysLocalISO(30));
  const [renewError, setRenewError] = useState('');
  const [renewMode, setRenewMode] = useState<'extend' | 'reset'>('extend');
  const [recordPayment, setRecordPayment] = useState<boolean>(true);
  const [renewAmount, setRenewAmount] = useState<string>('');
  // C18: owners abroad pay in lira or dollars; recording it as EGP would corrupt the revenue totals.
  const [renewCurrency, setRenewCurrency] = useState('EGP');
  const [renewNote, setRenewNote] = useState<string>('');

  const handleManageSubscription = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!r.id) return;

    // C11: custom plans (custom days / until date) are recorded with plan=custom and REQUIRE an amount.
    const isCustom = renewPlan === 'custom' || renewPlan === 'until_date';
    const parsedAmount = renewAmount.trim() !== '' ? Number(renewAmount) : undefined;
    if (isCustom && (parsedAmount === undefined || Number.isNaN(parsedAmount) || parsedAmount < 0)) {
      setRenewError(t('menu.renew_amount_required'));
      return;
    }
    if (parsedAmount !== undefined && (Number.isNaN(parsedAmount) || parsedAmount < 0)) {
      setRenewError(t('menu.renew_amount_invalid'));
      return;
    }
    if (renewPlan === 'until_date' && (!untilDate || untilDate < localDateISO())) {
      setRenewError(t('menu.renew_date_invalid'));
      return;
    }
    setRenewError('');
    setActivatingSub(true);
    try {
      let resp: { data?: { subscription?: RestaurantSubscription; restaurant?: Restaurant } } | undefined;
      if (renewPlan === 'grace') {
        const graceDays = Math.max(1, Number(customDays) || 7);
        resp = await api.digitalMenu.extendGrace(r.id, {
          grace_days: graceDays,
          note: renewNote.trim() || undefined,
        });
      } else {
        const days =
          renewPlan === 'monthly'
            ? 30
            : renewPlan === 'yearly'
              ? 365
              : Math.max(1, Number(customDays) || 30);
        resp = await api.digitalMenu.activateSubscription(r.id, {
          plan: isCustom ? 'custom' : renewPlan,
          pricing_tier: !isOwner
            ? (renewPlan === 'monthly' ? 'monthly' : renewPlan === 'yearly' ? yearlyTier : 'custom')
            : undefined,
          duration_days: renewPlan === 'until_date' ? undefined : days,
          expires_at: renewPlan === 'until_date' ? untilDate : undefined,
          mode: renewMode,
          record_payment: isCustom ? true : recordPayment,
          amount: parsedAmount,
          currency: renewCurrency,
          note: renewNote.trim() || undefined,
        });
      }

      const updatedSub = resp?.data?.subscription;
      const updatedRest = resp?.data?.restaurant;
      // Only reflect what the server returned; never assume active/published locally.
      onUpdated(
        updatedRest
          ? {
              ...updatedRest,
              subscription: updatedSub ?? updatedRest.subscription,
            }
          : {
              subscription: updatedSub ?? r.subscription,
            }
      );
      setRenewOpen(false);
      setRenewNote('');
      setRenewAmount('');
      const okMsg =
        renewPlan === 'grace'
          ? t('menu.x_grace_period_extended_successfully')
          : t('menu.x_subscription_renewed_successfully');
      setSuccessMsg(okMsg);
      toast.success(okMsg);
    } catch (err) {
      const msg = errorMessage(err, t('menu.renew_failed'));
      setRenewError(msg);
      toast.error(t('menu.renew_failed'), msg);
    } finally {
      setActivatingSub(false);
    }
  };

  const contactPhoneRaw = (r.whatsapp_number || r.phone || r.owner_phone || '').trim();
  const normalizedWa = (() => {
    let digits = contactPhoneRaw.replace(/[^\d]/g, '');
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (digits.length === 11 && digits.startsWith('01')) digits = `2${digits}`;
    return digits;
  })();
  const sub = r.subscription;
  const subState = sub?.lifecycle_state || (r.status === 'pending_payment' ? 'expired' : 'active');
  const waMessage = encodeURIComponent(
    subState === 'grace_period'
      ? `أهلاً بكم إدارة (${r.store_name}) 🌿\nنود تذكيركم بأن اشتراك المنيو الرقمي دخل في أسبوع السماح وينتهي بتاريخ (${sub?.grace_ends_at?.slice(0, 10) || ''}). تواصلوا معنا للتجديد قبل توقف المنيو.`
      : `أهلاً بكم إدارة (${r.store_name}) 🌿\nنود تذكيركم باشتراك المنيو الرقمي (ينتهي ${sub?.expires_at?.slice(0, 10) || ''}). يسعدنا مساعدتكم في التجديد.`
  );

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 2000);
    } catch (err) {
      toast.error(t('menu.copy_failed'), errorMessage(err, ''));
    }
  };

  const liveUrl = `${MENU_BASE}/${r.slug}`;
  const isLive = isPubliclyLive(r);

  // C9: admin preview uses a signed 1-hour link from GET /admin/restaurants/{id}/preview-link.
  const [previewLoading, setPreviewLoading] = useState(false);
  const openPreview = async () => {
    setPreviewLoading(true);
    // Open synchronously to avoid popup blockers, then navigate once the URL arrives.
    const win = window.open('about:blank', '_blank');
    try {
      const url = await api.digitalMenu.previewLink(r.id);
      if (!url) throw new Error(t('menu.preview_failed'));
      if (win) {
        win.opener = null;
        win.location.href = url;
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      win?.close();
      toast.error(t('menu.preview_failed'), errorMessage(err, ''));
    } finally {
      setPreviewLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-4 border-b border-ink-800/80">
        <div className="flex flex-wrap items-center gap-2">
          {isLive ? (
            <a
              href={liveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 px-3.5 min-h-[40px] rounded-xl text-xs font-bold bg-brand-600/15 text-brand-300 border border-brand-500/30 hover:bg-brand-600/25 hover:border-brand-500/50 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)] transition-all duration-200 active:scale-95"
            >
              <Globe2 className="w-3.5 h-3.5" />
              <span>{t('menu.view_live')}</span>
              <ExternalLink className="w-3 h-3 opacity-70" />
            </a>
          ) : null}
          <button
            type="button"
            onClick={openPreview}
            disabled={previewLoading}
            title={t('menu.preview_hint')}
            className="flex items-center gap-2 px-3.5 min-h-[40px] rounded-xl text-xs font-bold bg-ink-850 text-ink-200 border border-ink-700/60 hover:bg-ink-800 transition-all duration-200 active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            {previewLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{t('menu.preview_admin')}</span>
          </button>
          <button
            type="button"
            onClick={onTogglePublish}
            disabled={publishing}
            aria-pressed={!!r.menu_published}
            title={t('menu.publish_semantics_hint')}
            className={`flex items-center gap-2 px-3.5 min-h-[40px] rounded-xl text-xs font-bold border transition-all duration-200 active:scale-95 disabled:opacity-50 cursor-pointer ${
              r.menu_published
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                : 'bg-ink-850 text-ink-300 border-ink-700/60 hover:bg-ink-800'
            }`}
          >
            {publishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            <span>{r.menu_published ? t('menu.unpublish_action') : t('menu.publish_action')}</span>
          </button>

          <label
            title={t('menu.bottom_wa_bar_hint')}
            className={`flex items-center gap-2 px-3.5 min-h-[40px] rounded-xl text-xs font-bold border transition-all duration-200 cursor-pointer select-none ${
              r.show_floating_whatsapp
                ? 'bg-emerald-600/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-600/30'
                : 'bg-ink-850 text-ink-300 border-ink-700/60 hover:bg-ink-800'
            } ${togglingWaDock ? 'opacity-50 pointer-events-none' : ''}`}
          >
            <input
              type="checkbox"
              checked={Boolean(r.show_floating_whatsapp)}
              disabled={togglingWaDock}
              onChange={(e) => void handleQuickToggleWaDock(e.target.checked)}
              className="h-4 w-4 rounded border-ink-600 accent-emerald-500 cursor-pointer"
            />
            <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
            <span>{t('menu.bottom_wa_bar')}</span>
          </label>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleImpersonate}
            disabled={impersonating || !r.id}
            className="flex items-center gap-2 px-3.5 min-h-[40px] text-xs font-bold rounded-xl bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 hover:border-amber-500/50 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)] transition-all duration-200 active:scale-95 disabled:opacity-50 cursor-pointer"
            title={t('menu.login_as_hint')}
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>{impersonating ? t('menu.connecting') : t('menu.login_as')}</span>
          </button>

          <button
            onClick={() => setIsEditing(!isEditing)}
            className="flex items-center gap-2 px-3.5 min-h-[40px] text-xs font-bold rounded-xl bg-ink-850 text-ink-200 hover:bg-ink-800 hover:text-white border border-ink-700/60 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] transition-all duration-200 active:scale-95 cursor-pointer"
          >
            {isEditing ? <X className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
            <span>{isEditing ? t('common.cancel') : t('menu.edit_restaurant')}</span>
          </button>

          <button
            onClick={onDelete}
            className="flex items-center gap-2 px-3.5 min-h-[40px] text-xs font-bold rounded-xl bg-rose-500/15 text-rose-300 border border-rose-500/30 hover:bg-rose-500/25 transition-all duration-200 active:scale-95 cursor-pointer"
            title={t('menu.delete_title')}
            aria-label={t('menu.delete_title')}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Always-Visible Subscription & Grace Period Management Card */}
      <div className={`p-4 rounded-2xl border space-y-3 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)] transition-all duration-300 ${
        subState === 'grace_period' || subState === 'expiring_soon'
          ? 'bg-gradient-to-r from-amber-950/50 to-ink-900 border-amber-500/40 text-amber-200'
          : subState === 'expired' || r.status !== 'active'
            ? 'bg-gradient-to-r from-rose-950/40 to-ink-900 border-rose-500/35 text-rose-200'
            : 'bg-gradient-to-r from-emerald-950/40 to-ink-900 border-emerald-500/30 text-emerald-200'
      }`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              subState === 'grace_period' || subState === 'expiring_soon'
                ? 'bg-amber-500/20 text-amber-400'
                : subState === 'expired' || r.status !== 'active'
                  ? 'bg-rose-500/20 text-rose-400'
                  : 'bg-emerald-500/20 text-emerald-400'
            }`}>
              <CalendarClock className="w-4 h-4" />
            </div>
            <div className="text-xs min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-ink-100">
                  {subState === 'grace_period'
                    ? (t('menu.x_grace_period_d_left', { p0: sub?.grace_days_remaining ?? 0 }))
                    : subState === 'expiring_soon'
                      ? (t('menu.x_expiring_soon_d_left', { p0: sub?.days_remaining ?? 0 }))
                      : subState === 'expired' || r.status !== 'active'
                        ? t('menu.x_subscription_expired_pending_payment')
                        : (sub?.days_remaining ? t('menu.sub_active_days', { days: sub.days_remaining }) : t('menu.sub_active'))}
                </span>
              </div>
              <p className="text-2xs text-ink-300 mt-0.5">
                {sub?.expires_at ? `${t('menu.x_expires')} ${sub.expires_at.slice(0, 10)}` : t('menu.x_no_expiry_date_set')}
                {sub?.grace_ends_at ? ` • ${t('menu.x_grace_ends')} ${sub.grace_ends_at.slice(0, 10)}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {normalizedWa && (
              <a
                href={`https://wa.me/${normalizedWa}?text=${waMessage}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 px-3 min-h-[36px] rounded-xl text-xs font-bold bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/35 transition-all"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{t('menu.x_whatsapp')}</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => setRenewOpen(v => !v)}
              className="flex items-center gap-1.5 px-3.5 min-h-[36px] rounded-xl text-xs font-bold bg-brand-600 hover:bg-brand-500 text-white shadow-md transition-all cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{renewOpen ? t('menu.renew_close') : t('menu.renew_open')}</span>
            </button>
          </div>
        </div>

        {renewOpen && (
          <form onSubmit={handleManageSubscription} className="pt-3 border-t border-ink-700/60 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {([
                { id: 'monthly', label:t('menu.x_monthly_30d'), days: 30, pay: true },
                { id: 'yearly', label:t('menu.x_yearly_365d'), days: 365, pay: true },
                { id: 'grace', label:t('menu.x_7d_grace'), days: 7, pay: false },
                { id: 'custom', label:t('menu.x_custom_days'), days: customDays, pay: recordPayment },
                { id: 'until_date', label:t('menu.x_until_date'), days: customDays, pay: recordPayment },
              ] as const).map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setRenewPlan(opt.id);
                    setCustomDays(opt.days);
                    setRecordPayment(opt.id === 'custom' || opt.id === 'until_date' ? true : opt.pay);
                    setRenewError('');
                  }}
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

            {!isOwner && renewPlan === 'yearly' && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setYearlyTier('yearly_offer')}
                  className={`flex-1 px-3 py-2 rounded-xl text-2xs font-bold border transition-all cursor-pointer ${
                    yearlyTier === 'yearly_offer'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-ink-900/70 text-ink-400 border-ink-700'
                  }`}
                >
                  {t('common.all') === 'الكل' ? 'سنوي — وضع العرض' : 'Yearly — Offer'}
                </button>
                <button
                  type="button"
                  onClick={() => setYearlyTier('yearly_regular')}
                  className={`flex-1 px-3 py-2 rounded-xl text-2xs font-bold border transition-all cursor-pointer ${
                    yearlyTier === 'yearly_regular'
                      ? 'bg-brand-500/20 text-brand-300 border-brand-500/40'
                      : 'bg-ink-900/70 text-ink-400 border-ink-700'
                  }`}
                >
                  {t('common.all') === 'الكل' ? 'سنوي — خارج العرض' : 'Yearly — Regular'}
                </button>
              </div>
            )}

            {!isOwner && renewPlan !== 'grace' && staffBillingInfo?.pricing?.digital_menu && (() => {
              const dm = staffBillingInfo.pricing.digital_menu;
              const sum = staffBillingInfo.summary;
              const tier = renewPlan === 'monthly' ? 'monthly' : renewPlan === 'yearly' ? yearlyTier : 'custom';
              const cust = tier === 'monthly' ? dm.monthly_customer_price : tier === 'yearly_offer' ? dm.yearly_offer_customer_price : tier === 'yearly_regular' ? dm.yearly_regular_customer_price : (Number(renewAmount) || 0);
              const comp = tier === 'monthly' ? dm.monthly_company_share : tier === 'yearly_offer' ? dm.yearly_offer_company_share : tier === 'yearly_regular' ? dm.yearly_regular_company_share : Math.round(cust * 0.5);
              const prof = Math.max(0, cust - comp);
              const willExceed = !!sum && sum.credit_limit > 0 && (sum.owed_to_company + comp > sum.credit_limit);
              return (
                <div className={`p-3 rounded-xl border text-2xs space-y-1.5 ${willExceed ? 'bg-danger-500/10 border-danger-500/40 text-danger-200' : 'bg-ink-950/80 border-brand-500/30 text-ink-200'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>سعر العميل: <strong className="font-mono">{money(cust, 'EGP')}</strong></span>
                    <span className="text-amber-300">المستحق عليك للشركة: <strong className="font-mono">{money(comp, 'EGP')}</strong></span>
                    <span className="text-emerald-400">ربحك: <strong className="font-mono">{money(prof, 'EGP')}</strong></span>
                  </div>
                  {sum && sum.credit_limit > 0 && (
                    <p className="text-3xs text-ink-400">
                      المتبقي من الحد الأقصى: <strong className="font-mono text-ink-200">{money(sum.remaining_credit ?? 0, 'EGP')}</strong> / {money(sum.credit_limit, 'EGP')}
                      {willExceed && <span className="text-danger-300 font-bold ms-2"> — سيتجاوز الحد الأقصى!</span>}
                    </p>
                  )}
                </div>
              );
            })()}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {renewPlan === 'until_date' && (
                <div>
                  <label className="block text-3xs text-ink-300 mb-1">
                    {t('menu.x_activate_until_date')}
                  </label>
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

              {(renewPlan === 'custom' || renewPlan === 'grace') && (
                <div>
                  <label className="block text-3xs text-ink-300 mb-1">
                    {renewPlan === 'grace'
                      ? t('menu.x_grace_days')
                      : t('menu.x_subscription_days')}
                  </label>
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

              {renewPlan !== 'grace' && (
                <div>
                  <label className="block text-3xs text-ink-300 mb-1">
                    {t('menu.x_calculation_mode')}
                  </label>
                  <select
                    value={renewMode}
                    onChange={e => setRenewMode(e.target.value as 'extend' | 'reset')}
                    className="w-full px-3 py-2 rounded-lg bg-ink-950 border border-ink-700 text-xs text-ink-100"
                  >
                    <option value="extend">{t('menu.x_extend_remaining_time')}</option>
                    <option value="reset">{t('menu.x_reset_from_today')}</option>
                  </select>
                </div>
              )}
            </div>

            {renewPlan !== 'grace' && (
              <div className="flex flex-wrap items-center gap-4">
                {renewPlan === 'custom' || renewPlan === 'until_date' ? (
                  <span className="text-2xs text-amber-300">{t('menu.renew_custom_records')}</span>
                ) : (
                  <label className="inline-flex items-center gap-2 text-xs text-ink-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recordPayment}
                      onChange={e => setRecordPayment(e.target.checked)}
                      className="rounded border-ink-600"
                    />
                    <span>{t('menu.record_payment')}</span>
                  </label>
                )}

                {(recordPayment || renewPlan === 'custom' || renewPlan === 'until_date') && (
                  <label className="inline-flex items-center gap-2 text-xs text-ink-200">
                    <span>{renewPlan === 'custom' || renewPlan === 'until_date' ? t('menu.amount_required') : t('menu.amount_optional')}</span>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      required={renewPlan === 'custom' || renewPlan === 'until_date'}
                      placeholder={renewCurrency}
                      value={renewAmount}
                      onChange={e => { setRenewAmount(e.target.value); setRenewError(''); }}
                      className="px-3 py-1.5 rounded-lg bg-ink-950 border border-ink-700 text-xs text-ink-100 w-40"
                      dir="ltr"
                    />
                    <select
                      value={renewCurrency}
                      onChange={e => setRenewCurrency(e.target.value)}
                      aria-label={t('menu.payment_currency')}
                      className="px-2 py-1.5 rounded-lg bg-ink-950 border border-ink-700 text-xs text-ink-100"
                    >
                      {['EGP', 'TRY', 'USD', ...CURRENCIES.filter(c => !['EGP', 'TRY', 'USD'].includes(c))].map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            )}

            {renewError && (
              <p role="alert" className="text-2xs text-rose-300 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5" /> {renewError}
              </p>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder={t('menu.x_admin_note_optional')}
                value={renewNote}
                onChange={e => setRenewNote(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg bg-ink-950 border border-ink-700 text-xs text-ink-100"
              />
              <button
                type="submit"
                disabled={activatingSub}
                className="flex items-center justify-center gap-2 px-4 min-h-[38px] rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-all cursor-pointer disabled:opacity-50"
              >
                {activatingSub ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                <span>
                  {renewPlan === 'grace'
                    ? t('menu.x_apply_grace')
                    : t('menu.x_confirm_renewal')}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Impersonation Bridge Modal / Panel */}
      {impersonationModal && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs space-y-3 animate-fade-in">
          <div className="flex items-center justify-between">
            <span className="font-bold text-amber-300 flex items-center gap-1.5">
              <LogIn className="w-4 h-4" /> {t('menu.x_restaurant_impersonation')}
            </span>
            <button onClick={() => setImpersonationModal(null)} className="text-ink-400 hover:text-white" aria-label={t('common.close')} title={t('common.close')}>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-2xs text-ink-300">
            {t('menu.x_authenticated_as')} <strong>{impersonationModal.owner?.name}</strong> ({impersonationModal.owner?.email}) {t('menu.x_for')} <strong>{impersonationModal.restaurant?.store_name}</strong>.
          </p>
          <div className="flex items-center gap-2 p-2 rounded-lg bg-ink-950/80 border border-ink-800">
            <span className="font-mono text-3xs text-ink-400 truncate flex-1">{impersonationModal.impersonation_token}</span>
            <button
              onClick={() => copyToClipboard(impersonationModal.impersonation_token ?? '')}
              className="flex items-center gap-1 text-3xs text-brand-400 hover:text-brand-300 shrink-0 font-medium"
            >
              {copiedToken ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              {copiedToken ? t('menu.x_copied') : t('menu.x_copy_token')}
            </button>
          </div>
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Edit Restaurant Form */}
      {isEditing ? (
        <form onSubmit={handleSave} className="p-5 rounded-2xl bg-ink-950/90 border border-ink-800/80 space-y-4 shadow-soft animate-fade-in">
          <h4 className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-2">
            <Edit3 className="w-4 h-4" />
            <span>{t('menu.edit_details')}</span>
          </h4>
          {saveError && (
            <p role="alert" className="text-2xs text-rose-300 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5" /> {saveError}
            </p>
          )}
          <div>
            <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1.5">{t('menu.restaurant_name')}</label>
            <input
              type="text"
              required
              value={formData.store_name}
              onChange={e => setFormData({ ...formData, store_name: e.target.value })}
              className="input w-full min-h-[42px] rounded-xl px-3.5 text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1.5">{t('menu.url_slug')}</label>
            <input
              type="text"
              required
              dir="ltr"
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              minLength={3}
              maxLength={60}
              title={t('menu.slug_rules')}
              value={formData.slug}
              onChange={e => setFormData({ ...formData, slug: e.target.value })}
              className="input w-full min-h-[42px] rounded-xl px-3.5 text-xs font-mono font-bold"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1.5">{t('common.status')}</label>
              <select
                value={formData.status}
                onChange={e => setFormData({ ...formData, status: e.target.value as RestaurantStatus })}
                aria-label={t('common.status')}
                className="input w-full min-h-[42px] rounded-xl px-3 text-xs bg-ink-950 font-medium cursor-pointer"
              >
                {formData.status === 'trial_pending' && <option value="trial_pending">{t('status.trial_pending')}</option>}
                <option value="active">{t('status.active')}</option>
                <option value="trial">{t('status.trial')}</option>
                <option value="pending_payment">{t('status.pending_payment')}</option>
                <option value="pending_approval">{t('status.pending_approval')}</option>
                <option value="suspended">{t('status.suspended')}</option>
                <option value="inactive">{t('status.inactive')}</option>
              </select>
            </div>
            <div>
              <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1.5">{t('menu.currency')}</label>
              <select
                value={formData.currency}
                onChange={e => setFormData({ ...formData, currency: e.target.value })}
                aria-label={t('menu.currency')}
                className="input w-full min-h-[42px] rounded-xl px-3 text-xs bg-ink-950 font-medium cursor-pointer"
              >
                {!formData.currency && <option value="">{t('menu.currency_unknown')}</option>}
                {formData.currency && !CURRENCIES.includes(formData.currency) && <option value={formData.currency}>{formData.currency}</option>}
                {CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1.5">{t('menu.delivery_fee')}</label>
              <input
                type="number"
                min={0}
                step="0.01"
                dir="ltr"
                value={formData.delivery_fee}
                placeholder={t('menu.not_set')}
                onChange={e => setFormData({ ...formData, delivery_fee: e.target.value })}
                aria-label={t('menu.delivery_fee')}
                className="input w-full min-h-[42px] rounded-xl px-3 text-xs bg-ink-950 font-medium"
              />
            </div>
          </div>
          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-ink-900/80 border border-ink-800 cursor-pointer hover:border-emerald-500/40 transition-colors">
            <input
              type="checkbox"
              checked={formData.show_floating_whatsapp}
              onChange={(e) => setFormData({ ...formData, show_floating_whatsapp: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-ink-600 accent-emerald-500 cursor-pointer"
            />
            <div className="text-xs">
              <div className="font-bold text-ink-100 flex items-center gap-1.5">
                <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                <span>{t('menu.bottom_wa_bar')}</span>
              </div>
              <p className="text-2xs text-ink-400 mt-0.5">{t('menu.bottom_wa_bar_hint')}</p>
            </div>
          </label>

          <p className="text-3xs text-ink-500">{t('menu.publish_separate_hint')}</p>

          <div className="pt-2 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-ink-300 hover:text-white hover:bg-ink-800 transition-all active:scale-95 cursor-pointer"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] px-5 rounded-xl text-xs font-bold bg-amber-500 text-ink-950 hover:bg-amber-400 shadow-md transition-all active:scale-95 disabled:opacity-50 flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? t('common.saving') : t('common.save')}</span>
            </button>
          </div>
        </form>
      ) : null}

      <div className="flex items-center gap-3">
        <StatusBadge status={r.status || 'draft'} />
        <PlanBadge plan={r.plan || 'free'} />
        <span className="text-xs text-ink-400 ms-auto">{t('menu.joined', { date: r.created_at ? date(r.created_at) : '—' })}</span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <DetailStat label={t('menu.x_categories')} value={num(r.categories_count ?? 0)} />
        <DetailStat label={t('menu.x_products')} value={num(r.products_count ?? 0)} />
        <DetailStat label={t('menu.th_orders')} value={num(r.orders_count ?? 0)} />
        <DetailStat label={t('menu.kpi_ai_scans')} value={num(r.ai_scans_count ?? 0)} />
        <DetailStat label={`${t('menu.kpi_ai_cost')} (USD)`} value={usd(r.ai_cost ?? 0)} />
        <DetailStat label={t('menu.currency')} value={r.currency || '—'} />
        <DetailStat label={t('menu.delivery_fee')} value={r.delivery_fee === null || r.delivery_fee === undefined || r.delivery_fee === '' ? '—' : money(Number(r.delivery_fee), r.currency, { precise: true })} />
        <DetailStat label={t('menu.x_menu_published')} value={r.menu_published ? t('menu.x_yes') : t('menu.x_no')} />
      </div>

      {/* Owner Profile Management Card */}
      <div className="p-5 rounded-2xl bg-ink-900/80 border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-500/20 text-brand-400 border border-brand-500/30 flex items-center justify-center font-bold text-sm shadow-soft">
              {(r.owner || 'U').charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-ink-100">{r.owner}</span>
                <span className="text-3xs font-mono px-2 py-0.5 rounded-md bg-ink-800/90 text-ink-400 border border-ink-700/40" dir="ltr">UID: {r.owner_id}</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-ink-400 mt-1">
                {r.owner_email && (
                  <span className="flex items-center gap-1.5 text-ink-300">
                    <Mail className="w-3.5 h-3.5 text-brand-400" />
                    <span dir="ltr">{r.owner_email}</span>
                  </span>
                )}
                {r.owner_phone && (
                  <span className="flex items-center gap-1.5 text-ink-300">
                    <Phone className="w-3.5 h-3.5 text-emerald-400" />
                    <span dir="ltr">{r.owner_phone}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              onClick={() => setIsEditingOwner(!isEditingOwner)}
              className="flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl text-2xs font-semibold bg-ink-850 hover:bg-ink-800 text-ink-200 border border-ink-700/60 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] transition-all duration-200 active:scale-95 cursor-pointer"
              title={t('menu.x_edit_owner_profile')}
            >
              {isEditingOwner ? <X className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
              <span>{isEditingOwner ? t('menu.x_cancel') : t('menu.x_edit_account')}</span>
            </button>

            <button
              type="button"
              onClick={handleDeleteOwner}
              disabled={deletingOwner}
              className="flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl text-2xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 transition-all duration-200 active:scale-95 disabled:opacity-50 cursor-pointer"
              title={t('menu.x_delete_owner_account')}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{deletingOwner ? t('menu.x_deleting') : t('menu.x_delete_account')}</span>
            </button>
          </div>
        </div>

        {/* Edit Owner Inline Form */}
        {isEditingOwner && (
          <form onSubmit={handleSaveOwner} className="pt-4 border-t border-ink-800/80 space-y-3.5 animate-fade-in">
            <h5 className="text-2xs font-bold uppercase tracking-wider text-brand-400 flex items-center gap-1.5">
              <Edit3 className="w-3.5 h-3.5" />
              <span>{t('menu.x_edit_owner_profile_details')}</span>
            </h5>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1">{t('menu.x_full_name')}</label>
                <input
                  type="text"
                  required
                  value={ownerFormData.name}
                  onChange={e => setOwnerFormData({ ...ownerFormData, name: e.target.value })}
                  className="input w-full min-h-[42px] rounded-xl px-3.5 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1">{t('menu.x_email_address')}</label>
                <input
                  type="email"
                  required
                  value={ownerFormData.email}
                  onChange={e => setOwnerFormData({ ...ownerFormData, email: e.target.value })}
                  className="input w-full min-h-[42px] rounded-xl px-3.5 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1">{t('menu.x_phone_number')}</label>
                <input
                  type="text"
                  value={ownerFormData.phone}
                  onChange={e => setOwnerFormData({ ...ownerFormData, phone: e.target.value })}
                  className="input w-full min-h-[42px] rounded-xl px-3.5 text-xs font-semibold font-mono"
                  placeholder="+201..."
                />
              </div>
              <div>
                <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1">{t('menu.x_new_password_optional')}</label>
                <input
                  type="password"
                  value={ownerFormData.password}
                  onChange={e => setOwnerFormData({ ...ownerFormData, password: e.target.value })}
                  className="input w-full min-h-[42px] rounded-xl px-3.5 text-xs font-semibold"
                  placeholder="******"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setIsEditingOwner(false)}
                className="min-h-[38px] px-3.5 rounded-xl text-xs font-semibold text-ink-300 hover:text-white hover:bg-ink-800 transition-all active:scale-95 cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={savingOwner}
                className="min-h-[38px] px-5 rounded-xl text-xs font-bold bg-brand-500 hover:bg-brand-400 text-white shadow-md transition-all active:scale-95 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingOwner ? t('menu.x_saving') : t('menu.x_save_changes')}</span>
              </button>
            </div>
          </form>
        )}
      </div>
      {confirmDialog}
    </div>
  );
}

function DetailStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-ink-800/80 bg-ink-950/60 p-3.5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] hover:border-ink-700/80 transition-all duration-200">
      <p className="text-2xs font-semibold text-ink-400 uppercase tracking-wider mb-1">{label}</p>
      <p className="text-base sm:text-lg font-bold text-ink-100 tabular-nums">{value}</p>
    </div>
  );
}

function AITab() {
  const { t } = useLocale();
  const [summary, setSummary] = useState<AIUsageSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadAi = useCallback(() => {
    setLoading(true);
    setError(false);
    api.ai.summary()
      .then(s => setSummary(s))
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadAi();
  }, [loadAi]);

  if (error) {
    return (
      <ErrorState
        message={t('menu.x_failed_to_load_ai_usage_data')}
        onRetry={loadAi}
      />
    );
  }
  if (loading || !summary) return <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">{Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)}</div>;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KPICard label={t('menu.x_total_scans')} value={summary.totalScans} format="num" icon={<Sparkles className="w-4 h-4" />} />
        <KPICard label={t('menu.x_success_rate')} value={summary.successRate} format="num" icon={<CheckCircle2 className="w-4 h-4" />} accent="success" />
        <KPICard label={t('menu.x_failed')} value={summary.failedCount} format="num" icon={<AlertCircle className="w-4 h-4" />} accent="danger" />
        <KPICard label={`${t('menu.ai_total_cost')} (USD)`} value={summary.totalCost} display={usd(summary.totalCost)} icon={<UtensilsCrossed className="w-4 h-4" />} accent="warning" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-6 rounded-2xl border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
          <h3 className="text-sm font-bold text-ink-100 mb-4 flex items-center justify-between">
            <span>{t('menu.x_cost_over_time')}</span>
            <span className="text-2xs font-medium text-amber-400/80 bg-amber-500/10 px-2 py-0.5 rounded-md border border-amber-500/20">
              {t('menu.ai_usd_billing')}
            </span>
          </h3>
          <LineChart data={summary.costOverTime.map(c => ({ date: c.date, value: c.cost }))} height={200} color={CHART_COLORS.warning} format={n => usd(n)} />
        </div>
        <div className="card p-6 rounded-2xl border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
          <h3 className="text-sm font-bold text-ink-100 mb-4">{t('menu.x_top_errors')}</h3>
          {summary.topErrors.length === 0 ? (
            <div className="h-[180px] flex flex-col items-center justify-center text-ink-400 text-xs">
              <CheckCircle2 className="w-6 h-6 text-emerald-400 mb-2" />
              <span>{t('menu.x_no_recorded_ai_errors')}</span>
            </div>
          ) : (
            <div className="space-y-3">
              {summary.topErrors.map((e, i) => (
                <div key={i} className="flex items-center gap-3 group">
                  <span className="text-xs font-mono text-ink-400 w-5">{i + 1}.</span>
                  <span className="text-sm text-ink-200 flex-1 truncate group-hover:text-ink-100 transition-colors">{e.error}</span>
                  <span className="text-sm font-bold text-ink-100 tabular-nums">{num(e.count)}</span>
                  <div className="w-24 h-2 bg-ink-800/80 rounded-full overflow-hidden p-0.5 border border-ink-750">
                    <div
                      className="h-full bg-gradient-to-r from-rose-600 to-rose-400 rounded-full transition-all duration-500 ease-out"
                      style={{ width: `${Math.max(4, (e.count / (summary.topErrors[0]?.count || 1)) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card p-6 rounded-2xl border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
        <h3 className="text-sm font-bold text-ink-100 mb-4">{t('menu.x_scans_by_restaurant')}</h3>
        <BarChart
          data={summary.byRestaurant.map((r, i) => ({ label: r.name.split(' ').slice(0, 2).join(' '), value: r.scans, color: i % 2 === 0 ? CHART_COLORS.brand : CHART_COLORS.accent }))}
          height={220}
          format={n => num(n)}
        />
      </div>
    </div>
  );
}

function OrdersTab() {
  const { t } = useLocale();
  const [rows, setRows] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await api.digitalMenu.orders({ status: statusFilter === 'all' ? undefined : statusFilter, page, per_page: 10 });
      setRows(res.data);
      setTotal(res.meta.total);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => { load(); }, [load]);

  if (error) return <ErrorState message={t('menu.x_failed_to_load_orders')} onRetry={load} />;

  const filters: FilterItem[] = [
    {
      type: 'select', label: t('common.status'), value: statusFilter,
      options: [
        { label: t('common.all'), value: 'all' },
        { label:t('menu.x_pending'), value: 'pending' },
        { label:t('menu.x_preparing'), value: 'preparing' },
        { label:t('menu.x_ready'), value: 'ready' },
        { label:t('menu.x_completed'), value: 'completed' },
        { label:t('menu.x_cancelled'), value: 'cancelled' },
      ],
      onChange: v => { setStatusFilter(v); setPage(1); },
    },
  ];

  const columns: Column<Order>[] = [
    { key: 'id', header:t('menu.x_order_id'), sortValue: r => r.id, render: r => <span className="font-mono text-xs text-ink-100">{r.id}</span> },
    { key: 'restaurant', header: t('menu.th_restaurant'), sortValue: r => r.restaurant_name, render: r => <span className="text-ink-100">{r.restaurant_name}</span> },
    { key: 'customer', header:t('menu.x_customer'), sortValue: r => r.customer, render: r => <span className="text-xs text-ink-300">{r.customer}</span> },
    { key: 'items', header:t('menu.x_items'), sortValue: r => r.items, render: r => <span className="tabular-nums text-ink-200">{r.items}</span> },
    { key: 'total', header: t('finance.th_amount'), sortValue: r => r.total, render: r => <span className="font-semibold text-ink-100 tabular-nums">{money(r.total, r.currency)}</span> },
    { key: 'status', header: t('common.status'), sortValue: r => r.status, render: r => <StatusBadge status={r.status} /> },
    { key: 'date', header: t('common.date'), sortValue: r => r.created_at, render: r => <span className="text-xs text-ink-400">{date(r.created_at)}</span> },
  ];

  return (
    <>
      <div className="mb-6">
        <FilterBar filters={filters} />
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        loading={loading}
        page={page}
        perPage={10}
        total={total}
        onPageChange={setPage}
        emptyTitle={t('menu.x_no_orders_found')}
      />
    </>
  );
}









