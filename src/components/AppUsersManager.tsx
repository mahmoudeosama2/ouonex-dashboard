import { useState, useEffect, useCallback } from 'react';
import {
  Users, UserPlus, Search, Edit3, Trash2, Power, CheckCircle2, AlertTriangle,
  X, Save, Key, Mail, Phone, FileSpreadsheet,
} from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import type { UserSearchResult, Product } from '@/lib/types';
import { DataTable, type Column } from '@/components/DataTable';
import { KPICard } from '@/components/KPICard';
import { useLocale } from '@/context/LocaleContext';
import { useToast } from '@/context/ToastContext';
import { date } from '@/lib/format';
import { exportToCsv } from '@/lib/exportCsv';

interface Props {
  product: Product;
  productNameAr: string;
  productNameEn: string;
  icon?: React.ReactNode;
}

type StatusFilter = 'all' | 'active' | 'suspended';

export function AppUsersManager({ product, productNameAr, productNameEn, icon }: Props) {
  const { t, locale } = useLocale();
  const toast = useToast();
  const appName = locale === 'ar' ? productNameAr : productNameEn;

  const [query, setQuery] = useState('');
  // DASH-04: server-side search, debounced.
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [statusCounts, setStatusCounts] = useState({ active: 0, suspended: 0 });
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [users, setUsers] = useState<UserSearchResult[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Modals state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editUser, setEditUser] = useState<UserSearchResult | null>(null);
  const [deleteUser, setDeleteUser] = useState<UserSearchResult | null>(null);
  const [saving, setSaving] = useState(false);

  // Add User Form
  const [newUserData, setNewUserData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    status: 'active' as 'active' | 'suspended',
  });

  // Edit User Form
  const [editFormData, setEditFormData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    status: 'active' as 'active' | 'suspended',
  });

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      // C11: product is sent on every users call; product=dawaty is served by DawatyBE only.
      const res = await api.users.search(debouncedQuery, page, product, statusFilter === 'all' ? undefined : statusFilter);
      setUsers(res.data);
      setTotal(res.meta.total);
    } catch (err) {
      setLoadError(errorMessage(err, ''));
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, page, product, statusFilter]);

  // DASH-04: KPI counts come from meta.total of dedicated queries, not the current page.
  const loadCounts = useCallback(async () => {
    try {
      const [a, s] = await Promise.all([
        api.users.search('', 1, product, 'active', 1),
        api.users.search('', 1, product, 'suspended', 1),
      ]);
      setStatusCounts({ active: a.meta.total, suspended: s.meta.total });
    } catch {
      // The list request surfaces the error banner; counts simply stay at their last value.
    }
  }, [product]);

  useEffect(() => { loadUsers(); }, [loadUsers]);
  useEffect(() => { loadCounts(); }, [loadCounts]);

  const refreshAll = () => { loadUsers(); loadCounts(); };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserData.name || !newUserData.email || !newUserData.password) {
      toast.error(t('users.missing_fields'), t('users.missing_fields_msg'));
      return;
    }
    setSaving(true);
    try {
      await api.users.create({
        ...newUserData,
        product,
      });
      toast.success(t('users.created'), t('users.created_in', { app: appName }));
      setAddModalOpen(false);
      setNewUserData({ name: '', email: '', phone: '', password: '', status: 'active' });
      refreshAll();
    } catch (err) {
      toast.error(t('users.create_failed'), errorMessage(err, t('common.action_failed')));
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        name: editFormData.name,
        email: editFormData.email,
        phone: editFormData.phone,
        status: editFormData.status,
      };
      if (editFormData.password.trim()) {
        payload.password = editFormData.password.trim();
      }

      await api.users.update(editUser.id, payload, product);
      toast.success(t('users.updated'), t('users.updated_msg'));
      setEditUser(null);
      refreshAll();
    } catch (err) {
      toast.error(t('users.update_failed'), errorMessage(err, t('common.action_failed')));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (u: UserSearchResult) => {
    const currentStatus = u.status || 'active';
    const nextStatus = currentStatus === 'active' ? 'suspended' : 'active';
    try {
      await api.users.toggleStatus(u.id, nextStatus, product);
      toast.success(
        nextStatus === 'active' ? t('users.activated') : t('users.suspended'),
        u.name
      );
      setUsers(prev => prev.map(item => item.id === u.id ? { ...item, status: nextStatus } : item));
      loadCounts();
    } catch (err) {
      toast.error(t('users.status_failed'), errorMessage(err, t('common.action_failed')));
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteUser) return;
    setSaving(true);
    try {
      await api.users.delete(deleteUser.id, product);
      toast.success(t('users.deleted'), deleteUser.name);
      setDeleteUser(null);
      refreshAll();
    } catch (err) {
      toast.error(t('users.delete_failed'), errorMessage(err, t('common.action_failed')));
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (u: UserSearchResult) => {
    setEditUser(u);
    setEditFormData({
      name: u.name,
      email: u.email,
      phone: u.phone || '',
      password: '',
      status: (u.status || 'active') as 'active' | 'suspended',
    });
  };

  const handleExportCsv = () => {
    const headers = ['ID', 'Name', 'Email', 'Phone', 'Status', 'Payments', 'Joined Date'];
    const data = users.map(u => [
      u.id,
      u.name,
      u.email,
      u.phone || '—',
      u.status || 'active',
      u.payment_count,
      date(u.joined_at),
    ]);
    exportToCsv(`${product}_users`, headers, data);
  };

  const columns: Column<UserSearchResult>[] = [
    {
      key: 'name',
      header: t('users.th_name'),
      sortValue: r => r.name,
      render: r => (
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center text-xs font-bold text-white shrink-0">
            {r.name.split(' ').map(w => w[0]).join('').slice(0, 2)}
          </div>
          <div>
            <p className="font-semibold text-ink-100 text-xs">{r.name}</p>
            <p className="text-3xs text-ink-400 font-mono">{r.id}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'contact',
      header: t('users.th_contact'),
      render: r => (
        <div className="space-y-0.5 text-xs">
          <p className="text-ink-300 flex items-center gap-1"><Mail className="w-3 h-3 text-ink-500" /> <span dir="ltr">{r.email}</span></p>
          {r.phone && <p className="text-ink-400 flex items-center gap-1 text-2xs"><Phone className="w-3 h-3 text-ink-500" /> <span dir="ltr">{r.phone}</span></p>}
        </div>
      ),
    },
    {
      key: 'status',
      header: t('common.status'),
      align: 'center',
      render: r => {
        const isActive = (r.status || 'active') === 'active';
        return (
          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-2xs font-semibold border ${
            isActive
              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
              : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-400' : 'bg-rose-400'}`} />
            {isActive ? t('users.status_active') : t('users.status_suspended')}
          </span>
        );
      },
    },
    ...(product === 'digital_menu' ? [{
      key: 'restaurants_count',
      header: t('users.th_restaurants'),
      align: 'center' as const,
      sortValue: (r: UserSearchResult) => r.restaurants_count ?? 0,
      render: (r: UserSearchResult) => <span className="tabular-nums text-xs text-ink-200">{r.restaurants_count ?? 0}</span>,
    }] : []),
    {
      key: 'joined',
      header: t('users.th_joined'),
      align: 'center',
      sortValue: r => r.joined_at,
      render: r => <span className="text-xs text-ink-400">{date(r.joined_at)}</span>,
    },
    {
      key: 'actions',
      header: t('common.actions'),
      align: 'end',
      render: r => {
        const isActive = (r.status || 'active') === 'active';
        return (
          <div className="flex items-center justify-end gap-2" onClick={e => e.stopPropagation()}>
            <button
              onClick={() => handleToggleStatus(r)}
              className={`min-w-[38px] min-h-[38px] rounded-xl text-xs font-semibold border flex items-center justify-center transition-all duration-200 active:scale-90 cursor-pointer ${
                isActive
                  ? 'bg-ink-900/90 hover:bg-rose-500/20 text-ink-400 hover:text-rose-400 border-ink-800 hover:border-rose-500/30 shadow-sm'
                  : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border-emerald-500/30 shadow-sm'
              }`}
              title={isActive ? t('users.suspend_user') : t('users.activate_user')}
              aria-label={isActive ? t('users.suspend_user') : t('users.activate_user')}
            >
              <Power className="w-4 h-4" />
            </button>

            <button
              onClick={() => openEdit(r)}
              className="min-w-[38px] min-h-[38px] rounded-xl bg-ink-900/90 hover:bg-ink-800 text-ink-300 hover:text-white border border-ink-800 hover:border-ink-700 transition-all duration-200 active:scale-90 flex items-center justify-center cursor-pointer shadow-sm"
              title={t('common.edit')}
              aria-label={t('common.edit')}
            >
              <Edit3 className="w-4 h-4 text-brand-400" />
            </button>

            <button
              onClick={() => setDeleteUser(r)}
              className="min-w-[38px] min-h-[38px] rounded-xl bg-ink-900/90 hover:bg-rose-500/20 text-ink-400 hover:text-rose-400 border border-ink-800 hover:border-rose-500/30 transition-all duration-200 active:scale-90 flex items-center justify-center cursor-pointer shadow-sm"
              title={t('users.delete_user')}
              aria-label={t('users.delete_user')}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top KPIs for this App's Users */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KPICard
          label={t('users.total_app_users', { app: appName })}
          value={statusFilter === 'all' && !debouncedQuery ? total : statusCounts.active + statusCounts.suspended}
          format="num"
          icon={icon || <Users className="w-4 h-4" />}
        />
        <KPICard
          label={t('users.kpi_active')}
          value={statusCounts.active}
          format="num"
          icon={<CheckCircle2 className="w-4 h-4" />}
          accent="success"
        />
        <KPICard
          label={t('users.kpi_suspended')}
          value={statusCounts.suspended}
          format="num"
          icon={<AlertTriangle className="w-4 h-4" />}
          accent="warning"
        />
      </div>

      {/* Control Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 rounded-2xl bg-ink-900/60 border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search aria-hidden="true" className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-500 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={e => { setQuery(e.target.value); setPage(1); }}
              placeholder={t('users.search_app', { app: appName })}
              aria-label={t('users.search_app', { app: appName })}
              className="input ps-9 min-h-[42px] rounded-xl w-full text-xs bg-ink-950/80 border border-ink-800 focus:border-brand-500/50"
            />
          </div>

          {/* Tactile Segmented Status Filter */}
          <div className="p-1.5 bg-ink-950/80 border border-ink-800/80 rounded-2xl inline-flex items-center gap-1.5 shadow-inner">
            {([
              { id: 'all', label: t('common.all') },
              { id: 'active', label: t('users.filter_active') },
              { id: 'suspended', label: t('users.filter_suspended') },
            ] as { id: StatusFilter; label: string }[]).map(tabItem => {
              const isActive = statusFilter === tabItem.id;
              return (
                <button
                  key={tabItem.id}
                  onClick={() => { setStatusFilter(tabItem.id); setPage(1); }}
                  className={`px-3 py-1.5 min-h-[38px] rounded-xl text-2xs font-bold transition-all duration-200 active:scale-95 cursor-pointer ${
                    isActive
                      ? 'bg-ink-800 text-brand-300 shadow-sm border border-brand-500/30 scale-[1.02] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]'
                      : 'text-ink-400 hover:text-ink-200 hover:bg-ink-900/60'
                  }`}
                >
                  {tabItem.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={handleExportCsv}
            className="flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold bg-ink-950/80 text-emerald-400 border border-emerald-500/30 hover:bg-ink-900 active:scale-95 transition-all cursor-pointer shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>{t('users.export')}</span>
          </button>

          <button
            onClick={() => setAddModalOpen(true)}
            className="btn-primary min-h-[42px] flex items-center gap-2 text-xs py-2 px-5 rounded-xl font-bold shadow-md shadow-brand-500/20 active:scale-95 transition-all cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>{t('users.add_user')}</span>
          </button>
        </div>
      </div>

      {/* Error banner if API unavailable */}
      {loadError && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>
              {t('users.load_failed_app', { app: appName })}
              {loadError ? ` — ${loadError}` : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={refreshAll}
            className="rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 py-1 font-bold text-rose-100 hover:bg-rose-500/30 transition"
          >
            {t('state.try_again')}
          </button>
        </div>
      )}

      {/* Users DataTable */}
      <DataTable
        searchable={false}
        columns={columns}
        rows={users}
        loading={loading}
        page={page}
        perPage={10}
        total={total}
        onPageChange={setPage}
        emptyTitle={debouncedQuery ? t('users.empty_title') : t('users.empty_app', { app: appName })}
        emptyMessage={debouncedQuery ? t('users.empty_desc') : t('users.empty_app_hint')}
      />

      {/* ── Modal: Add New User ── */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-950/85 backdrop-blur-md animate-fade-in">
          <div className="card w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto bg-ink-950 border border-ink-700/80 shadow-2xl rounded-2xl shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]">
            <div className="flex items-center justify-between p-5 border-b border-ink-800 bg-ink-900/50">
              <div className="flex items-center gap-2.5">
                <UserPlus className="w-5 h-5 text-brand-400" />
                <h3 className="text-sm font-bold text-ink-50">
                  {t('users.add_to_app', { app: appName })}
                </h3>
              </div>
              <button onClick={() => setAddModalOpen(false)} aria-label={t('common.close')} title={t('common.close')} className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-400 hover:text-white hover:bg-ink-800/60 active:scale-90 transition-all cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="p-6 space-y-4">
              <div>
                <label className="block text-2xs font-semibold text-ink-300 mb-1.5">
                  {t('users.full_name')} *
                </label>
                <input
                  type="text"
                  required
                  value={newUserData.name}
                  onChange={e => setNewUserData({ ...newUserData, name: e.target.value })}
                  placeholder={t('users.name_placeholder')}
                  className="input w-full min-h-[42px] rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-2xs font-semibold text-ink-300 mb-1.5">
                  {t('users.email')} *
                </label>
                <input
                  type="email"
                  required
                  value={newUserData.email}
                  onChange={e => setNewUserData({ ...newUserData, email: e.target.value })}
                  placeholder="user@example.com"
                  className="input w-full min-h-[42px] rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-2xs font-semibold text-ink-300 mb-1.5">
                  {t('users.phone')}
                </label>
                <input
                  type="text"
                  value={newUserData.phone}
                  onChange={e => setNewUserData({ ...newUserData, phone: e.target.value })}
                  placeholder="+20 100 000 0000"
                  className="input w-full min-h-[42px] rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-2xs font-semibold text-ink-300 mb-1.5">
                  {t('users.password')} *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newUserData.password}
                  onChange={e => setNewUserData({ ...newUserData, password: e.target.value })}
                  placeholder="••••••••"
                  className="input w-full min-h-[42px] rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-2xs font-semibold text-ink-300 mb-1.5">
                  {t('users.initial_status')}
                </label>
                <select
                  value={newUserData.status}
                  onChange={e => setNewUserData({ ...newUserData, status: e.target.value as 'active' | 'suspended' })}
                  className="input w-full min-h-[42px] rounded-xl text-xs bg-ink-950 cursor-pointer"
                >
                  <option value="active">{t('users.status_active')}</option>
                  <option value="suspended">{t('users.status_suspended')}</option>
                </select>
              </div>

              <div className="pt-4 border-t border-ink-800/80 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 min-h-[42px] rounded-xl text-xs font-semibold text-ink-400 hover:text-white hover:bg-ink-800 transition active:scale-95 cursor-pointer"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-primary min-h-[44px] px-6 rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg shadow-brand-500/20 active:scale-95 transition-all cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? t('common.saving') : t('users.save_create')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal: Edit User ── */}
      {editUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-950/85 backdrop-blur-md animate-fade-in">
          <div className="card w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto bg-ink-950 border border-ink-700/80 shadow-2xl rounded-2xl shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]">
            <div className="flex items-center justify-between p-5 border-b border-ink-800 bg-ink-900/50">
              <div className="flex items-center gap-2.5">
                <Edit3 className="w-5 h-5 text-brand-400" />
                <h3 className="text-sm font-bold text-ink-50">
                  {t('users.edit_named', { name: editUser.name })}
                </h3>
              </div>
              <button onClick={() => setEditUser(null)} aria-label={t('common.close')} title={t('common.close')} className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-400 hover:text-white hover:bg-ink-800/60 active:scale-90 transition-all cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateUser} className="p-6 space-y-4">
              <div>
                <label className="block text-2xs font-semibold text-ink-300 mb-1.5">
                  {t('users.full_name')}
                </label>
                <input
                  type="text"
                  required
                  value={editFormData.name}
                  onChange={e => setEditFormData({ ...editFormData, name: e.target.value })}
                  className="input w-full min-h-[42px] rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-2xs font-semibold text-ink-300 mb-1.5">
                  {t('users.email')}
                </label>
                <input
                  type="email"
                  required
                  value={editFormData.email}
                  onChange={e => setEditFormData({ ...editFormData, email: e.target.value })}
                  className="input w-full min-h-[42px] rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-2xs font-semibold text-ink-300 mb-1.5">
                  {t('users.phone')}
                </label>
                <input
                  type="text"
                  value={editFormData.phone}
                  onChange={e => setEditFormData({ ...editFormData, phone: e.target.value })}
                  className="input w-full min-h-[42px] rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-2xs font-semibold text-ink-300 mb-1.5 flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-warning-400" />
                  <span>{t('users.password_hint')}</span>
                </label>
                <input
                  type="password"
                  placeholder="••••••••"
                  value={editFormData.password}
                  onChange={e => setEditFormData({ ...editFormData, password: e.target.value })}
                  className="input w-full min-h-[42px] rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-2xs font-semibold text-ink-300 mb-1.5">
                  {t('users.account_status')}
                </label>
                <select
                  value={editFormData.status}
                  onChange={e => setEditFormData({ ...editFormData, status: e.target.value as 'active' | 'suspended' })}
                  className="input w-full min-h-[42px] rounded-xl text-xs bg-ink-950 cursor-pointer"
                >
                  <option value="active">{t('users.status_active')}</option>
                  <option value="suspended">{t('users.status_suspended')}</option>
                </select>
              </div>

              <div className="pt-4 border-t border-ink-800/80 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditUser(null)}
                  className="px-4 py-2 min-h-[42px] rounded-xl text-xs font-semibold text-ink-400 hover:text-white hover:bg-ink-800 transition active:scale-95 cursor-pointer"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-primary min-h-[44px] px-6 rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg shadow-brand-500/20 active:scale-95 transition-all cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? t('common.saving') : t('common.save')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal: Delete User Confirmation ── */}
      {deleteUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-950/85 backdrop-blur-md animate-fade-in">
          <div className="card w-full max-w-sm bg-ink-950 border border-rose-500/40 shadow-2xl rounded-2xl p-6 space-y-4 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-rose-500/15 text-rose-400 border border-rose-500/30 flex items-center justify-center shrink-0 shadow-sm">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-ink-50">{t('users.delete_user')}</h3>
                <p className="text-xs text-ink-400 mt-0.5">{deleteUser.name} (<span dir="ltr">{deleteUser.email}</span>)</p>
              </div>
            </div>

            <p className="text-xs text-ink-300 leading-relaxed">
              {t('users.confirm_delete')}
            </p>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-ink-800/80">
              <button
                onClick={() => setDeleteUser(null)}
                className="px-4 py-2 min-h-[42px] rounded-xl text-xs font-semibold text-ink-400 hover:text-white hover:bg-ink-800 transition active:scale-95 cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={handleDeleteUser}
                disabled={saving}
                className="px-5 py-2 min-h-[42px] rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white transition active:scale-95 shadow-md shadow-rose-500/20 disabled:opacity-50 cursor-pointer"
              >
                {saving ? t('common.deleting') : t('common.delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
