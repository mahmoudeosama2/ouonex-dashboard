import { useEffect, useState, useCallback } from 'react';
import {
  Users as UsersIcon, Search, Wallet, Mail, Edit3, Save, X, Key,
  CheckCircle2, FileSpreadsheet, LogIn, Copy, Check,
  Plus, Phone, Trash2, Power,
} from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import type { UserSearchResult, Product } from '@/lib/types';
import { DataTable, type Column } from '@/components/DataTable';
import { Drawer } from '@/components/Drawer';
import { ProductBadge, StatusBadge } from '@/components/Badge';
import { ErrorState, EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/Layout';
import { money, date, timeAgo } from '@/lib/format';
import { exportToCsv } from '@/lib/exportCsv';
import { useLocale } from '@/context/LocaleContext';
import { useRole } from '@/context/RoleContext';
import { useToast } from '@/context/ToastContext';
import { useConfirm } from '@/components/ConfirmActionModal';

type ProductTab = Product | 'all';
type UserStatus = 'active' | 'suspended' | 'banned';

/**
 * C11: every /admin/users* call carries `product`. In the "All" tab the row's own
 * product decides which backend owns the account (dawaty -> DawatyBE, else Core).
 */
function productOf(user: UserSearchResult, selected: ProductTab): Product | undefined {
  if (selected !== 'all') return selected;
  return user.products?.[0];
}

interface ImpersonationData {
  impersonation_token?: string;
  user?: { name?: string; email?: string };
}

export function UsersPage() {
  const { t } = useLocale();
  const { isOwner, assignedApps } = useRole();
  const allowedProductTabs = ([
    { key: 'dawaty' as Product, label: t('nav.dawaty') },
    { key: 'digital_menu' as Product, label: t('nav.digital_menu') },
    { key: 'cv_maker' as Product, label: t('nav.cv_maker') },
    { key: 'qr_me' as Product, label: t('nav.qr_me') },
  ]).filter(tab => isOwner || assignedApps.includes(tab.key));
  const toast = useToast();
  const { confirm, confirmDialog } = useConfirm();
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<ProductTab>('all');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'active' | 'suspended'>('all');
  const [results, setResults] = useState<UserSearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<UserSearchResult | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Add User Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [addForm, setAddForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    product: 'dawaty' as Product,
    role: 'user',
  });

  // DASH-04: server-side search (debounced 300ms) with server pagination/meta.total.
  useEffect(() => {
    const tTimer = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(tTimer);
  }, [query]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.users.search(debouncedQuery, page, selectedProduct, selectedStatus === 'all' ? undefined : selectedStatus);
      setResults(res.data);
      setTotal(res.meta.total);
    } catch (err) {
      setError(errorMessage(err, ''));
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, page, selectedProduct, selectedStatus]);

  useEffect(() => { load(); }, [load]);

  const handleRowClick = async (u: UserSearchResult) => {
    setSelected(u);
    setDrawerOpen(true);
    try {
      const detail = await api.users.detail(u.id, productOf(u, selectedProduct));
      if (detail) setSelected(prev => (prev && prev.id === u.id ? { ...prev, ...detail } : prev));
    } catch (err) {
      toast.error(t('users.detail_failed'), errorMessage(err, t('common.load_failed')));
    }
  };

  const handleUserUpdated = (updated: Partial<UserSearchResult>) => {
    if (!selected) return;
    const newObj = { ...selected, ...updated };
    setSelected(newObj);
    setResults(prev => prev.map(u => u.id === selected.id ? { ...u, ...updated } : u));
  };

  const handleToggleStatus = async (user: UserSearchResult) => {
    const nextStatus = (user.status || 'active') === 'active' ? 'suspended' : 'active';
    try {
      await api.users.toggleStatus(user.id, nextStatus, productOf(user, selectedProduct));
      toast.success(
        nextStatus === 'active' ? t('users.activate_user') : t('users.suspend_user'),
        user.name
      );
      setResults(prev => prev.map(u => u.id === user.id ? { ...u, status: nextStatus } : u));
      if (selected && selected.id === user.id) {
        setSelected({ ...selected, status: nextStatus });
      }
    } catch (err) {
      toast.error(t('users.status_failed'), errorMessage(err, t('common.action_failed')));
    }
  };

  const handleDeleteUser = async (user: UserSearchResult) => {
    const ok = await confirm({
      title: t('users.delete_user'),
      message: `${user.name} (${user.email})\n\n${t('users.confirm_delete')}`,
      confirmLabel: t('common.delete'),
    });
    if (!ok) return;
    try {
      await api.users.delete(user.id, productOf(user, selectedProduct));
      toast.success(t('users.delete_user'), user.name);
      setResults(prev => prev.filter(u => u.id !== user.id));
      setTotal(prev => Math.max(0, prev - 1));
      if (selected && selected.id === user.id) {
        setDrawerOpen(false);
        setSelected(null);
      }
    } catch (err) {
      toast.error(t('users.delete_failed'), errorMessage(err, t('common.action_failed')));
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await api.users.create({
        name: addForm.name,
        email: addForm.email,
        phone: addForm.phone,
        password: addForm.password,
        product: addForm.product,
        role: addForm.role,
        status: 'active',
      });
      toast.success(t('users.created'), res?.data?.name ?? addForm.name);
      setShowAddModal(false);
      setAddForm({ name: '', email: '', phone: '', password: '', product: 'dawaty', role: 'user' });
      load();
    } catch (err) {
      toast.error(t('users.create_failed'), errorMessage(err, t('common.action_failed')));
    } finally {
      setCreating(false);
    }
  };

  const handleExportUsers = () => {
    const headers = ['User ID', 'Name', 'Email', 'Phone', 'Status', 'Products', 'Payments Count', 'Pending Payments', 'Joined Date'];
    const data = results.map(u => [
      u.id,
      u.name,
      u.email,
      u.phone || '',
      u.status || 'active',
      u.products.join(', '),
      u.payment_count,
      u.pending_count,
      date(u.joined_at),
    ]);
    exportToCsv('ouonex_users_database', headers, data);
  };

  if (error !== '' && results.length === 0 && !loading) {
    return <ErrorState message={`${t('users.load_failed')}${error ? ` — ${error}` : ''}`} onRetry={load} />;
  }

  const columns: Column<UserSearchResult>[] = [
    { key: 'name', header: t('users.th_name'), align: 'start', sortValue: r => r.name, render: r => (
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-full bg-ink-700 flex items-center justify-center text-xs font-semibold text-ink-200 shrink-0">
          {r.name.split(' ').map(w => w[0]).join('').slice(0, 2)}
        </div>
        <div>
          <span className="font-medium text-ink-100 block">{r.name}</span>
          {r.phone && <span className="text-3xs text-ink-500 flex items-center gap-1 font-mono" dir="ltr"><Phone className="w-2.5 h-2.5" />{r.phone}</span>}
        </div>
      </div>
    ) },
    { key: 'email', header: t('users.email'), align: 'start', sortValue: r => r.email, render: r => <span className="text-xs text-ink-400" dir="ltr">{r.email}</span> },
    { key: 'status', header: t('common.status'), align: 'start', sortValue: r => r.status || 'active', render: r => (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-3xs font-semibold ${
        (r.status || 'active') === 'active' 
          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' 
          : 'bg-danger-500/15 text-danger-300 border border-danger-500/30'
      }`}>
        {(r.status || 'active') === 'active' ? t('users.status_active') : r.status === 'banned' ? t('users.status_banned') : t('users.status_suspended')}
      </span>
    ) },
    { key: 'products', header: t('users.th_products'), align: 'start', render: r => (
      <div className="flex flex-wrap gap-1">{r.products.map(p => <ProductBadge key={p} product={p} />)}</div>
    ) },
    ...(selectedProduct === 'digital_menu' ? [{
      key: 'restaurants_count',
      header: t('users.th_restaurants'),
      align: 'center' as const,
      sortValue: (r: UserSearchResult) => r.restaurants_count ?? 0,
      render: (r: UserSearchResult) => <span className="tabular-nums text-ink-200">{r.restaurants_count ?? 0}</span>,
    }] : []),
    { key: 'payments', header: t('users.th_payments'), align: 'center', sortValue: r => r.payment_count, render: r => <span className="tabular-nums text-ink-200">{r.payment_count}</span> },
    { key: 'pending', header: t('overview.pending_payments'), align: 'center', sortValue: r => r.pending_count, render: r => r.pending_count > 0 ? <span className="badge bg-warning-500/15 text-warning-400 border border-warning-500/30">{r.pending_count}</span> : <span className="text-ink-500">—</span> },
    { key: 'joined', header: t('users.th_joined'), align: 'start', sortValue: r => r.joined_at, render: r => <span className="text-xs text-ink-400">{date(r.joined_at)}</span> },
  ];

  return (
    <div className="space-y-4">
      {confirmDialog}
      <PageHeader title={t('users.title')} description={t('users.description')} icon={<UsersIcon className="w-5 h-5" />} />

      {/* Product Filter Tabs (Tactile Segmented Control) */}
      <div className="flex items-center gap-1.5 p-1.5 mb-6 rounded-2xl bg-ink-900/80 border border-ink-800/80 backdrop-blur-md shadow-inner overflow-x-auto scrollbar-none">
        {([
          { key: 'all' as ProductTab, label: t('common.all') },
          ...allowedProductTabs,
        ] as { key: ProductTab; label: string }[]).map(tab => {
          const isActive = selectedProduct === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => { setSelectedProduct(tab.key); setPage(1); }}
              className={`px-4 min-h-[44px] text-xs sm:text-sm font-semibold rounded-xl transition-all duration-200 ease-out shrink-0 active:scale-[0.97] ${
                isActive
                  ? 'bg-gradient-to-r from-ink-800 to-ink-850 text-brand-300 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)] border border-ink-700/60 ring-1 ring-brand-500/20'
                  : 'text-ink-400 hover:text-ink-200 hover:bg-ink-800/40 border border-transparent'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Toolbar: Search, Status Filter, Add User, Export */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-2.5 flex-1 max-w-xl">
          <div className="relative flex-1">
            <Search aria-hidden="true" className="absolute start-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-500" />
            <input
              type="text"
              value={query}
              onChange={e => { setQuery(e.target.value); setPage(1); }}
              placeholder={t('users.search_placeholder')}
              aria-label={t('users.search_placeholder')}
              className="input ps-10 w-full min-h-[44px] rounded-xl text-xs font-medium"
            />
          </div>

          <select
            value={selectedStatus}
            onChange={e => { setSelectedStatus(e.target.value as 'all' | 'active' | 'suspended'); setPage(1); }}
            aria-label={t('common.status')}
            className="input text-xs bg-ink-900 border-ink-700/80 min-h-[44px] px-3.5 rounded-xl text-ink-200 cursor-pointer"
          >
            <option value="all">{t('common.all')}</option>
            <option value="active">{t('users.status_active')}</option>
            <option value="suspended">{t('users.status_suspended')}</option>
          </select>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => setShowAddModal(true)}
            className="btn-primary text-xs font-bold flex items-center gap-2 min-h-[44px] px-4 rounded-xl shadow-md active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t('users.add_user')}</span>
          </button>

          <button
            onClick={handleExportUsers}
            className="flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl text-xs font-bold bg-ink-900/90 hover:bg-ink-850 text-emerald-400 border border-emerald-500/30 hover:border-emerald-500/50 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)] transition-all duration-200 active:scale-95 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            <span>{t('users.export_excel')}</span>
          </button>
        </div>
      </div>

      {error && results.length > 0 && (
        <div role="alert" className="rounded-xl border border-danger-500/30 bg-danger-500/10 px-4 py-2.5 text-xs text-danger-300">
          {t('users.load_failed')} — {error}
        </div>
      )}

      <DataTable
        searchable={false}
        columns={columns}
        rows={results}
        loading={loading}
        onRowClick={handleRowClick}
        page={page}
        perPage={10}
        total={total}
        onPageChange={setPage}
        emptyTitle={debouncedQuery ? t('users.empty_title') : t('users.start_searching')}
        emptyMessage={debouncedQuery ? t('users.empty_desc') : t('users.start_searching_hint')}
      />

      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title={selected?.name ?? t('users.user')} subtitle={selected?.email}>
        {selected && (
          <UserDetail
            user={selected}
            product={productOf(selected, selectedProduct)}
            onUpdated={handleUserUpdated}
            onToggleStatus={() => handleToggleStatus(selected)}
            onDelete={() => handleDeleteUser(selected)}
          />
        )}
      </Drawer>

      {/* Add User Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-950/80 backdrop-blur-sm animate-fade-in">
          <div className="card max-w-md w-full max-h-[calc(100dvh-2rem)] overflow-y-auto p-6 space-y-4 shadow-2xl rounded-2xl border border-ink-700/80 bg-ink-900/95 backdrop-blur-md animate-scale-in">
            <div className="flex items-center justify-between pb-3.5 border-b border-ink-800">
              <h3 className="text-base font-bold text-ink-50 flex items-center gap-2">
                <Plus className="w-5 h-5 text-brand-400" />
                <span>{t('users.add_user')}</span>
              </h3>
              <button onClick={() => setShowAddModal(false)} aria-label={t('common.close')} title={t('common.close')} className="text-ink-400 hover:text-ink-200">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3.5">
              <div>
                <label className="block text-2xs font-semibold text-ink-300 uppercase tracking-wider mb-1.5">{t('users.th_name')} *</label>
                <input
                  type="text"
                  required
                  value={addForm.name}
                  onChange={e => setAddForm({ ...addForm, name: e.target.value })}
                  placeholder={t('users.name_placeholder')}
                  className="input w-full text-xs min-h-[42px] rounded-xl"
                />
              </div>

              <div>
                <label className="block text-2xs font-semibold text-ink-300 uppercase tracking-wider mb-1.5">{t('users.email')} *</label>
                <input
                  type="email"
                  required
                  value={addForm.email}
                  onChange={e => setAddForm({ ...addForm, email: e.target.value })}
                  placeholder="user@example.com"
                  className="input w-full text-xs min-h-[42px] rounded-xl"
                />
              </div>

              <div>
                <label className="block text-2xs font-semibold text-ink-300 uppercase tracking-wider mb-1.5">{t('users.phone')}</label>
                <input
                  type="tel"
                  value={addForm.phone}
                  onChange={e => setAddForm({ ...addForm, phone: e.target.value })}
                  placeholder="+201012345678"
                  className="input w-full text-xs min-h-[42px] rounded-xl"
                />
              </div>

              <div>
                <label className="block text-2xs font-semibold text-ink-300 uppercase tracking-wider mb-1.5">{t('users.password')} *</label>
                <input
                  type="password"
                  required
                  value={addForm.password}
                  onChange={e => setAddForm({ ...addForm, password: e.target.value })}
                  placeholder="••••••••"
                  className="input w-full text-xs min-h-[42px] rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-2xs font-semibold text-ink-300 uppercase tracking-wider mb-1.5">{t('users.target_app')}</label>
                  <select
                    value={allowedProductTabs.some(p => p.key === addForm.product) ? addForm.product : (allowedProductTabs[0]?.key ?? 'digital_menu')}
                    onChange={e => setAddForm({ ...addForm, product: e.target.value as Product })}
                    className="input w-full text-xs bg-ink-950 min-h-[42px] rounded-xl"
                  >
                    {allowedProductTabs.map(p => (
                      <option key={p.key} value={p.key}>{p.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-2xs font-semibold text-ink-300 uppercase tracking-wider mb-1.5">{t('users.role')}</label>
                  <select
                    value={addForm.role}
                    onChange={e => setAddForm({ ...addForm, role: e.target.value })}
                    className="input w-full text-xs bg-ink-950 min-h-[42px] rounded-xl"
                  >
                    <option value="user">{t('users.role_user')}</option>
                    <option value="admin">{t('users.role_admin')}</option>
                  </select>
                </div>
              </div>

              <div className="pt-3.5 border-t border-ink-800 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 min-h-[42px] text-xs font-semibold text-ink-400 hover:text-ink-200 active:scale-95 transition-all"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="btn-primary text-xs font-bold py-2 px-5 min-h-[42px] rounded-xl flex items-center gap-2 active:scale-95 transition-all shadow-md cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{creating ? t('common.saving') : t('users.add_user')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function UserDetail({
  user,
  product,
  onUpdated,
  onToggleStatus,
  onDelete
}: {
  user: UserSearchResult;
  product?: Product;
  onUpdated: (u: Partial<UserSearchResult>) => void;
  onToggleStatus?: () => void;
  onDelete?: () => void;
}) {
  const { t, locale } = useLocale();
  const toast = useToast();
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [impersonating, setImpersonating] = useState(false);
  const [impersonationModal, setImpersonationModal] = useState<ImpersonationData | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [formData, setFormData] = useState({
    name: user.name,
    email: user.email,
    password: '',
    status: (user.status || 'active') as UserStatus,
  });

  useEffect(() => {
    setFormData({
      name: user.name,
      email: user.email,
      password: '',
      status: (user.status || 'active') as UserStatus,
    });
    setIsEditing(false);
    setSuccessMsg('');
    setImpersonationModal(null);
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSuccessMsg('');
    try {
      const payload: Record<string, unknown> = {
        name: formData.name,
        email: formData.email,
        status: formData.status,
      };
      if (formData.password.trim()) {
        payload.password = formData.password.trim();
      }

      await api.users.update(user.id, payload, product);
      onUpdated({ name: formData.name, email: formData.email, status: formData.status });
      setSuccessMsg(t('users.updated_msg'));
      toast.success(t('users.updated'));
      setIsEditing(false);
    } catch (err) {
      toast.error(t('users.update_failed'), errorMessage(err, t('common.action_failed')));
    } finally {
      setSaving(false);
    }
  };

  const handleImpersonate = async () => {
    setImpersonating(true);
    try {
      const res = await api.users.impersonate(user.id, product);
      setImpersonationModal((res?.data ?? null) as ImpersonationData | null);
    } catch (err) {
      toast.error(t('users.impersonate_failed'), errorMessage(err, t('common.action_failed')));
    } finally {
      setImpersonating(false);
    }
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 2000);
    } catch {
      toast.error(t('users.copy_failed'));
    }
  };

  const isSuspended = (user.status || 'active') === 'suspended';

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-ink-800">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center text-sm font-bold text-white shadow-soft">
            {user.name.split(' ').map(w => w[0]).join('').slice(0, 2)}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-ink-100">{user.name}</p>
              <span className={`text-3xs px-2 py-0.5 rounded-full font-semibold ${
                !isSuspended ? 'bg-emerald-500/15 text-emerald-300' : 'bg-danger-500/15 text-danger-300'
              }`}>
                {!isSuspended ? t('users.status_active') : t('users.status_suspended')}
              </span>
            </div>
            <p className="text-xs text-ink-400 flex items-center gap-1"><Mail className="w-3 h-3" /> <span dir="ltr">{user.email}</span></p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleImpersonate}
            disabled={impersonating}
            className="flex items-center gap-2 px-3.5 min-h-[38px] text-xs font-bold rounded-xl bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition-all duration-200 active:scale-95 disabled:opacity-50 cursor-pointer shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]"
            title={t('users.login_as')}
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>{impersonating ? t('users.connecting') : t('users.login')}</span>
          </button>

          {onToggleStatus && (
            <button
              onClick={onToggleStatus}
              className={`flex items-center gap-2 px-3.5 min-h-[38px] text-xs font-bold rounded-xl border transition-all duration-200 active:scale-95 cursor-pointer ${
                !isSuspended 
                  ? 'bg-ink-850 text-ink-300 hover:text-amber-300 border-ink-750 hover:border-amber-500/40 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]' 
                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
              }`}
              title={!isSuspended ? t('users.suspend_user') : t('users.activate_user')}
            >
              <Power className="w-3.5 h-3.5" />
              <span>{!isSuspended ? t('users.suspend_user') : t('users.activate_user')}</span>
            </button>
          )}

          <button
            onClick={() => setIsEditing(!isEditing)}
            className="flex items-center gap-2 px-3.5 min-h-[38px] text-xs font-bold rounded-xl bg-ink-850 text-ink-200 hover:bg-ink-800 hover:text-white border border-ink-750 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] transition-all duration-200 active:scale-95 cursor-pointer"
          >
            {isEditing ? <X className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
            <span>{isEditing ? t('common.cancel') : t('common.edit')}</span>
          </button>

          {onDelete && (
            <button
              onClick={onDelete}
              className="flex items-center gap-2 px-3.5 min-h-[38px] text-xs font-bold rounded-xl bg-danger-500/15 text-danger-300 border border-danger-500/30 hover:bg-danger-500/25 transition-all duration-200 active:scale-95 cursor-pointer"
              title={t('users.delete_user')}
              aria-label={t('users.delete_user')}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Impersonation Bridge Modal / Panel */}
      {impersonationModal && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs space-y-3 animate-fade-in">
          <div className="flex items-center justify-between">
            <span className="font-bold text-amber-300 flex items-center gap-1.5">
              <LogIn className="w-4 h-4" /> {t('users.impersonation_active')}
            </span>
            <button onClick={() => setImpersonationModal(null)} aria-label={t('common.close')} title={t('common.close')} className="text-ink-400 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-2xs text-ink-300">
            {t('users.authenticated_as')} <strong>{impersonationModal.user?.name}</strong> ({impersonationModal.user?.email}).
          </p>
          <div className="flex items-center gap-2 p-2 rounded-lg bg-ink-950/80 border border-ink-800">
            <span className="font-mono text-3xs text-ink-400 truncate flex-1">{impersonationModal.impersonation_token}</span>
            <button
              onClick={() => copyToClipboard(impersonationModal.impersonation_token ?? '')}
              className="flex items-center gap-1 text-3xs text-brand-400 hover:text-brand-300 shrink-0 font-medium"
            >
              {copiedToken ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              {copiedToken ? t('common.copied') : t('users.copy_token')}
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

      {/* Edit Form */}
      {isEditing ? (
        <form onSubmit={handleSave} className="p-4 rounded-xl bg-ink-950/80 border border-ink-800/80 space-y-3 animate-fade-in">
          <h4 className="text-xs font-bold uppercase tracking-wider text-brand-400">
            {t('users.edit_profile')}
          </h4>
          <div>
            <label className="block text-2xs text-ink-400 mb-1">{t('users.full_name')}</label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={e => setFormData({ ...formData, name: e.target.value })}
              className="input w-full text-xs"
            />
          </div>

          <div>
            <label className="block text-2xs text-ink-400 mb-1">{t('users.email')}</label>
            <input
              type="email"
              required
              value={formData.email}
              onChange={e => setFormData({ ...formData, email: e.target.value })}
              className="input w-full text-xs"
            />
          </div>

          <div>
            <label className="block text-2xs text-ink-400 mb-1">{t('users.account_status')}</label>
            <select
              value={formData.status}
              onChange={e => setFormData({ ...formData, status: e.target.value as UserStatus })}
              className="input w-full text-xs bg-ink-950"
            >
              <option value="active">{t('users.status_active')}</option>
              <option value="suspended">{t('users.status_suspended')}</option>
              <option value="banned">{t('users.status_banned')}</option>
            </select>
          </div>

          <div>
            <label className="block text-2xs text-ink-400 mb-1 flex items-center gap-1">
              <Key className="w-3 h-3 text-warning-400" /> {t('users.reset_password')}
            </label>
            <input
              type="password"
              placeholder={t('users.new_password')}
              value={formData.password}
              onChange={e => setFormData({ ...formData, password: e.target.value })}
              className="input w-full text-xs"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-ink-400 hover:text-white"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-brand-600 text-white hover:bg-brand-500 transition disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? t('common.saving') : t('common.save')}
            </button>
          </div>
        </form>
      ) : null}

      <div>
        <h4 className="text-sm font-semibold text-ink-100 mb-2">{t('users.th_products')}</h4>
        <div className="flex flex-wrap gap-2">{user.products.map(p => <ProductBadge key={p} product={p} />)}</div>
      </div>

      <div>
        <h4 className="text-sm font-semibold text-ink-100 mb-3">{t('users.payment_history')}</h4>
        {(user.payments ?? []).length === 0 ? (
          <div className="rounded-lg border border-ink-800 bg-ink-950/50 p-4">
            <EmptyState
              icon={<Wallet className="w-5 h-5" />}
              title={t('users.no_payments')}
              message={t('users.no_payments_msg')}
            />
          </div>
        ) : (
          <div className="space-y-2">
            {(user.payments ?? []).map(p => (
              <div key={p.id} className="rounded-lg border border-ink-800 bg-ink-950/50 p-3">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-mono text-xs text-ink-100" dir="ltr">{p.reference_id}</span>
                  <StatusBadge status={p.status} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-ink-400">{p.method} · {date(p.created_at)}</span>
                  <span className="text-sm font-semibold text-ink-100 tabular-nums">{money(p.submitted_amount, p.currency)}</span>
                </div>
                {p.reject_reason && <p className="text-xs text-danger-400 mt-1.5">{p.reject_reason}</p>}
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <h4 className="text-sm font-semibold text-ink-100 mb-3">{t('users.activity')}</h4>
        <div className="space-y-3">
          {(user.activity ?? []).length === 0 && <p className="text-xs text-ink-500">{t('users.no_activity')}</p>}
          {(user.activity ?? []).map((a, i) => (
            <div key={i} className="flex items-start gap-3">
              <div className="w-2 h-2 rounded-full bg-brand-400 mt-1.5 shrink-0" />
              <div className="flex-1">
                <p className="text-xs text-ink-200">{a.message}</p>
                <p className="text-2xs text-ink-500 mt-0.5">{timeAgo(a.at, locale)}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
