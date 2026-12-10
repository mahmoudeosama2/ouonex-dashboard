import { useState, useEffect, useCallback } from 'react';
import { UtensilsCrossed, Sparkles, ShoppingBag, AlertCircle, Store, CheckCircle2, ExternalLink, Globe2, Edit3, Save, X, QrCode, Trash2, FileSpreadsheet, LogIn, Copy, Check, Users, Mail, Phone, Zap, Loader2, ShieldCheck, UserCheck, Settings, CalendarClock, MessageCircle } from 'lucide-react';
import { exportToCsv } from '@/lib/exportCsv';
import { api } from '@/lib/api';
import type { Restaurant, Order, AIUsageSummary, RestaurantStatus, TeamMember } from '@/lib/types';
import { DataTable, type Column } from '@/components/DataTable';
import { FilterBar, type FilterItem } from '@/components/FilterBar';
import { Drawer } from '@/components/Drawer';
import { StatusBadge, PlanBadge } from '@/components/Badge';
import { KPICard } from '@/components/KPICard';
import { LineChart, BarChart, CHART_COLORS } from '@/components/Charts';
import { CardSkeleton } from '@/components/Skeleton';
import { ErrorState, EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/Layout';
import { num, egp, compactEGP, date, pct } from '@/lib/format';
import { useLocale } from '@/context/LocaleContext';
import { useRole } from '@/context/RoleContext';
import { useToast } from '@/context/ToastContext';
import { AppUsersManager } from '@/components/AppUsersManager';
import { AppSettingsManager } from '@/components/AppSettingsManager';


type SubTab = 'restaurants' | 'users' | 'ai' | 'orders' | 'settings';

export function DigitalMenu() {
  const { t, locale } = useLocale();
  const [tab, setTab] = useState<SubTab>('restaurants');
  return (
    <div>
      <PageHeader title={t('menu.title')} description={t('menu.description')} icon={<UtensilsCrossed className="w-5 h-5" />} />
      {/* SubTab Segmented Control with Motion UI & Tactile Feedback */}
      <div className="flex items-center gap-1.5 p-1.5 mb-6 rounded-2xl bg-ink-900/80 border border-ink-800/80 backdrop-blur-md shadow-inner overflow-x-auto scrollbar-none">
        {([
          { key: 'restaurants', label: t('menu.tab_restaurants'), icon: <Store className="w-4 h-4" /> },
          { key: 'users', label: locale === 'ar' ? 'إدارة المستخدمين' : 'Users Management', icon: <Users className="w-4 h-4" /> },
          { key: 'ai', label: t('menu.tab_ai'), icon: <Sparkles className="w-4 h-4" /> },
          { key: 'orders', label: t('menu.tab_orders'), icon: <ShoppingBag className="w-4 h-4" /> },
          { key: 'settings', label: locale === 'ar' ? 'إعدادات التطبيق' : 'App Settings', icon: <Settings className="w-4 h-4" /> },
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
      {tab === 'restaurants' && <RestaurantsTab />}
      {tab === 'users' && <AppUsersManager product="digital_menu" productNameAr="المنيو الرقمي" productNameEn="Digital Menu" icon={<UtensilsCrossed className="w-4 h-4 text-amber-400" />} />}
      {tab === 'ai' && <AITab />}
      {tab === 'orders' && <OrdersTab />}
      {tab === 'settings' && (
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
  const { t, locale } = useLocale();
  const { isOwner } = useRole();
  const toast = useToast();
  const [rows, setRows] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState('all');
  const [subscriptionFilter, setSubscriptionFilter] = useState('all');
  const [selected, setSelected] = useState<Restaurant | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [kpis, setKpis] = useState({ total: 0, active: 0, aiScans: 0, aiCost: 0 });
  const [usersCount, setUsersCount] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [assigningId, setAssigningId] = useState<string | null>(null);

  useEffect(() => {
    if (isOwner) {
      api.team.list().then(m => setTeamMembers(m)).catch(() => {});
    }
  }, [isOwner]);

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
      toast.success(
        locale === 'ar' ? 'تم تعيين الموظف بنجاح' : 'Staff Assigned',
        assignedAdmin ? assignedAdmin.name : (locale === 'ar' ? 'تم إلغاء التعيين' : 'Unassigned')
      );
    } catch (err: any) {
      toast.error('Error', err?.message || (locale === 'ar' ? 'فشل تعيين الموظف.' : 'Failed to assign staff.'));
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
        page,
        per_page: 10,
      });

      setRows(res.data);
      setTotal(res.meta.total);
      api.users.search('', 1, 'digital_menu').then(r => setUsersCount(r.meta.total)).catch(() => {});
      const all = await api.digitalMenu.restaurants({ per_page: 200 });
      setKpis({
        total: all.data.length,
        active: all.data.filter(r => r.status === 'active').length,
        aiScans: all.data.reduce((s, r) => s + r.ai_scans_count, 0),
        aiCost: all.data.reduce((s, r) => s + r.ai_cost, 0),
      });
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, subscriptionFilter]);

  useEffect(() => { load(); }, [load]);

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
    if (!window.confirm(locale === 'ar' ? `هل أنت متأكد من رغبتك في حذف ${selectedIds.length} مطعم؟ لا يمكن التراجع.` : `Are you sure you want to permanently delete ${selectedIds.length} restaurants and their menus? This cannot be undone.`)) {
      return;
    }
    setDeleting(true);
    try {
      await api.digitalMenu.bulkDelete(selectedIds);
      const count = selectedIds.length;
      setRows(prev => prev.filter(r => !selectedIds.includes(r.id)));
      setSelectedIds([]);
      setTotal(prev => Math.max(0, prev - count));
      toast.success(locale === 'ar' ? `تم حذف ${count} مطعم بنجاح` : `Successfully deleted ${count} restaurants`);
    } catch (err) {
      toast.error(locale === 'ar' ? 'فشل حذف المطاعم المحددة.' : 'Failed to delete selected restaurants.');
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteSingle = async (r: Restaurant) => {
    if (!window.confirm(locale === 'ar' ? `هل أنت متأكد من حذف المطعم "${r.store_name}" وقائمته بالكامل؟` : `Are you sure you want to permanently delete restaurant "${r.store_name}" and its entire menu? This cannot be undone.`)) {
      return;
    }
    setDeleting(true);
    try {
      await api.digitalMenu.delete(r.id);
      setRows(prev => prev.filter(item => item.id !== r.id));
      setDrawerOpen(false);
      setSelected(null);
      setTotal(prev => Math.max(0, prev - 1));
      toast.success(locale === 'ar' ? 'تم حذف المطعم بنجاح' : 'Restaurant deleted successfully');
    } catch (err) {
      toast.error(locale === 'ar' ? 'فشل حذف المطعم.' : 'Failed to delete restaurant.');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportRestaurants = () => {
    const headers = ['ID', 'Store Name', 'Owner', 'Slug', 'Status', 'Plan', 'Categories', 'Products', 'Orders', 'AI Scans', 'AI Cost', 'Created Date', 'Live Menu URL'];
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
      date(r.created_at),
      `https://menu.ouonex.com/${r.slug}`,
    ]);
    exportToCsv('ouonex_restaurants_database', headers, data);
  };

  const handleRowClick = async (r: Restaurant) => {
    setSelected(r);
    setDrawerOpen(true);
    try {
      const detail = await api.digitalMenu.restaurant(r.id);
      if (detail && typeof detail === 'object') {
        const actual = 'data' in detail && (detail as any).data ? (detail as any).data : detail;
        setSelected(prev => (prev ? { ...prev, ...actual } : actual));
      }
    } catch (err) {
      console.error('Failed to load restaurant details:', err);
    }
  };

  const handleTogglePublish = async (r: Restaurant) => {
    try {
      const res = await api.digitalMenu.togglePublish(r.id);
      const newVal = res.data.menu_published;
      setRows(prev => prev.map(row => row.id === r.id ? { ...row, menu_published: newVal } : row));
      if (selected?.id === r.id) {
        setSelected(prev => (prev ? { ...prev, menu_published: newVal } : prev));
      }
      toast.success(newVal ? (locale === 'ar' ? 'تم نشر المنيو للجمهور' : 'Menu published') : (locale === 'ar' ? 'تم إيقاف نشر المنيو مؤقتاً' : 'Menu unpublished'));
    } catch {
      toast.error(locale === 'ar' ? 'فشل تغيير حالة نشر المنيو.' : 'Failed to toggle menu publication.');
    }
  };

  if (error) return <ErrorState message={locale === 'ar' ? 'فشل تحميل بيانات المطاعم.' : 'Failed to load restaurants.'} onRetry={load} />;

  const filters: FilterItem[] = [
    {
      type: 'select', label: t('menu.th_status'), value: statusFilter,
      options: [
        { label: t('common.all'), value: 'all' },
        { label: locale === 'ar' ? 'نشط' : 'Active', value: 'active' },
        { label: locale === 'ar' ? 'تجريبي' : 'Trial', value: 'trial' },
        { label: locale === 'ar' ? 'بانتظار الدفع' : 'Pending Payment', value: 'pending_payment' },
        { label: locale === 'ar' ? 'موقوف' : 'Suspended', value: 'suspended' },
      ],
      onChange: v => { setStatusFilter(v); setPage(1); },
    },
    {
      type: 'select', label: locale === 'ar' ? 'حالة الاشتراك' : 'Subscription', value: subscriptionFilter,
      options: [
        { label: locale === 'ar' ? 'كل الاشتراكات' : 'All Subscriptions', value: 'all' },
        { label: locale === 'ar' ? '⏳ قارب على الانتهاء (<=3 أيام)' : 'Expiring Soon (<=3d)', value: 'expiring_soon' },
        { label: locale === 'ar' ? '🛡️ في مهلة الأسبوع (7 أيام)' : 'In Grace Period (7d)', value: 'grace_period' },
        { label: locale === 'ar' ? '🔒 منتهي' : 'Expired', value: 'expired' },
        { label: locale === 'ar' ? '✅ ساري' : 'Active Sub', value: 'active' },
      ],
      onChange: v => { setSubscriptionFilter(v); setPage(1); },
    },
  ];

  const columns: Column<Restaurant>[] = [
    { key: 'name', header: t('menu.th_restaurant'), sortValue: r => r.store_name, render: r => <span className="font-medium text-ink-100">{r.store_name}</span> },
    { key: 'slug', header: t('menu.th_slug'), render: r => (
      r.menu_published ? (
        <a
          href={`https://menu.ouonex.com/${r.slug}`}
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono text-xs text-brand-400 hover:text-brand-300 hover:underline flex items-center gap-1 transition-colors"
          onClick={e => e.stopPropagation()}
        >
          menu.ouonex.com/{r.slug} <ExternalLink className="w-3 h-3" />
        </a>
      ) : (
        <span className="font-mono text-xs text-ink-600">menu.ouonex.com/{r.slug}</span>
      )
    ) },
    { key: 'status', header: t('menu.th_status'), sortValue: r => r.status, align: 'center', render: r => <StatusBadge status={r.status} /> },
    { key: 'plan', header: t('menu.th_plan'), sortValue: r => r.plan, align: 'center', render: r => <PlanBadge plan={r.plan} /> },
    {
      key: 'subscription_lifecycle',
      header: locale === 'ar' ? 'الاشتراك / المهلة' : 'Subscription Window',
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
            ? (locale === 'ar' ? `مهلة ${sub.grace_days_remaining ?? 0} ي` : `Grace ${sub.grace_days_remaining ?? 0}d`)
            : st === 'expiring_soon'
              ? (locale === 'ar' ? `باقي ${sub.days_remaining ?? 0} ي` : `${sub.days_remaining ?? 0}d left`)
              : st === 'expired'
                ? (locale === 'ar' ? 'منتهي' : 'Expired')
                : (sub.days_remaining && sub.days_remaining > 0
                    ? (locale === 'ar' ? `ساري (${sub.days_remaining} ي)` : `Active (${sub.days_remaining}d)`)
                    : (locale === 'ar' ? 'ساري' : 'Active'));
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
    { key: 'menu', header: locale === 'ar' ? 'نشر المنيو' : 'Menu Published', align: 'center', render: r => (
      <button
        type="button"
        onClick={e => { e.stopPropagation(); handleTogglePublish(r); }}
        title={locale === 'ar' ? (r.menu_published ? 'انقر لإلغاء النشر' : 'انقر لنشر المنيو') : (r.menu_published ? 'Click to unpublish' : 'Click to publish')}
        className="px-2 py-1 rounded hover:bg-ink-800 transition-colors mx-auto flex items-center justify-center gap-1 group"
      >
        {r.menu_published ? (
          <CheckCircle2 className="w-4 h-4 text-success-400 group-hover:text-amber-400" />
        ) : (
          <span className="text-2xs text-ink-500 group-hover:text-brand-400 font-medium">{locale === 'ar' ? 'غير منشور' : 'Unpublished'}</span>
        )}
      </button>
    ) },
    { key: 'owner', header: locale === 'ar' ? 'المالك' : 'Owner', sortValue: r => r.owner, render: r => <span className="text-xs text-ink-300">{r.owner}</span> },
    ...(isOwner ? [{
      key: 'assigned_admin',
      header: locale === 'ar' ? 'المسؤول المعين' : 'Assigned Staff',
      render: (r: Restaurant) => (
        <div onClick={e => e.stopPropagation()} className="flex items-center gap-1.5">
          {assigningId === r.id ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-400" />
          ) : (
            <select
              value={r.assigned_admin_id ? String(r.assigned_admin_id) : ''}
              onChange={e => handleAssignStaff(r.id, e.target.value || null)}
              className="bg-ink-850 border border-ink-700 hover:border-ink-600 rounded px-2 py-1 text-2xs text-ink-200 focus:outline-none focus:border-brand-500"
            >
              <option value="">{locale === 'ar' ? '— غير محدد —' : '— Unassigned —'}</option>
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
    { key: 'ai', header: t('menu.kpi_ai_scans'), sortValue: r => r.ai_scans_count, align: 'center', render: r => <span className="tabular-nums text-ink-200">{num(r.ai_scans_count)}</span> },
    { key: 'created', header: t('menu.th_created'), sortValue: r => r.created_at, align: 'center', render: r => <span className="text-xs text-ink-400">{date(r.created_at)}</span> },
  ];

  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        {loading && !kpis.total ? Array.from({ length: 5 }).map((_, i) => <CardSkeleton key={i} />) : (
          <>
            <KPICard label={locale === 'ar' ? 'عدد المستخدمين' : 'Total Users'} value={usersCount} format="num" icon={<Users className="w-4 h-4" />} />
            <KPICard label={t('menu.kpi_total_restaurants')} value={kpis.total} format="num" icon={<Store className="w-4 h-4" />} />
            <KPICard label={t('menu.kpi_active_menus')} value={kpis.active} format="num" icon={<UtensilsCrossed className="w-4 h-4" />} accent="success" />
            <KPICard label={t('menu.kpi_ai_scans')} value={kpis.aiScans} format="compactNum" icon={<Sparkles className="w-4 h-4" />} />
            <KPICard label={t('menu.kpi_ai_cost')} value={kpis.aiCost} format="egp" icon={<AlertCircle className="w-4 h-4" />} accent="warning" />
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
          <span>{locale === 'ar' ? 'تصدير إلى Excel (CSV)' : 'Export to Excel (CSV)'}</span>
        </button>
      </div>

      {/* Floating Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="flex items-center justify-between p-4 mb-6 rounded-2xl bg-ink-900/95 border border-brand-500/40 shadow-xl backdrop-blur-md animate-scale-in">
          <div className="flex items-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-radar-ping" />
            <span className="text-xs sm:text-sm font-semibold text-ink-100">
              {locale === 'ar' ? `تم تحديد ${selectedIds.length} مطعم` : `${selectedIds.length} ${selectedIds.length === 1 ? 'restaurant' : 'restaurants'} selected`}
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
              {deleting ? (locale === 'ar' ? 'جاري الحذف...' : 'Deleting...') : (locale === 'ar' ? `حذف المحدد (${selectedIds.length})` : `Delete Selected (${selectedIds.length})`)}
            </button>
          </div>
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
          />
        )}
      </Drawer>
    </>
  );
}

function RestaurantDetail({ 
  r, 
  onUpdated,
  onDelete,
  onOwnerDeleted,
}: { 
  r: Restaurant; 
  onUpdated: (updated: Partial<Restaurant>) => void;
  onDelete: () => void;
  onOwnerDeleted: () => void;
}) {
  const { locale, t } = useLocale();
  const toast = useToast();
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isEditingOwner, setIsEditingOwner] = useState(false);
  const [savingOwner, setSavingOwner] = useState(false);
  const [deletingOwner, setDeletingOwner] = useState(false);
  const [impersonating, setImpersonating] = useState(false);
  const [impersonationModal, setImpersonationModal] = useState<any>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const [formData, setFormData] = useState({
    store_name: r.store_name ?? '',
    slug: r.slug ?? '',
    status: r.status ?? 'active',
    menu_published: r.menu_published ?? true,
    currency: 'EGP',
    delivery_fee: 15,
  });

  const [ownerFormData, setOwnerFormData] = useState({
    name: r.owner ?? '',
    email: r.owner_email ?? '',
    phone: r.owner_phone ?? '',
    password: '',
  });

  useEffect(() => {
    setFormData({
      store_name: r.store_name ?? '',
      slug: r.slug ?? '',
      status: r.status ?? 'active',
      menu_published: r.menu_published ?? true,
      currency: 'EGP',
      delivery_fee: 15,
    });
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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!r.id) return;
    setSaving(true);
    setSuccessMsg('');
    try {
      await api.digitalMenu.update(r.id, {
        store_name: formData.store_name,
        name: formData.store_name,
        slug: formData.slug,
        status: formData.status,
        menu_published: formData.menu_published,
        currency: formData.currency,
        delivery_fee: formData.delivery_fee,
      });

      onUpdated({
        store_name: formData.store_name,
        slug: formData.slug,
        status: formData.status as any,
        menu_published: formData.menu_published,
      });
      setSuccessMsg(locale === 'ar' ? 'تم تحديث بيانات المطعم بنجاح!' : 'Restaurant updated successfully!');
      toast.success(locale === 'ar' ? 'تم تحديث بيانات المطعم بنجاح' : 'Restaurant updated successfully');
      setIsEditing(false);
    } catch (err) {
      toast.error(locale === 'ar' ? 'فشل تحديث بيانات المطعم.' : 'Failed to update restaurant.');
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
      await api.users.update(r.owner_id, payload);
      onUpdated({
        owner: ownerFormData.name,
        owner_email: ownerFormData.email,
        owner_phone: ownerFormData.phone,
      });
      setIsEditingOwner(false);
      setSuccessMsg(locale === 'ar' ? 'تم تحديث بيانات حساب المالك بنجاح!' : 'Owner details updated successfully!');
      toast.success(locale === 'ar' ? 'تم تحديث بيانات حساب المالك بنجاح' : 'Owner details updated successfully');
    } catch (err) {
      toast.error(locale === 'ar' ? 'فشل تحديث بيانات المالك.' : 'Failed to update owner profile.');
    } finally {
      setSavingOwner(false);
    }
  };

  const handleDeleteOwner = async () => {
    if (!r.owner_id) return;
    const confirmMsg = locale === 'ar'
      ? `هل أنت متأكد من رغبتك في حذف حساب المالك "${r.owner}" ومطعمه بالكامل نهائياً؟ هذا الإجراء لا يمكن التراجع عنه.`
      : `Are you sure you want to permanently delete owner "${r.owner}" and their restaurant? This cannot be undone.`;
    if (!window.confirm(confirmMsg)) return;

    setDeletingOwner(true);
    try {
      await api.users.delete(r.owner_id);
      toast.success(locale === 'ar' ? 'تم حذف حساب المالك بنجاح' : 'Owner account deleted successfully');
      onOwnerDeleted();
    } catch (err) {
      toast.error(locale === 'ar' ? 'فشل حذف حساب المالك.' : 'Failed to delete owner account.');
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
      toast.error(locale === 'ar' ? 'فشل إنشاء جلسة تسجيل الدخول للمطعم.' : 'Failed to generate restaurant impersonation token.');
    } finally {
      setImpersonating(false);
    }
  };

  const [activatingSub, setActivatingSub] = useState(false);
  const [renewOpen, setRenewOpen] = useState(false);
  const [renewPlan, setRenewPlan] = useState<'monthly' | 'yearly' | 'grace' | 'custom' | 'until_date'>('monthly');
  const [customDays, setCustomDays] = useState<number>(30);
  const [untilDate, setUntilDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });
  const [renewMode, setRenewMode] = useState<'extend' | 'reset'>('extend');
  const [recordPayment, setRecordPayment] = useState<boolean>(true);
  const [renewAmount, setRenewAmount] = useState<string>('');
  const [renewNote, setRenewNote] = useState<string>('');

  const handleManageSubscription = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!r.id) return;

    setActivatingSub(true);
    try {
      let resp: any;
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
        const parsedAmount = renewAmount.trim() !== '' ? Number(renewAmount) : undefined;
        resp = await api.digitalMenu.activateSubscription(r.id, {
          plan: renewPlan === 'until_date' ? 'custom' : renewPlan,
          duration_days: renewPlan === 'until_date' ? undefined : days,
          expires_at: renewPlan === 'until_date' ? untilDate : undefined,
          mode: renewMode,
          record_payment: recordPayment,
          amount: parsedAmount !== undefined && !Number.isNaN(parsedAmount) ? parsedAmount : undefined,
          note: renewNote.trim() || undefined,
        });
      }

      const updatedSub = resp?.data?.subscription;
      const updatedRest = resp?.data?.restaurant;
      onUpdated(
        updatedRest
          ? {
              ...updatedRest,
              subscription: updatedSub ?? updatedRest.subscription,
            }
          : {
              status: 'active',
              menu_published: true,
              subscription: updatedSub ?? r.subscription,
            }
      );
      setRenewOpen(false);
      setRenewNote('');
      setRenewAmount('');
      const okMsg =
        renewPlan === 'grace'
          ? (locale === 'ar' ? 'تم منح/تمديد فترة السماح بنجاح وإبقاء المنيو متاحاً!' : 'Grace period extended successfully!')
          : (locale === 'ar' ? 'تم تفعيل/تجديد الاشتراك بنجاح!' : 'Subscription renewed successfully!');
      setSuccessMsg(okMsg);
      toast.success(okMsg);
    } catch {
      toast.error(locale === 'ar' ? 'فشل تحديث الاشتراك.' : 'Failed to update subscription.');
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

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedToken(true);
    setTimeout(() => setCopiedToken(false), 2000);
  };

  const liveUrl = `https://menu.ouonex.com/${r.slug}`;

  return (
    <div className="space-y-5">
      {/* Action Bar */}
      <div className="flex items-center justify-between gap-2.5 pb-4 border-b border-ink-800/80">
        <a
          href={liveUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 px-3.5 min-h-[40px] rounded-xl text-xs font-bold bg-brand-600/15 text-brand-300 border border-brand-500/30 hover:bg-brand-600/25 hover:border-brand-500/50 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)] transition-all duration-200 active:scale-95"
        >
          <Globe2 className="w-3.5 h-3.5" />
          <span>View Live Menu</span>
          <ExternalLink className="w-3 h-3 opacity-70" />
        </a>

        <div className="flex items-center gap-2">
          <button
            onClick={handleImpersonate}
            disabled={impersonating || !r.id}
            className="flex items-center gap-2 px-3.5 min-h-[40px] text-xs font-bold rounded-xl bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 hover:border-amber-500/50 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)] transition-all duration-200 active:scale-95 disabled:opacity-50 cursor-pointer"
            title="Login as restaurant owner"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>{impersonating ? 'Connecting...' : 'Login As'}</span>
          </button>

          <button
            onClick={() => setIsEditing(!isEditing)}
            className="flex items-center gap-2 px-3.5 min-h-[40px] text-xs font-bold rounded-xl bg-ink-850 text-ink-200 hover:bg-ink-800 hover:text-white border border-ink-700/60 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] transition-all duration-200 active:scale-95 cursor-pointer"
          >
            {isEditing ? <X className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
            <span>{isEditing ? 'Cancel' : 'Edit Restaurant'}</span>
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
                    ? (locale === 'ar' ? `🛡️ في مهلة الأسبوع (باقي ${sub?.grace_days_remaining ?? 0} يوم)` : `Grace Period (${sub?.grace_days_remaining ?? 0}d left)`)
                    : subState === 'expiring_soon'
                      ? (locale === 'ar' ? `⏳ الاشتراك ينتهي قريباً (باقي ${sub?.days_remaining ?? 0} يوم)` : `Expiring Soon (${sub?.days_remaining ?? 0}d left)`)
                      : subState === 'expired' || r.status !== 'active'
                        ? (locale === 'ar' ? '🔒 الاشتراك منتهي / بانتظار الدفع' : 'Subscription Expired / Pending Payment')
                        : (locale === 'ar' ? `✅ الاشتراك ساري${sub?.days_remaining ? ` (باقي ${sub.days_remaining} يوم)` : ''}` : `Active Subscription${sub?.days_remaining ? ` (${sub.days_remaining}d left)` : ''}`)}
                </span>
              </div>
              <p className="text-2xs text-ink-300 mt-0.5">
                {sub?.expires_at ? `${locale === 'ar' ? 'ينتهي:' : 'Expires:'} ${sub.expires_at.slice(0, 10)}` : (locale === 'ar' ? 'بدون تاريخ انتهاء مسجل' : 'No expiry date set')}
                {sub?.grace_ends_at ? ` • ${locale === 'ar' ? 'نهاية المهلة:' : 'Grace ends:'} ${sub.grace_ends_at.slice(0, 10)}` : ''}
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
                <span>{locale === 'ar' ? 'واتساب' : 'WhatsApp'}</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => setRenewOpen(v => !v)}
              className="flex items-center gap-1.5 px-3.5 min-h-[36px] rounded-xl text-xs font-bold bg-brand-600 hover:bg-brand-500 text-white shadow-md transition-all cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{locale === 'ar' ? (renewOpen ? 'إغلاق نموذج التجديد' : 'تجديد / تمديد المهلة') : (renewOpen ? 'Close' : 'Renew / Grace')}</span>
            </button>
          </div>
        </div>

        {renewOpen && (
          <form onSubmit={handleManageSubscription} className="pt-3 border-t border-ink-700/60 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {([
                { id: 'monthly', label: locale === 'ar' ? 'شهري (30 ي)' : 'Monthly 30d', days: 30, pay: true },
                { id: 'yearly', label: locale === 'ar' ? 'سنوي (365 ي)' : 'Yearly 365d', days: 365, pay: true },
                { id: 'grace', label: locale === 'ar' ? 'مهلة +7 أيام 🛡️' : '+7d Grace', days: 7, pay: false },
                { id: 'custom', label: locale === 'ar' ? 'مدة مخصصة' : 'Custom Days', days: customDays, pay: recordPayment },
                { id: 'until_date', label: locale === 'ar' ? 'حتى تاريخ محدد 📅' : 'Until Date 📅', days: customDays, pay: recordPayment },
              ] as const).map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setRenewPlan(opt.id);
                    setCustomDays(opt.days);
                    setRecordPayment(opt.pay);
                  }}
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
                  <label className="block text-3xs text-ink-300 mb-1">
                    {locale === 'ar' ? 'تفعيل حتى تاريخ' : 'Activate Until Date'}
                  </label>
                  <input
                    type="date"
                    min={new Date().toISOString().slice(0, 10)}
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
                      ? (locale === 'ar' ? 'أيام المهلة' : 'Grace Days')
                      : (locale === 'ar' ? 'عدد أيام الاشتراك' : 'Subscription Days')}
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
                    {locale === 'ar' ? 'طريقة الحساب' : 'Calculation Mode'}
                  </label>
                  <select
                    value={renewMode}
                    onChange={e => setRenewMode(e.target.value as 'extend' | 'reset')}
                    className="w-full px-3 py-2 rounded-lg bg-ink-950 border border-ink-700 text-xs text-ink-100"
                  >
                    <option value="extend">{locale === 'ar' ? 'إضافة فوق المتبقي (extend)' : 'Extend remaining time'}</option>
                    <option value="reset">{locale === 'ar' ? 'بدء من اليوم (reset)' : 'Reset from today'}</option>
                  </select>
                </div>
              )}
            </div>

            {renewPlan !== 'grace' && (
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs text-ink-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={recordPayment}
                    onChange={e => setRecordPayment(e.target.checked)}
                    className="rounded border-ink-600"
                  />
                  <span>{locale === 'ar' ? 'تسجيل كدفعة مالية في الإيرادات' : 'Record payment order'}</span>
                </label>

                {recordPayment && (
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder={locale === 'ar' ? 'المبلغ (اختياري)' : 'Amount (optional)'}
                    value={renewAmount}
                    onChange={e => setRenewAmount(e.target.value)}
                    className="px-3 py-1.5 rounded-lg bg-ink-950 border border-ink-700 text-xs text-ink-100 w-40"
                  />
                )}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder={locale === 'ar' ? 'ملاحظة (اختياري، مثلاً: تجديد 60 درهم / وعد بالدفع الجمعة)' : 'Admin note (optional)'}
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
                    ? (locale === 'ar' ? 'تطبيق المهلة الآن' : 'Apply Grace')
                    : (locale === 'ar' ? 'تأكيد التجديد والتفعيل' : 'Confirm Renewal')}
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
              <LogIn className="w-4 h-4" /> {locale === 'ar' ? 'جلسة تقمص لصاحب المطعم' : 'Restaurant Impersonation'}
            </span>
            <button onClick={() => setImpersonationModal(null)} className="text-ink-400 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-2xs text-ink-300">
            {locale === 'ar' ? 'تم تسجيل الدخول بنجاح باسم' : 'Authenticated as'} <strong>{impersonationModal.owner?.name}</strong> ({impersonationModal.owner?.email}) {locale === 'ar' ? 'لمطعم' : 'for'} <strong>{impersonationModal.restaurant?.store_name}</strong>.
          </p>
          <div className="flex items-center gap-2 p-2 rounded-lg bg-ink-950/80 border border-ink-800">
            <span className="font-mono text-3xs text-ink-400 truncate flex-1">{impersonationModal.impersonation_token}</span>
            <button
              onClick={() => copyToClipboard(impersonationModal.impersonation_token)}
              className="flex items-center gap-1 text-3xs text-brand-400 hover:text-brand-300 shrink-0 font-medium"
            >
              {copiedToken ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              {copiedToken ? (locale === 'ar' ? 'تم النسخ' : 'Copied') : (locale === 'ar' ? 'نسخ الرمز' : 'Copy Token')}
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
            <span>Edit Restaurant Details</span>
          </h4>
          <div>
            <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1.5">Restaurant Name</label>
            <input
              type="text"
              required
              value={formData.store_name}
              onChange={e => setFormData({ ...formData, store_name: e.target.value })}
              className="input w-full min-h-[42px] rounded-xl px-3.5 text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1.5">URL Slug</label>
            <input
              type="text"
              required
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
                className="input w-full min-h-[42px] rounded-xl px-3 text-xs bg-ink-950 font-medium cursor-pointer"
              >
                <option value="active">{locale === 'ar' ? 'مفعل (Active)' : 'Active'}</option>
                <option value="trial">{locale === 'ar' ? 'تجريبي (Trial)' : 'Trial'}</option>
                <option value="pending_payment">{locale === 'ar' ? 'في انتظار الدفع' : 'Pending Payment'}</option>
                <option value="pending_approval">{locale === 'ar' ? 'في انتظار المراجعة' : 'Pending Approval'}</option>
                <option value="suspended">{locale === 'ar' ? 'موقوف (Suspended)' : 'Suspended'}</option>
                <option value="inactive">{locale === 'ar' ? 'معطل (Inactive)' : 'Inactive'}</option>
              </select>
            </div>
            <div>
              <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1.5">{locale === 'ar' ? 'نشر المنيو للجمهور' : 'Menu Published'}</label>
              <select
                value={formData.menu_published ? 'yes' : 'no'}
                onChange={e => setFormData({ ...formData, menu_published: e.target.value === 'yes' })}
                className="input w-full min-h-[42px] rounded-xl px-3 text-xs bg-ink-950 font-medium cursor-pointer"
              >
                <option value="yes">{locale === 'ar' ? 'منشور (مفعل)' : 'Published'}</option>
                <option value="no">{locale === 'ar' ? 'غير منشور (مخفي)' : 'Unpublished'}</option>
              </select>
            </div>
            <div>
              <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1.5">{locale === 'ar' ? 'العملة' : 'Currency'}</label>
              <select
                value={formData.currency}
                onChange={e => setFormData({ ...formData, currency: e.target.value })}
                className="input w-full min-h-[42px] rounded-xl px-3 text-xs bg-ink-950 font-medium cursor-pointer"
              >
                <option value="EGP">{locale === 'ar' ? 'جنيه مصري (EGP)' : 'Egyptian Pound (EGP)'}</option>
                <option value="SAR">{locale === 'ar' ? 'ريال سعودي (SAR)' : 'Saudi Riyal (SAR)'}</option>
                <option value="USD">{locale === 'ar' ? 'دولار أمريكي (USD)' : 'US Dollar (USD)'}</option>
                <option value="AED">{locale === 'ar' ? 'درهم إماراتي (AED)' : 'UAE Dirham (AED)'}</option>
              </select>
            </div>
          </div>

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
        <StatusBadge status={r.status || 'active'} />
        <PlanBadge plan={r.plan || 'free'} />
        <span className="text-xs text-ink-400 ml-auto">{locale === 'ar' ? `تاريخ الانضمام ${date(r.created_at || new Date().toISOString())}` : `Joined ${date(r.created_at || new Date().toISOString())}`}</span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <DetailStat label={locale === 'ar' ? 'الأقسام' : 'Categories'} value={num(r.categories_count ?? 0)} />
        <DetailStat label={locale === 'ar' ? 'الأطباق والمنتجات' : 'Products'} value={num(r.products_count ?? 0)} />
        <DetailStat label={t('menu.th_orders')} value={num(r.orders_count ?? 0)} />
        <DetailStat label={t('menu.kpi_ai_scans')} value={num(r.ai_scans_count ?? 0)} />
        <DetailStat label={t('menu.kpi_ai_cost')} value={egp(r.ai_cost ?? 0)} />
        <DetailStat label={locale === 'ar' ? 'نشر المنيو' : 'Menu Published'} value={r.menu_published ? (locale === 'ar' ? 'نعم' : 'Yes') : (locale === 'ar' ? 'لا' : 'No')} />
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
                <span className="text-3xs font-mono px-2 py-0.5 rounded-md bg-ink-800/90 text-ink-400 border border-ink-700/40">UID: {r.owner_id}</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-ink-400 mt-1">
                {r.owner_email && (
                  <span className="flex items-center gap-1.5 text-ink-300">
                    <Mail className="w-3.5 h-3.5 text-brand-400" />
                    {r.owner_email}
                  </span>
                )}
                {r.owner_phone && (
                  <span className="flex items-center gap-1.5 text-ink-300">
                    <Phone className="w-3.5 h-3.5 text-emerald-400" />
                    {r.owner_phone}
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
              title={locale === 'ar' ? 'تعديل بيانات بروفايل المالك' : 'Edit Owner Profile'}
            >
              {isEditingOwner ? <X className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
              <span>{isEditingOwner ? (locale === 'ar' ? 'إلغاء' : 'Cancel') : (locale === 'ar' ? 'تعديل الحساب' : 'Edit Account')}</span>
            </button>

            <button
              type="button"
              onClick={handleDeleteOwner}
              disabled={deletingOwner}
              className="flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl text-2xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 transition-all duration-200 active:scale-95 disabled:opacity-50 cursor-pointer"
              title={locale === 'ar' ? 'حذف حساب المالك نهائياً' : 'Delete Owner Account'}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{deletingOwner ? (locale === 'ar' ? 'جاري الحذف...' : 'Deleting...') : (locale === 'ar' ? 'حذف الحساب' : 'Delete Account')}</span>
            </button>
          </div>
        </div>

        {/* Edit Owner Inline Form */}
        {isEditingOwner && (
          <form onSubmit={handleSaveOwner} className="pt-4 border-t border-ink-800/80 space-y-3.5 animate-fade-in">
            <h5 className="text-2xs font-bold uppercase tracking-wider text-brand-400 flex items-center gap-1.5">
              <Edit3 className="w-3.5 h-3.5" />
              <span>{locale === 'ar' ? 'تعديل بيانات حساب المالك' : 'Edit Owner Profile Details'}</span>
            </h5>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1">{locale === 'ar' ? 'الاسم بالكامل' : 'Full Name'}</label>
                <input
                  type="text"
                  required
                  value={ownerFormData.name}
                  onChange={e => setOwnerFormData({ ...ownerFormData, name: e.target.value })}
                  className="input w-full min-h-[42px] rounded-xl px-3.5 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1">{locale === 'ar' ? 'البريد الإلكتروني' : 'Email Address'}</label>
                <input
                  type="email"
                  required
                  value={ownerFormData.email}
                  onChange={e => setOwnerFormData({ ...ownerFormData, email: e.target.value })}
                  className="input w-full min-h-[42px] rounded-xl px-3.5 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1">{locale === 'ar' ? 'رقم الهاتف' : 'Phone Number'}</label>
                <input
                  type="text"
                  value={ownerFormData.phone}
                  onChange={e => setOwnerFormData({ ...ownerFormData, phone: e.target.value })}
                  className="input w-full min-h-[42px] rounded-xl px-3.5 text-xs font-semibold font-mono"
                  placeholder="+201..."
                />
              </div>
              <div>
                <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1">{locale === 'ar' ? 'كلمة المرور الجديدة (اختياري)' : 'New Password (Optional)'}</label>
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
                <span>{savingOwner ? (locale === 'ar' ? 'جاري الحفظ...' : 'Saving...') : (locale === 'ar' ? 'حفظ التعديلات' : 'Save Changes')}</span>
              </button>
            </div>
          </form>
        )}
      </div>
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
  const { locale } = useLocale();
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
        message={locale === 'ar' ? 'فشل تحميل بيانات استهلاك الذكاء الاصطناعي.' : 'Failed to load AI usage data.'}
        onRetry={loadAi}
      />
    );
  }
  if (loading || !summary) return <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">{Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)}</div>;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KPICard label={locale === 'ar' ? 'إجمالي عمليات المسح' : 'Total Scans'} value={summary.totalScans} format="num" icon={<Sparkles className="w-4 h-4" />} />
        <KPICard label={locale === 'ar' ? 'معدل النجاح (%)' : 'Success Rate (%)'} value={summary.successRate} format="num" icon={<CheckCircle2 className="w-4 h-4" />} accent="success" />
        <KPICard label={locale === 'ar' ? 'المحاولات الفاشلة' : 'Failed'} value={summary.failedCount} format="num" icon={<AlertCircle className="w-4 h-4" />} accent="danger" />
        <KPICard label={locale === 'ar' ? 'التكلفة الإجمالية' : 'Total Cost'} value={summary.totalCost} format="egp" icon={<UtensilsCrossed className="w-4 h-4" />} accent="warning" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-6 rounded-2xl border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
          <h3 className="text-sm font-bold text-ink-100 mb-4 flex items-center justify-between">
            <span>{locale === 'ar' ? 'التكلفة عبر الزمن' : 'Cost Over Time'}</span>
            <span className="text-2xs font-medium text-amber-400/80 bg-amber-500/10 px-2 py-0.5 rounded-md border border-amber-500/20">
              {locale === 'ar' ? 'بالجنيه المصري' : 'EGP Billing'}
            </span>
          </h3>
          <LineChart data={summary.costOverTime.map(c => ({ date: c.date, value: c.cost }))} height={200} color={CHART_COLORS.warning} format={n => `EGP ${n}`} />
        </div>
        <div className="card p-6 rounded-2xl border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
          <h3 className="text-sm font-bold text-ink-100 mb-4">{locale === 'ar' ? 'أبرز الأخطاء' : 'Top Errors'}</h3>
          {summary.topErrors.length === 0 ? (
            <div className="h-[180px] flex flex-col items-center justify-center text-ink-400 text-xs">
              <CheckCircle2 className="w-6 h-6 text-emerald-400 mb-2" />
              <span>{locale === 'ar' ? 'لا توجد أخطاء مسجلة حالياً' : 'No recorded AI errors'}</span>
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
        <h3 className="text-sm font-bold text-ink-100 mb-4">{locale === 'ar' ? 'عمليات المسح حسب المطعم' : 'Scans by Restaurant'}</h3>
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
  const { t, locale } = useLocale();
  const [rows, setRows] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState('all');
  const [notImplemented] = useState(false);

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

  if (notImplemented) {
    return (
      <div className="card">
        <EmptyState icon={<ShoppingBag className="w-5 h-5" />} title={locale === 'ar' ? 'الطلبات غير مسجلة بعد لهذا المنتج' : 'Orders not yet tracked for this product'} message={locale === 'ar' ? 'لم يتم تفعيل نموذج الطلبات بعد.' : 'The Digital Menu backend hasn\'t shipped an Order model yet. Check back once the endpoint is live.'} />
      </div>
    );
  }

  if (error) return <ErrorState message={locale === 'ar' ? 'فشل تحميل الطلبات.' : 'Failed to load orders.'} onRetry={load} />;

  const filters: FilterItem[] = [
    {
      type: 'select', label: t('common.status'), value: statusFilter,
      options: [
        { label: t('common.all'), value: 'all' },
        { label: locale === 'ar' ? 'قيد الانتظار' : 'Pending', value: 'pending' },
        { label: locale === 'ar' ? 'جاري التحضير' : 'Preparing', value: 'preparing' },
        { label: locale === 'ar' ? 'جاهز' : 'Ready', value: 'ready' },
        { label: locale === 'ar' ? 'مكتمل' : 'Completed', value: 'completed' },
        { label: locale === 'ar' ? 'ملغي' : 'Cancelled', value: 'cancelled' },
      ],
      onChange: v => { setStatusFilter(v); setPage(1); },
    },
  ];

  const columns: Column<Order>[] = [
    { key: 'id', header: locale === 'ar' ? 'رقم الطلب' : 'Order ID', sortValue: r => r.id, render: r => <span className="font-mono text-xs text-ink-100">{r.id}</span> },
    { key: 'restaurant', header: t('menu.th_restaurant'), sortValue: r => r.restaurant_name, render: r => <span className="text-ink-100">{r.restaurant_name}</span> },
    { key: 'customer', header: locale === 'ar' ? 'العميل' : 'Customer', sortValue: r => r.customer, render: r => <span className="text-xs text-ink-300">{r.customer}</span> },
    { key: 'items', header: locale === 'ar' ? 'عدد الأصناف' : 'Items', sortValue: r => r.items, render: r => <span className="tabular-nums text-ink-200">{r.items}</span> },
    { key: 'total', header: t('finance.th_amount'), sortValue: r => r.total, render: r => <span className="font-semibold text-ink-100 tabular-nums">{egp(r.total)}</span> },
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
        emptyTitle={locale === 'ar' ? 'لا توجد طلبات' : 'No orders found'}
      />
    </>
  );
}









