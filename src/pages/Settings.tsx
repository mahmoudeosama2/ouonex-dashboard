import { useEffect, useState, useCallback, useRef } from 'react';
import {
  Settings as SettingsIcon, Users, ScrollText, Activity, ShieldCheck,
  CheckCircle2, XCircle, Crown, Lock, Save, Loader2, Bell, Building,
  Zap, AlertTriangle, Smartphone,
  UserPlus, Edit2, Trash2, Mail, Phone, Key, CheckSquare, Square, Store, X, Search, Shield,
  Cpu, HardDrive, Database, Server, RefreshCw, Gauge,
  Wallet, CreditCard, Link2,
} from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { useConfirm } from '@/components/ConfirmActionModal';
import type { TeamMember, AuditLogEntry, Role, ServerMetrics } from '@/lib/types';
import { DataTable, type Column } from '@/components/DataTable';
import { ErrorState, EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/Layout';
import { CardSkeleton } from '@/components/Skeleton';
import { useRole } from '@/context/RoleContext';
import { useToast } from '@/context/ToastContext';
import { ROLES, ALL_PAGES, ALL_APPS, PAGE_ACCESS, type PageKey } from '@/lib/rbac';
import { dateTime, timeAgo } from '@/lib/format';
import { useLocale } from '@/context/LocaleContext';


type SubTab = 'team' | 'audit' | 'health' | 'general';

export function Settings({ onNavigate }: { onNavigate?: (p: PageKey) => void }) {
  const { t } = useLocale();
  const { canManageTeam } = useRole();
  const [tab, setTab] = useState<SubTab>('general');

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('settings.title')}
        description={t('settings.description')}
        icon={<SettingsIcon className="w-5 h-5 text-brand-400" />}
      />

      {/* Tactile Segmented SubTabs with Concentric Geometry */}
      <div className="p-1.5 bg-ink-950/80 border border-ink-800/80 rounded-2xl inline-flex flex-wrap items-center gap-1.5 backdrop-blur-md shadow-inner">
        {([
          { key: 'general', label: t('settings.tab_general'), icon: <SettingsIcon className="w-4 h-4" /> },
          { key: 'team', label: t('settings.tab_team'), icon: <Users className="w-4 h-4" /> },
          { key: 'audit', label: t('settings.tab_audit'), icon: <ScrollText className="w-4 h-4" /> },
          { key: 'health', label: t('settings.tab_health'), icon: <Activity className="w-4 h-4" /> },
        ] as const).map(tabItem => {
          const isActive = tab === tabItem.key;
          return (
            <button
              key={tabItem.key}
              onClick={() => setTab(tabItem.key)}
              className={`flex items-center gap-2 px-4 py-2 min-h-[42px] text-xs font-bold rounded-xl transition-all duration-200 active:scale-95 cursor-pointer ${
                isActive
                  ? 'bg-ink-800 text-brand-300 shadow-md border border-brand-500/30 scale-[1.02] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]'
                  : 'text-ink-400 hover:text-ink-200 hover:bg-ink-900/60'
              }`}
            >
              {tabItem.icon}
              <span>{tabItem.label}</span>
            </button>
          );
        })}
      </div>

      <div className="animate-fade-in">
        {tab === 'general' && <GeneralTab onNavigate={onNavigate} />}
        {tab === 'team' && <TeamTab canManage={canManageTeam} />}
        {tab === 'audit' && <AuditTab />}
        {tab === 'health' && <HealthTab />}
      </div>
    </div>
  );
}

function TeamTab({ canManage }: { canManage: boolean }) {
  const { t, locale } = useLocale();
  const toast = useToast();
  const { confirm, confirmDialog } = useConfirm();
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [formData, setFormData] = useState<{
    name: string;
    email: string;
    phone: string;
    password: string;
    role: Role;
    status: 'active' | 'inactive';
    assigned_apps: string[];
    permissions: PageKey[];
  }>({
    name: '',
    email: '',
    phone: '',
    password: '',
    role: 'employee',
    status: 'active',
    assigned_apps: ['digital_menu'],
    permissions: ['overview', 'digital_menu', 'users'],
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await api.team.list();
      setMembers(res);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openCreateModal = () => {
    setModalMode('create');
    setEditingId(null);
    setFormError(null);
    setFormData({
      name: '',
      email: '',
      phone: '',
      password: '',
      role: 'employee',
      status: 'active',
      assigned_apps: ['digital_menu'],
      permissions: ['overview', 'digital_menu', 'users', 'support'],
    });
    setModalOpen(true);
  };

  const openEditModal = (m: TeamMember) => {
    setModalMode('edit');
    setEditingId(m.id);
    setFormError(null);
    setFormData({
      name: m.name,
      email: m.email,
      phone: m.phone || '',
      password: '',
      role: m.role,
      status: m.status || 'active',
      assigned_apps: Array.isArray(m.assigned_apps) ? m.assigned_apps : [],
      permissions: Array.isArray(m.permissions) ? (m.permissions as PageKey[]) : (PAGE_ACCESS[m.role] || ['overview']),
    });
    setModalOpen(true);
  };

  const handleApplyRoleDefaults = (role: Role) => {
    const defaultPages = (PAGE_ACCESS[role] || ['overview']) as PageKey[];
    const defaultPagesStr = defaultPages as string[];
    const defaultApps: string[] = [];
    if (defaultPagesStr.includes('digital_menu')) defaultApps.push('digital_menu');
    if (defaultPagesStr.includes('dawaty')) defaultApps.push('dawaty');
    if (defaultPagesStr.includes('cv_maker')) defaultApps.push('cv_maker');
    if (defaultPagesStr.includes('qr_me')) defaultApps.push('qr_me');

    setFormData(prev => ({
      ...prev,
      role,
      permissions: defaultPages,
      assigned_apps: defaultApps.length > 0 ? defaultApps : prev.assigned_apps,
    }));
  };

  const toggleApp = (appId: string) => {
    setFormData(prev => {
      const exists = prev.assigned_apps.includes(appId);
      const nextApps = exists ? prev.assigned_apps.filter(a => a !== appId) : [...prev.assigned_apps, appId];
      // If toggled ON, ensure corresponding page is in permissions
      const nextPerms = [...prev.permissions];
      if (!exists && (appId === 'digital_menu' || appId === 'dawaty' || appId === 'cv_maker' || appId === 'qr_me' || appId === 'local_store')) {
        if (!nextPerms.includes(appId as PageKey)) {
          nextPerms.push(appId as PageKey);
        }
      }
      return { ...prev, assigned_apps: nextApps, permissions: nextPerms };
    });
  };

  const togglePermission = (pageKey: PageKey) => {
    setFormData(prev => {
      const exists = prev.permissions.includes(pageKey);
      const next = exists ? prev.permissions.filter(p => p !== pageKey) : [...prev.permissions, pageKey];
      return { ...prev, permissions: next };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!formData.name.trim() || !formData.email.trim()) {
      setFormError(t('set.name_and_email_are_required'));
      return;
    }

    if (modalMode === 'create' && (!formData.password || formData.password.length < 6)) {
      setFormError(t('set.password_is_required_min_6'));
      return;
    }

    setSubmitting(true);
    try {
      if (modalMode === 'create') {
        await api.team.create({
          name: formData.name.trim(),
          email: formData.email.trim(),
          phone: formData.phone.trim() || undefined,
          password: formData.password,
          role: formData.role,
          assigned_apps: formData.assigned_apps,
          permissions: formData.permissions,
        });
        toast.success(
          t('set.team_member_created'),
          formData.name
        );
        setModalOpen(false);
        load();
      } else if (editingId) {
        const payload: Parameters<typeof api.team.update>[1] = {
          name: formData.name.trim(),
          email: formData.email.trim(),
          phone: formData.phone.trim() || undefined,
          role: formData.role,
          status: formData.status,
          assigned_apps: formData.assigned_apps,
          permissions: formData.permissions,
        };
        if (formData.password.trim()) {
          payload.password = formData.password.trim();
        }
        await api.team.update(editingId, payload);
        toast.success(
          t('set.team_member_updated'),
          formData.name
        );
        setModalOpen(false);
        load();
      }
    } catch (err) {
      setFormError(errorMessage(err, t('set.failed_to_save_team_member')));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (m: TeamMember) => {
    if (m.role === 'owner') {
      toast.warning(t('set.cannot_delete_the_primary_owner'));
      return;
    }
    const confirmed = await confirm({
      title: t('set.delete_member_title'),
      message: t('set.are_you_sure_you_want', { p0: m.name }),
      confirmLabel: t('common.delete'),
      tone: 'danger',
    });
    if (!confirmed) return;

    try {
      await api.team.delete(m.id);
      toast.success(
        t('set.member_deleted'),
        m.name
      );
      setMembers(prev => prev.filter(x => x.id !== m.id));
    } catch (err) {
      toast.error(t('common.error'), errorMessage(err, t('set.failed_to_delete_member')));
    }
  };

  const roleLabel = (r: Role) => ROLES.find(x => x.id === r)?.label ?? r;

  const filteredMembers = members.filter(m => {
    const matchesSearch = !search || m.name.toLowerCase().includes(search.toLowerCase()) || m.email.toLowerCase().includes(search.toLowerCase());
    const matchesRole = roleFilter === 'all' || m.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  if (error) return <ErrorState message={t('set.failed_to_load_team_members')} onRetry={load} />;
  if (loading) return <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">{Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)}</div>;

  return (
    <div>
      {confirmDialog}
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm font-semibold text-ink-300">
            {t('set.p0_team_members', { p0: members.length })}
          </p>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-ink-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder={t('set.search_by_name_or_email')}
                className="input text-xs ps-9 pe-3 min-h-[42px] rounded-xl w-44 sm:w-60 bg-ink-950/80 border border-ink-800 focus:border-brand-500/50"
              />
            </div>
            <select
              value={roleFilter}
              onChange={e => setRoleFilter(e.target.value)}
              className="input text-xs min-h-[42px] px-3 rounded-xl bg-ink-950/80 border border-ink-800 text-ink-300 cursor-pointer"
            >
              <option value="all">{t('set.all_roles')}</option>
              {ROLES.map(r => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </select>
          </div>
        </div>

        {canManage ? (
          <button
            onClick={openCreateModal}
            className="btn-primary min-h-[42px] text-xs font-bold flex items-center justify-center gap-2 py-2 px-4 rounded-xl shadow-md shadow-brand-500/20 active:scale-95 transition-all cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>{t('set.add_employee')}</span>
          </button>
        ) : (
          <div className="flex items-center gap-2 text-xs text-ink-400 px-3.5 py-2 min-h-[42px] rounded-xl bg-ink-800/60 border border-ink-700/50">
            <Lock className="w-4 h-4 text-ink-400" />
            <span>{t('set.only_the_owner_can_manage')}</span>
          </div>
        )}
      </div>

      {/* Team Member Cards Grid */}
      {filteredMembers.length === 0 ? (
        <EmptyState
          title={t('set.no_team_members_found')}
          message={t('set.try_a_different_search_term')}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredMembers.map(m => {
            const isOwner = m.role === 'owner';
            const isActive = (m.status || 'active') === 'active';
            const apps = Array.isArray(m.assigned_apps) ? m.assigned_apps : [];

            return (
              <div key={m.id} className="card card-hover p-5 rounded-2xl flex flex-col justify-between gap-4 border border-ink-800/80 hover:border-ink-700/80 bg-ink-900/50 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] hover:-translate-y-0.5 hover:shadow-lg transition-all duration-200">
                <div>
                  {/* Top Row: Avatar, Name, Email, Status, Role */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className="w-12 h-12 rounded-xl flex items-center justify-center text-sm font-bold text-white shrink-0 shadow-sm border border-white/10"
                        style={{ backgroundColor: m.avatar_color || '#4f46e5' }}
                      >
                        {m.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-bold text-ink-100 truncate">{m.name}</p>
                          {isOwner && (
                            <span title="Primary Owner">
                              <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-ink-400 truncate flex items-center gap-1 mt-0.5">
                          <Mail className="w-3 h-3 text-ink-500 shrink-0" />
                          <span>{m.email}</span>
                        </p>
                        {m.phone && (
                          <p className="text-3xs text-ink-500 truncate flex items-center gap-1 font-mono mt-0.5">
                            <Phone className="w-2.5 h-2.5 text-ink-500 shrink-0" />
                            <span>{m.phone}</span>
                          </p>
                        )}
                        {!isOwner && m.referral_code && (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(m.referral_code!);
                              toast.success(locale === 'ar' ? 'تم نسخ كود الموظف' : 'Code copied', m.referral_code!);
                            }}
                            className="mt-1 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-brand-500/10 border border-brand-500/30 text-3xs font-mono font-bold text-brand-300 hover:bg-brand-500/20 transition-colors cursor-pointer"
                            title={locale === 'ar' ? 'اضغط لنسخ كود الموظف' : 'Click to copy staff code'}
                          >
                            <span>{m.referral_code}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span className={`badge text-2xs font-semibold rounded-lg ${
                        m.role === 'owner' ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30' :
                        m.role === 'admin' ? 'bg-brand-500/15 text-brand-400 border border-brand-500/30' :
                        m.role === 'sales' ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' :
                        m.role === 'support' ? 'bg-sky-500/15 text-sky-400 border border-sky-500/30' :
                        m.role === 'finance' ? 'bg-purple-500/15 text-purple-400 border border-purple-500/30' :
                        'bg-ink-500/15 text-ink-300 border border-ink-600/40'
                      }`}>
                        {roleLabel(m.role)}
                      </span>
                      <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-3xs font-medium ${
                        isActive
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                          : 'bg-danger-500/10 text-danger-400 border border-danger-500/20'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-400' : 'bg-danger-400'}`} />
                        {isActive ? (t('set.active')) : (t('set.inactive'))}
                      </span>
                    </div>
                  </div>

                  {/* Mid Row: Client Scopes & Metrics */}
                  <div className="grid grid-cols-2 gap-2.5 mt-3.5 pt-3.5 border-t border-ink-800/60">
                    <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-ink-950/60 border border-ink-800/80">
                      <Store className="w-4 h-4 text-brand-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-3xs text-ink-400 uppercase font-semibold">{t('set.assigned_restaurants')}</p>
                        <p className="text-xs font-bold text-ink-100 tabular-nums">
                          {isOwner ? (t('set.all_owner')) : `${m.assigned_restaurants_count || 0}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-ink-950/60 border border-ink-800/80">
                      <Users className="w-4 h-4 text-sky-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-3xs text-ink-400 uppercase font-semibold">{t('set.assigned_clients')}</p>
                        <p className="text-xs font-bold text-ink-100 tabular-nums">
                          {isOwner ? (t('set.all_owner')) : `${m.assigned_users_count || 0}`}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Apps & Permissions preview */}
                  <div className="mt-3 space-y-1.5">
                    <div className="flex items-center justify-between text-3xs text-ink-400">
                      <span>{t('set.assigned_apps')}</span>
                      <span className="text-ink-300 font-medium">
                        {isOwner ? (t('set.all_apps')) : (apps.length > 0 ? t('set.n_apps', { count: apps.length }) : (t('set.none')))}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {isOwner ? (
                        <span className="badge text-3xs rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/20">
                          {t('set.full_unrestricted_access')}
                        </span>
                      ) : apps.length > 0 ? (
                        apps.map(appId => {
                          const appObj = ALL_APPS.find(a => a.id === appId);
                          return (
                            <span key={appId} className="badge text-3xs rounded-lg bg-ink-800 text-ink-200 border border-ink-700">
                              {appObj?.name || appId}
                            </span>
                          );
                        })
                      ) : (
                        <span className="text-3xs text-ink-500 italic">{t('set.no_apps_assigned')}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Bottom Row: Actions */}
                <div className="flex items-center justify-between pt-3 border-t border-ink-800/60 mt-1">
                  <span className="text-3xs text-ink-500">
                    {m.last_active ? `${t('set.active_2')} ${timeAgo(m.last_active, locale)}` : ''}
                  </span>

                  {canManage && (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => openEditModal(m)}
                        className="px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-xl text-ink-200 hover:text-white bg-ink-800/90 hover:bg-ink-700/90 border border-ink-700/80 transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
                        title={t('set.edit_details_permissions')}
                      >
                        <Edit2 className="w-3.5 h-3.5 text-brand-400" />
                        <span>{t('set.edit')}</span>
                      </button>

                      {!isOwner && (
                        <button
                          onClick={() => handleDelete(m)}
                          className="w-9 h-9 flex items-center justify-center text-ink-400 hover:text-danger-400 hover:bg-danger-500/10 rounded-xl transition-all active:scale-90 border border-transparent hover:border-danger-500/20 cursor-pointer"
                          title={t('set.delete_account')}
                          aria-label={t('set.delete_account')}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Add / Edit Team Member */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-950/85 backdrop-blur-md animate-fade-in">
          <div className="card max-w-2xl w-full p-6 space-y-5 rounded-2xl shadow-2xl border border-ink-700/80 max-h-[92vh] overflow-y-auto shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-ink-800">
              <h3 className="text-base font-bold text-ink-50 flex items-center gap-2">
                <Shield className="w-5 h-5 text-brand-400" />
                <span>
                  {modalMode === 'create'
                    ? (t('set.add_employee_assign_permissions'))
                    : (t('set.edit_employee_permissions'))}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label={t('common.close')}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-400 hover:text-ink-200 hover:bg-ink-800/60 transition active:scale-90 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3.5 rounded-xl bg-danger-500/10 border border-danger-500/25 text-danger-300 text-xs flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span className="font-medium">{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Basic Information */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-brand-400 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  <span>{t('set.personal_login_credentials')}</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-2xs font-semibold text-ink-300 mb-1">
                      {t('set.full_name')}
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.name}
                      onChange={e => setFormData({ ...formData, name: e.target.value })}
                      placeholder="e.g. Mostafa Mahmoud"
                      className="input w-full min-h-[42px] rounded-xl text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-2xs font-semibold text-ink-300 mb-1">
                      {t('set.email_address')}
                    </label>
                    <input
                      type="email"
                      required
                      value={formData.email}
                      onChange={e => setFormData({ ...formData, email: e.target.value })}
                      placeholder="staff@ouonex.com"
                      className="input w-full min-h-[42px] rounded-xl text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-2xs font-semibold text-ink-300 mb-1">
                      {t('set.phone_number')}
                    </label>
                    <input
                      type="tel"
                      value={formData.phone}
                      onChange={e => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="+2010..."
                      className="input w-full min-h-[42px] rounded-xl text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-2xs font-semibold text-ink-300 mb-1">
                      {modalMode === 'create'
                        ? (t('set.password_for_dashboard_apps'))
                        : (t('set.new_password_leave_empty_to'))}
                    </label>
                    <input
                      type="password"
                      required={modalMode === 'create'}
                      value={formData.password}
                      onChange={e => setFormData({ ...formData, password: e.target.value })}
                      placeholder={modalMode === 'create' ? '••••••••' : (t('set.unchanged'))}
                      className="input w-full min-h-[42px] rounded-xl text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-2xs font-semibold text-ink-300 mb-1">
                      {t('set.role')}
                    </label>
                    <select
                      value={formData.role}
                      onChange={e => {
                        const nextRole = e.target.value as Role;
                        setFormData({ ...formData, role: nextRole });
                        handleApplyRoleDefaults(nextRole);
                      }}
                      className="input w-full min-h-[42px] rounded-xl text-xs bg-ink-950 cursor-pointer"
                    >
                      <option value="employee">{t('set.employee_operations')}</option>
                      <option value="sales">{t('set.sales_clients')}</option>
                      <option value="support">{t('set.support_specialist')}</option>
                      <option value="finance">{t('set.finance_manager')}</option>
                      <option value="admin">{t('set.general_administrator')}</option>
                    </select>
                  </div>

                  {modalMode === 'edit' && (
                    <div>
                      <label className="block text-2xs font-semibold text-ink-300 mb-1">
                        {t('set.account_status')}
                      </label>
                      <select
                        value={formData.status}
                        onChange={e => setFormData({ ...formData, status: e.target.value as 'active' | 'inactive' })}
                        className="input w-full min-h-[42px] rounded-xl text-xs bg-ink-950 cursor-pointer"
                      >
                        <option value="active">{t('set.active_login_allowed')}</option>
                        <option value="inactive">{t('set.inactive_suspended')}</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>

              {/* Assigned Apps Section */}
              <div className="space-y-2.5 pt-3 border-t border-ink-800">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-brand-400 flex items-center gap-1.5">
                    <Store className="w-3.5 h-3.5" />
                    <span>{t('set.permitted_applications')}</span>
                  </h4>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, assigned_apps: ALL_APPS.map(a => a.id) }))}
                      className="text-3xs text-brand-400 hover:text-brand-300 font-semibold cursor-pointer"
                    >
                      {t('set.select_all')}
                    </button>
                    <span className="text-ink-600">|</span>
                    <button
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, assigned_apps: [] }))}
                      className="text-3xs text-ink-400 hover:text-ink-200 cursor-pointer"
                    >
                      {t('set.clear')}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ALL_APPS.map(app => {
                    const isChecked = formData.assigned_apps.includes(app.id);
                    return (
                      <div
                        key={app.id}
                        onClick={() => toggleApp(app.id)}
                        className={`flex items-center gap-2.5 p-3 rounded-xl border min-h-[44px] cursor-pointer transition-all duration-200 select-none active:scale-[0.98] ${
                          isChecked
                            ? 'bg-brand-500/10 border-brand-500/40 text-brand-200 shadow-sm'
                            : 'bg-ink-950/50 border-ink-800/80 text-ink-400 hover:bg-ink-900/60'
                        }`}
                      >
                        {isChecked ? (
                          <CheckSquare className="w-4 h-4 text-brand-400 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-ink-500 shrink-0" />
                        )}
                        <span className="text-xs font-semibold">{app.name}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Dashboard Pages Permissions Section */}
              <div className="space-y-2.5 pt-3 border-t border-ink-800">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-brand-400 flex items-center gap-1.5">
                      <Key className="w-3.5 h-3.5" />
                      <span>{t('set.allowed_dashboard_pages')}</span>
                    </h4>
                    <p className="text-3xs text-ink-400 mt-0.5">
                      {t('set.staff_will_only_see_these')}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, permissions: ALL_PAGES.map(p => p.key) }))}
                      className="text-3xs text-brand-400 hover:text-brand-300 font-semibold cursor-pointer"
                    >
                      {t('set.select_all')}
                    </button>
                    <span className="text-ink-600">|</span>
                    <button
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, permissions: ['overview'] }))}
                      className="text-3xs text-ink-400 hover:text-ink-200 cursor-pointer"
                    >
                      {t('set.overview_only')}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {ALL_PAGES.map(page => {
                    const isChecked = formData.permissions.includes(page.key);
                    return (
                      <div
                        key={page.key}
                        onClick={() => togglePermission(page.key)}
                        className={`flex items-center gap-2 p-2.5 rounded-xl border min-h-[40px] cursor-pointer transition-all duration-200 select-none active:scale-[0.98] ${
                          isChecked
                            ? 'bg-brand-500/10 border-brand-500/40 text-brand-200 font-semibold shadow-sm'
                            : 'bg-ink-950/40 border-ink-800/80 text-ink-400 hover:bg-ink-900/40'
                        }`}
                      >
                        {isChecked ? (
                          <CheckSquare className="w-3.5 h-3.5 text-brand-400 shrink-0" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-ink-600 shrink-0" />
                        )}
                        <span className="text-xs truncate font-medium">
                          {locale === 'ar' ? page.labelAr : page.labelEn}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-ink-800">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 min-h-[42px] text-xs font-semibold rounded-xl text-ink-300 hover:bg-ink-800 transition active:scale-95 cursor-pointer"
                >
                  {t('set.cancel')}
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary min-h-[44px] text-xs font-bold flex items-center gap-2 py-2 px-6 rounded-xl shadow-lg shadow-brand-500/20 active:scale-95 transition-all cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{t('set.saving_2')}</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>{modalMode === 'create' ? (t('set.create_account')) : (t('set.save_changes'))}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}


function AuditTab() {
  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await api.audit.list({ page, per_page: 15 });
      setEntries(res.data);
      setTotal(res.meta.total);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { load(); }, [load]);

  if (error) return <ErrorState message="Failed to load audit log." onRetry={load} />;

  const columns: Column<AuditLogEntry>[] = [
    { key: 'action', header: 'Action', sortValue: r => r.action, render: r => (
      <span className={`badge ${r.action === 'approve' ? 'bg-success-500/15 text-success-400 border border-success-500/30' : 'bg-danger-500/15 text-danger-400 border border-danger-500/30'}`}>
        {r.action === 'approve' ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
        {r.action === 'approve' ? 'Approved' : 'Rejected'}
      </span>
    ) },
    { key: 'entity', header: 'Entity', render: r => <span className="text-xs text-ink-300">{r.entity}</span> },
    { key: 'entity_id', header: 'ID', render: r => <span className="font-mono text-xs text-ink-400">{r.entity_id}</span> },
    { key: 'actor', header: 'Actor', sortValue: r => r.actor, render: r => (
      <div className="flex items-center gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5 text-ink-400" />
        <span className="text-sm text-ink-200">{r.actor}</span>
      </div>
    ) },
    { key: 'change', header: 'Change', render: r => (
      <span className="text-xs">
        <span className="text-ink-400">{r.before}</span>
        <span className="text-ink-500 mx-1">→</span>
        <span className={r.after === 'paid' ? 'text-success-400' : 'text-danger-400'}>{r.after}</span>
      </span>
    ) },
    { key: 'reason', header: 'Reason', render: r => r.reason ? <span className="text-xs text-ink-400 max-w-[200px] truncate block" title={r.reason}>{r.reason}</span> : <span className="text-ink-500">—</span> },
    { key: 'at', header: 'When', sortValue: r => r.at, render: r => <span className="text-xs text-ink-400">{dateTime(r.at)}</span> },
  ];

  return (
    <DataTable
      columns={columns}
      rows={entries}
      loading={loading}
      page={page}
      perPage={15}
      total={total}
      onPageChange={setPage}
      emptyTitle="No audit entries"
      emptyMessage="Audit log is empty."
    />
  );
}

function HealthTab() {
  const { t, locale, isRTL } = useLocale();
  const [metrics, setMetrics] = useState<ServerMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [secondsAgo, setSecondsAgo] = useState(0);

  const loadData = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const data = await api.system.serverMetrics();
      setMetrics(data);
      setLastUpdated(new Date());
      setSecondsAgo(0);
      setError(false);
    } catch (err) {
      if (import.meta.env.DEV) console.debug('server metrics failed', err);
      if (!metrics) setError(true);
    } finally {
      setLoading(false);
      if (isManual) setRefreshing(false);
    }
  }, [metrics]);

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      loadData(false);
    }, 15000);
    return () => clearInterval(interval);
  }, [autoRefresh, loadData]);

  useEffect(() => {
    if (!lastUpdated) return;
    const timer = setInterval(() => {
      setSecondsAgo(Math.floor((Date.now() - lastUpdated.getTime()) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [lastUpdated]);

  if (error && !metrics) {
    return <ErrorState message={t('set.failed_to_load_live_server')} onRetry={() => loadData(true)} />;
  }

  if (loading && !metrics) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {Array.from({ length: 2 }).map((_, i) => <CardSkeleton key={i} />)}
        </div>
      </div>
    );
  }

  const stressColor = 
    metrics?.stress_level === 'critical' ? 'text-danger-400 bg-danger-500/15 border-danger-500/30' :
    metrics?.stress_level === 'moderate' ? 'text-warning-400 bg-warning-500/15 border-warning-500/30' :
    'text-success-400 bg-success-500/15 border-success-500/30';

  const stressBarColor = 
    metrics?.stress_level === 'critical' ? 'bg-danger-500' :
    metrics?.stress_level === 'moderate' ? 'bg-warning-500' :
    'bg-success-500';

  const getUsageColor = (pct: number) => {
    if (pct >= 85) return { text: 'text-danger-400', bar: 'bg-danger-500', track: 'bg-danger-500/20' };
    if (pct >= 65) return { text: 'text-warning-400', bar: 'bg-warning-500', track: 'bg-warning-500/20' };
    return { text: 'text-emerald-400', bar: 'bg-emerald-500', track: 'bg-ink-800' };
  };

  const cpuColor = getUsageColor(metrics?.cpu.usage_percent || 0);
  const memColor = getUsageColor(metrics?.memory.usage_percent || 0);
  const diskColor = getUsageColor(metrics?.storage.usage_percent || 0);

  return (
    <div className="space-y-6">
      {/* Top Telemetry Header Bar */}
      <div className="card p-6 rounded-2xl bg-gradient-to-r from-ink-950 via-ink-900 to-ink-950 border border-ink-800/80 shadow-xl relative overflow-hidden shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]">
        <div className="absolute top-0 end-0 w-96 h-96 bg-brand-500/5 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-ink-800/80 border border-ink-700/60 flex items-center justify-center text-brand-400 shadow-inner shrink-0">
              <Server className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-base font-bold text-ink-100">
                  {t('set.live_server_hardware_telemetry')}
                </h2>
                <span className={`badge px-2.5 py-0.5 text-xs font-semibold rounded-full border ${stressColor}`}>
                  <span className="w-2 h-2 rounded-full bg-current animate-pulse me-1" />
                  {isRTL ? metrics?.stress_status_ar : metrics?.stress_status_en}
                </span>
              </div>
              <p className="text-xs text-ink-400 mt-1 flex flex-wrap items-center gap-2">
                <span>{metrics?.system.os_name}</span>
                <span>•</span>
                <span>PHP {metrics?.system.php_version}</span>
                <span>•</span>
                <span>Laravel {metrics?.system.laravel_version}</span>
                <span>•</span>
                <span className="text-ink-300 font-medium">
                  {t('set.uptime_p0', { p0: metrics?.system.uptime_human ?? '—' })}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setAutoRefresh(!autoRefresh)}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold border transition-all active:scale-95 flex items-center gap-2 cursor-pointer ${
                autoRefresh 
                  ? 'bg-brand-500/10 text-brand-300 border-brand-500/30 shadow-sm' 
                  : 'bg-ink-900 text-ink-400 border-ink-800 hover:text-ink-200'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${autoRefresh ? 'bg-brand-400 animate-ping' : 'bg-ink-600'}`} />
              <span>
                {autoRefresh ? t('set.auto_refresh_on') : t('set.auto_refresh_off')}
              </span>
            </button>

            <button
              onClick={() => loadData(true)}
              disabled={refreshing}
              className="btn-secondary min-h-[42px] text-xs font-semibold flex items-center gap-2 py-2 px-4 rounded-xl active:scale-95 transition-all cursor-pointer shadow-sm"
              title={t('set.refresh_telemetry')}
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-brand-400' : ''}`} />
              <span>{t('set.refresh')}</span>
            </button>

            {lastUpdated && (
              <span className="text-2xs text-ink-500 whitespace-nowrap font-mono px-1">
                {t('set.secondsago_s_ago', { secondsAgo })}
              </span>
            )}
          </div>
        </div>

        {/* Global Stress Score Meter */}
        <div className="mt-5 pt-4 border-t border-ink-800/80">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="text-ink-400 font-semibold flex items-center gap-1.5">
              <Gauge className="w-4 h-4 text-brand-400" />
              {t('set.overall_server_load_stress_gauge')}
            </span>
            <span className="font-mono font-bold text-ink-100 text-sm">
              {metrics?.stress_score}%
            </span>
          </div>
          <div className="w-full h-3 bg-ink-950 rounded-full overflow-hidden border border-ink-800/80 p-0.5">
            <div 
              className={`h-full transition-all duration-700 ease-out rounded-full ${stressBarColor}`} 
              style={{ width: `${Math.min(100, Math.max(5, metrics?.stress_score || 0))}%` }}
            />
          </div>
        </div>

        {/* Diagnostic Alerts (if any) */}
        {metrics?.alerts && metrics.alerts.length > 0 && (
          <div className="mt-4 space-y-2">
            {metrics.alerts.map((alert, idx) => (
              <div 
                key={idx}
                className={`p-3.5 rounded-xl border text-xs flex items-center gap-2.5 ${
                  alert.level === 'critical'
                    ? 'bg-danger-500/10 border-danger-500/30 text-danger-300'
                    : 'bg-warning-500/10 border-warning-500/30 text-warning-300'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span className="font-semibold">
                  {isRTL ? alert.message_ar : alert.message_en}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4 Core Hardware Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* CPU Load Card */}
        <div className="card p-5 rounded-2xl border border-ink-800/80 bg-ink-900/50 hover:border-ink-700/80 transition-all duration-200 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] hover:-translate-y-0.5 hover:shadow-lg">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-ink-400 flex items-center gap-1.5">
              <Cpu className="w-4 h-4 text-brand-400" />
              {t('set.cpu_compute')}
            </span>
            <span className="badge bg-ink-800/80 text-ink-300 text-2xs px-2 py-0.5 rounded-lg">
              {metrics?.cpu.cores} {t('set.cores')}
            </span>
          </div>

          <div className="flex items-baseline gap-2 mb-2">
            <span className={`text-2xl font-black font-mono tracking-tight ${cpuColor.text}`}>
              {metrics?.cpu.usage_percent}%
            </span>
            <span className="text-2xs text-ink-400 font-medium">
              {t('set.current_usage')}
            </span>
          </div>

          <div className="w-full h-2 bg-ink-950 rounded-full overflow-hidden mb-3 border border-ink-800">
            <div 
              className={`h-full transition-all duration-500 rounded-full ${cpuColor.bar}`}
              style={{ width: `${Math.min(100, metrics?.cpu.usage_percent || 0)}%` }}
            />
          </div>

          <div className="grid grid-cols-3 gap-1 pt-2.5 border-t border-ink-800/60 text-center">
            <div className="p-1 rounded-lg bg-ink-950/40">
              <p className="text-3xs text-ink-500 uppercase font-semibold">1m Load</p>
              <p className="text-xs font-mono font-bold text-ink-200">{metrics?.cpu.load_1m}</p>
            </div>
            <div className="p-1 rounded-lg bg-ink-950/40">
              <p className="text-3xs text-ink-500 uppercase font-semibold">5m Load</p>
              <p className="text-xs font-mono font-bold text-ink-200">{metrics?.cpu.load_5m}</p>
            </div>
            <div className="p-1 rounded-lg bg-ink-950/40">
              <p className="text-3xs text-ink-500 uppercase font-semibold">15m Load</p>
              <p className="text-xs font-mono font-bold text-ink-200">{metrics?.cpu.load_15m}</p>
            </div>
          </div>
        </div>

        {/* RAM Memory Card */}
        <div className="card p-5 rounded-2xl border border-ink-800/80 bg-ink-900/50 hover:border-ink-700/80 transition-all duration-200 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] hover:-translate-y-0.5 hover:shadow-lg">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-ink-400 flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-purple-400" />
              {t('set.system_memory')}
            </span>
            <span className="badge bg-ink-800/80 text-ink-300 text-2xs px-2 py-0.5 rounded-lg">
              {metrics?.memory.total_formatted} Total
            </span>
          </div>

          <div className="flex items-baseline gap-2 mb-2">
            <span className={`text-2xl font-black font-mono tracking-tight ${memColor.text}`}>
              {metrics?.memory.usage_percent}%
            </span>
            <span className="text-2xs text-ink-400 font-medium">
              {metrics?.memory.used_formatted} {t('set.used')}
            </span>
          </div>

          <div className="w-full h-2 bg-ink-950 rounded-full overflow-hidden mb-3 border border-ink-800">
            <div 
              className={`h-full transition-all duration-500 rounded-full ${memColor.bar}`}
              style={{ width: `${Math.min(100, metrics?.memory.usage_percent || 0)}%` }}
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-ink-800/60 text-xs">
            <div className="p-2 rounded-xl bg-ink-950/40 border border-ink-800/60">
              <p className="text-3xs text-ink-500 font-semibold">{t('set.free_memory')}</p>
              <p className="font-mono font-bold text-ink-200">{metrics?.memory.free_formatted}</p>
            </div>
            <div className="p-2 rounded-xl bg-ink-950/40 border border-ink-800/60">
              <p className="text-3xs text-ink-500 font-semibold">PHP Used / Peak</p>
              <p className="font-mono font-bold text-ink-200 truncate">
                {metrics?.memory.php_used_formatted} / {metrics?.memory.php_peak_formatted}
              </p>
            </div>
          </div>
        </div>

        {/* Storage / SSD Card */}
        <div className="card p-5 rounded-2xl border border-ink-800/80 bg-ink-900/50 hover:border-ink-700/80 transition-all duration-200 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] hover:-translate-y-0.5 hover:shadow-lg">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-ink-400 flex items-center gap-1.5">
              <HardDrive className="w-4 h-4 text-amber-400" />
              {t('set.storage_disk')}
            </span>
            <span className="badge bg-ink-800/80 text-ink-300 text-2xs px-2 py-0.5 rounded-lg">
              {metrics?.storage.total_formatted} Total
            </span>
          </div>

          <div className="flex items-baseline gap-2 mb-2">
            <span className={`text-2xl font-black font-mono tracking-tight ${diskColor.text}`}>
              {metrics?.storage.usage_percent}%
            </span>
            <span className="text-2xs text-ink-400 font-medium">
              {metrics?.storage.used_formatted} {t('set.used_2')}
            </span>
          </div>

          <div className="w-full h-2 bg-ink-950 rounded-full overflow-hidden mb-3 border border-ink-800">
            <div 
              className={`h-full transition-all duration-500 rounded-full ${diskColor.bar}`}
              style={{ width: `${Math.min(100, metrics?.storage.usage_percent || 0)}%` }}
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-ink-800/60 text-xs">
            <div className="p-2 rounded-xl bg-ink-950/40 border border-ink-800/60">
              <p className="text-3xs text-ink-500 font-semibold">{t('set.free_storage')}</p>
              <p className="font-mono font-bold text-ink-200">{metrics?.storage.free_formatted}</p>
            </div>
            <div className="p-2 rounded-xl bg-ink-950/40 border border-ink-800/60">
              <p className="text-3xs text-ink-500 font-semibold">{t('set.uploads_size')}</p>
              <p className="font-mono font-bold text-ink-200">{metrics?.storage.uploads_formatted}</p>
            </div>
          </div>
        </div>

        {/* Database Engine Card */}
        <div className="card p-5 rounded-2xl border border-ink-800/80 bg-ink-900/50 hover:border-ink-700/80 transition-all duration-200 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] hover:-translate-y-0.5 hover:shadow-lg">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-ink-400 flex items-center gap-1.5">
              <Database className="w-4 h-4 text-cyan-400" />
              {t('set.database_engine')}
            </span>
            <span className="badge bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 text-2xs px-2 py-0.5 rounded-lg uppercase font-mono font-bold">
              {metrics?.database.driver}
            </span>
          </div>

          <div className="flex items-baseline gap-2 mb-2">
            <span className="text-2xl font-black font-mono tracking-tight text-emerald-400 flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              {metrics?.database.ping_ms} ms
            </span>
            <span className="text-2xs text-ink-400 font-medium">
              {t('set.query_latency')}
            </span>
          </div>

          <div className="w-full h-2 bg-ink-950 rounded-full overflow-hidden mb-3 border border-ink-800">
            <div className="h-full bg-emerald-500 rounded-full" style={{ width: '100%' }} />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-ink-800/60 text-xs">
            <div className="p-2 rounded-xl bg-ink-950/40 border border-ink-800/60">
              <p className="text-3xs text-ink-500 font-semibold">{t('set.engine_state')}</p>
              <p className="font-bold text-emerald-400">
                {metrics?.database.connected ? (t('set.online_active')) : 'Disconnected'}
              </p>
            </div>
            <div className="p-2 rounded-xl bg-ink-950/40 border border-ink-800/60">
              <p className="text-3xs text-ink-500 font-semibold">{t('set.database_size')}</p>
              <p className="font-mono font-bold text-ink-200">{metrics?.database.size_formatted}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Connected Services & App Endpoints */}
      <div>
        <div className="flex items-center justify-between mb-3.5">
          <h3 className="text-sm font-bold text-ink-100 flex items-center gap-2">
            <Activity className="w-4 h-4 text-brand-400" />
            <span>{t('set.connected_applications_microservices_status')}</span>
          </h3>
          <span className="text-2xs text-ink-400">
            {t('set.live_health_probes_for_apis')}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {metrics?.services.map(s => (
            <div key={s.id} className="card p-5 rounded-2xl border border-ink-800/80 bg-ink-950/40 hover:bg-ink-950/70 hover:border-ink-700/80 transition-all duration-200 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] hover:-translate-y-0.5 hover:shadow-md">
              <div className="flex items-center justify-between mb-3.5">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${s.reachable ? 'bg-success-500/10 text-success-400 border border-success-500/20' : 'bg-danger-500/10 text-danger-400 border border-danger-500/20'}`}>
                    {s.id === 'sms_gateway' ? <Smartphone className="w-5 h-5" /> : <Activity className="w-5 h-5" />}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-ink-100">
                      {isRTL && s.name_ar ? s.name_ar : s.name}
                    </p>
                    <p className="text-3xs text-ink-400 font-mono mt-0.5">
                      {s.id}
                    </p>
                  </div>
                </div>
                <span className={`badge text-2xs px-2.5 py-0.5 rounded-full ${s.reachable ? 'bg-success-500/15 text-success-400 border border-success-500/30' : 'bg-danger-500/15 text-danger-400 border border-danger-500/30'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${s.reachable ? 'bg-success-400 animate-pulse' : 'bg-danger-400'} me-1.5`} />
                  {s.reachable ? (t('set.operational')) : (t('set.offline'))}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 bg-ink-900/60 rounded-xl p-3 border border-ink-800/80 text-xs">
                <div>
                  <p className="text-3xs text-ink-500 uppercase font-semibold">{t('set.latency')}</p>
                  <p className="font-mono font-bold text-ink-200 mt-0.5">
                    {s.latency_ms} ms
                  </p>
                </div>
                <div>
                  <p className="text-3xs text-ink-500 uppercase font-semibold">{t('set.last_sync')}</p>
                  <p className="text-xs text-ink-300 font-medium mt-0.5">
                    {timeAgo(s.last_sync, locale)}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Server Environment & Infrastructure Specifications */}
      <div className="card p-6 rounded-2xl border border-ink-800/80 bg-ink-900/40 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]">
        <h4 className="text-xs font-bold uppercase tracking-wider text-ink-400 mb-3.5 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>{t('set.cloud_infrastructure_runtime_specs')}</span>
        </h4>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-ink-950/60 border border-ink-800/80">
            <p className="text-3xs text-ink-500 uppercase font-semibold mb-1">Operating System</p>
            <p className="font-bold text-ink-200 truncate" title={metrics?.system.os_name}>
              {metrics?.system.os_family}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-ink-950/60 border border-ink-800/80">
            <p className="text-3xs text-ink-500 uppercase font-semibold mb-1">PHP Engine</p>
            <p className="font-bold text-ink-200">
              v{metrics?.system.php_version}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-ink-950/60 border border-ink-800/80">
            <p className="text-3xs text-ink-500 uppercase font-semibold mb-1">Framework Core</p>
            <p className="font-bold text-ink-200">
              Laravel {metrics?.system.laravel_version}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-ink-950/60 border border-ink-800/80">
            <p className="text-3xs text-ink-500 uppercase font-semibold mb-1">Public IP / Host</p>
            <p className="font-mono font-bold text-ink-200">
              {metrics?.system.server_ip}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-ink-950/60 border border-ink-800/80">
            <p className="text-3xs text-ink-500 uppercase font-semibold mb-1">OPcache Accelerator</p>
            <p className="font-bold text-emerald-400 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              {metrics?.system.opcache_enabled ? 'Enabled (Fast)' : 'Disabled'}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-ink-950/60 border border-ink-800/80">
            <p className="text-3xs text-ink-500 uppercase font-semibold mb-1">Memory Limit</p>
            <p className="font-mono font-bold text-ink-200">
              {metrics?.memory.php_memory_limit}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

type GeneralForm = {
  dashboard_name: string;
  timezone: string;
  currency: string;
  email_notifications: boolean;
  auto_refresh_seconds: number;
  global_kill_switch: boolean;
  vodafone_cash_number: string;
  vodafone_cash_link: string;
  instapay_address: string;
  instapay_link: string;
};

const GENERAL_DEFAULTS: GeneralForm = {
  dashboard_name: 'Ouonex Dashboard',
  timezone: 'Africa/Cairo',
  currency: 'EGP',
  email_notifications: true,
  auto_refresh_seconds: 30,
  global_kill_switch: false,
  vodafone_cash_number: '',
  vodafone_cash_link: '',
  instapay_address: '',
  instapay_link: '',
};

/** Keys whose effective value can be forced by the kill switch (shown in the banner). */
const KILL_SWITCH_WATCHED = [
  'menu_free_mode', 'dawety_free_mode', 'dawaty_free_mode', 'cv_free_mode', 'qr_me_free_mode',
  'menu_price_monthly', 'menu_price_yearly', 'cv_price_single', 'cv_price_subscription', 'dawaty_invitation_price',
];

function GeneralTab({ onNavigate }: { onNavigate?: (p: PageKey) => void }) {
  const toast = useToast();
  const { t } = useLocale();
  // C11: the form holds only stored `data`; `effective` is used for the kill-switch banner.
  const [form, setForm] = useState<GeneralForm>(GENERAL_DEFAULTS);
  const [stored, setStored] = useState<Record<string, unknown>>({});
  const [effective, setEffective] = useState<Record<string, unknown>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLoadedRef = useRef(false);
  // Only changed keys are POSTed (the server merges), so defaults/effective values are never written.
  const pendingRef = useRef<Record<string, unknown>>({});

  const load = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    isLoadedRef.current = false;
    api.settings.get().then(({ data, effective: eff }) => {
      setStored(data);
      setEffective(eff);
      setForm({
        dashboard_name: String(data.dashboard_name ?? GENERAL_DEFAULTS.dashboard_name),
        timezone: String(data.timezone ?? GENERAL_DEFAULTS.timezone),
        currency: String(data.currency ?? GENERAL_DEFAULTS.currency),
        email_notifications: data.email_notifications === undefined ? true : !!data.email_notifications,
        auto_refresh_seconds: Number(data.auto_refresh_seconds ?? 30) || 30,
        global_kill_switch: !!(data.global_kill_switch ?? data.global_emergency_free_mode),
        vodafone_cash_number: String(data.vodafone_cash_number ?? ''),
        vodafone_cash_link: String(data.vodafone_cash_link ?? ''),
        instapay_address: String(data.instapay_address ?? ''),
        instapay_link: String(data.instapay_link ?? ''),
      });
      setLoading(false);
      setTimeout(() => {
        isLoadedRef.current = true;
      }, 400);
    }).catch(err => {
      setLoadError(errorMessage(err, t('set.load_failed')));
      setLoading(false);
    });
  }, [t]);

  useEffect(() => {
    load();
  }, [load]);

  const flush = async (showToast = false) => {
    const payload = pendingRef.current;
    if (Object.keys(payload).length === 0) {
      if (showToast) toast.success(t('common.save'), t('set.saved_desc'));
      return;
    }
    pendingRef.current = {};
    setAutoSaveStatus('saving');
    setSaving(true);
    try {
      await api.settings.save(payload);
      setStored(prev => ({ ...prev, ...payload }));
      setAutoSaveStatus('saved');
      if (showToast) toast.success(t('common.save'), t('set.saved_desc'));
      api.settings.get().then(r => setEffective(r.effective)).catch(() => {
        // Display-only refresh of the kill-switch banner; the save already succeeded.
      });
      setTimeout(() => {
        setAutoSaveStatus(prev => prev === 'saved' ? 'idle' : prev);
      }, 3000);
    } catch (err) {
      pendingRef.current = { ...payload, ...pendingRef.current };
      setAutoSaveStatus('error');
      toast.error(t('set.save_failed'), errorMessage(err, t('set.save_failed_desc')));
    } finally {
      setSaving(false);
    }
  };

  /** Maps form keys to the stored keys (kill switch writes the C4 key and its legacy alias). */
  const toStored = (key: keyof GeneralForm, val: unknown): Record<string, unknown> =>
    key === 'global_kill_switch' ? { global_kill_switch: val, global_emergency_free_mode: val } : { [key]: val };

  const queue = (key: keyof GeneralForm, val: GeneralForm[keyof GeneralForm], immediate: boolean) => {
    setForm(prev => ({ ...prev, [key]: val }));
    pendingRef.current = { ...pendingRef.current, ...toStored(key, val) };
    if (!isLoadedRef.current) return;
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    if (immediate) {
      flush(true);
    } else {
      setAutoSaveStatus('saving');
      debounceTimerRef.current = setTimeout(() => { flush(false); }, 1000);
    }
  };

  const handleToggle = (key: 'global_kill_switch' | 'email_notifications') => {
    queue(key, !form[key], true);
  };

  const updateField = <K extends keyof GeneralForm>(key: K, val: GeneralForm[K]) => {
    queue(key, val, false);
  };

  const handleSave = async () => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    await flush(true);
  };

  if (loading) {
    return <div className="text-sm text-ink-400">{t('common.loading')}</div>;
  }
  if (loadError) {
    return <ErrorState message={loadError} onRetry={load} />;
  }

  const killActive = form.global_kill_switch || !!(effective.global_kill_switch ?? effective.global_emergency_free_mode);
  const forcedRows = KILL_SWITCH_WATCHED
    .filter(k => k in effective && JSON.stringify(effective[k]) !== JSON.stringify(stored[k]))
    .map(k => ({ key: k, stored: stored[k] === undefined ? '—' : String(stored[k]), effective: String(effective[k]) }));

  return (
    <div className="max-w-2xl space-y-6">
      {/* C11: kill switch is forcing effective values; the stored values are untouched. */}
      {(killActive || forcedRows.length > 0) && (
        <div role="status" className="p-4 rounded-2xl bg-rose-950/40 border border-rose-500/50 text-rose-200 space-y-2">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-bold">{t('set.kill_banner_title')}</p>
              <p className="text-rose-300/80">{t('set.kill_banner_desc')}</p>
            </div>
          </div>
          {forcedRows.length > 0 && (
            <ul className="ps-8 space-y-0.5 text-2xs font-mono text-rose-200/90" dir="ltr">
              {forcedRows.map(r => (
                <li key={r.key}>{t('set.kill_banner_row', { key: r.key, stored: r.stored, effective: r.effective })}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Per-app prices, free modes, maintenance and payment methods live in each app's Settings tab. */}
      {onNavigate && (
        <div className="flex flex-wrap items-center gap-2 p-3 rounded-2xl bg-ink-900/60 border border-ink-800 text-xs">
          <span className="text-ink-300">{t('set.per_app_hint')}</span>
          {(['digital_menu', 'dawaty', 'cv_maker', 'qr_me'] as const).map(p => (
            <button key={p} type="button" onClick={() => onNavigate(p)} className="px-2.5 py-1 rounded-lg bg-ink-800 hover:bg-ink-700 text-brand-300 border border-ink-700">
              {t(`nav.${p}`)}
            </button>
          ))}
        </div>
      )}

      {/* Auto-save notification banner */}
      <div className="flex items-center justify-between p-4 rounded-2xl bg-ink-900/60 border border-ink-800 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-brand-500/10 text-brand-400 border border-brand-500/20 flex items-center justify-center shrink-0">
            <Zap className="w-4 h-4" />
          </div>
          <span className="text-xs text-ink-300 font-medium">
            {t('set.autosave_banner')}
          </span>
        </div>
        <div className="shrink-0">
          {autoSaveStatus === 'saving' && (
            <span className="flex items-center gap-1.5 text-xs text-brand-400 bg-brand-500/10 px-3 py-1.5 rounded-full border border-brand-500/20 animate-pulse font-semibold">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{t('set.saving')}</span>
            </span>
          )}
          {autoSaveStatus === 'saved' && (
            <span className="flex items-center gap-1.5 text-xs text-success-400 bg-success-500/10 px-3 py-1.5 rounded-full border border-success-500/20 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{t('set.autosaved')}</span>
            </span>
          )}
          {autoSaveStatus === 'idle' && (
            <span className="text-2xs text-ink-500 font-medium">{t('set.synced')}</span>
          )}
        </div>
      </div>

      <div className="card p-6 rounded-2xl space-y-4 border border-ink-800/80 bg-ink-900/40 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]">
        <div className="flex items-center gap-2.5 mb-1 pb-3 border-b border-ink-800/60">
          <Building className="w-4 h-4 text-brand-400" />
          <h3 className="text-sm font-bold text-ink-100">{t('settings.organization')}</h3>
        </div>
        <div>
          <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1.5">{t('settings.dashboard_name')}</label>
          <input
            type="text"
            value={form.dashboard_name}
            onChange={e => updateField('dashboard_name', e.target.value)}
            className="input w-full min-h-[42px] rounded-xl text-xs"
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1.5">{t('settings.timezone')}</label>
            <select
              value={form.timezone}
              onChange={e => updateField('timezone', e.target.value)}
              className="input w-full min-h-[42px] rounded-xl text-xs cursor-pointer bg-ink-950"
            >
              <option value="Africa/Cairo">Africa/Cairo (GMT+2)</option>
              <option value="Asia/Dubai">Asia/Dubai (GMT+4)</option>
              <option value="Europe/London">Europe/London (GMT)</option>
              <option value="America/New_York">America/New_York (GMT-5)</option>
            </select>
          </div>
          <div>
            <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1.5">{t('settings.currency')}</label>
            <select
              value={form.currency}
              onChange={e => updateField('currency', e.target.value)}
              className="input w-full min-h-[42px] rounded-xl text-xs cursor-pointer bg-ink-950"
            >
              <option value="EGP">{t('settings.currency_egp')}</option>
              <option value="USD">{t('settings.currency_usd')}</option>
              <option value="EUR">{t('settings.currency_eur')}</option>
              <option value="SAR">{t('settings.currency_sar')}</option>
            </select>
          </div>
        </div>
      </div>

      {/* ── GLOBAL PAYMENT GATEWAYS (الحسابات والروابط الافتراضية العامة لجميع التطبيقات) ── */}
      <div className="card p-6 rounded-2xl space-y-4 border border-ink-800/80 bg-ink-900/40 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]">
        <div className="flex items-center justify-between border-b border-ink-800/70 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-brand-500/10 text-brand-400 border border-brand-500/20">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-ink-100 flex items-center gap-2">
                <span>{t('set.global_payment_gateways')}</span>
                <span className="text-3xs font-semibold px-2 py-0.5 rounded-full bg-brand-500/15 text-brand-300 border border-brand-500/20">
                  {t('set.system_wide')}
                </span>
              </h3>
              <p className="text-2xs text-ink-400 mt-0.5">
                {t('set.default_payment_numbers_and_direct')}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Vodafone Cash Global Box */}
          <div className="p-4 rounded-xl bg-ink-950/60 border border-rose-500/30 space-y-3.5">
            <div className="flex items-center gap-2.5 pb-2.5 border-b border-ink-800/60">
              <div className="w-8 h-8 rounded-lg bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center justify-center font-bold text-xs shrink-0">
                <Phone className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold text-ink-100">
                {t('set.vodafone_cash')}
              </span>
            </div>

            <div>
              <label className="block text-2xs font-semibold text-ink-300 mb-1">
                {t('set.default_wallet_number')}
              </label>
              <div className="relative">
                <input
                  type="text"
                  dir="ltr"
                  value={form.vodafone_cash_number}
                  onChange={e => updateField('vodafone_cash_number', e.target.value)}
                  placeholder="01019603225"
                  className="input w-full ps-9 pe-3 min-h-[42px] rounded-xl text-xs font-mono font-bold"
                />
                <Phone className="w-4 h-4 text-ink-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div>
              <label className="block text-2xs font-semibold text-ink-300 mb-1">
                {t('set.direct_vodafone_cash_link')}
              </label>
              <div className="relative">
                <input
                  type="url"
                  dir="ltr"
                  value={form.vodafone_cash_link}
                  onChange={e => updateField('vodafone_cash_link', e.target.value)}
                  placeholder="http://vf.eg/vfcash?id=..."
                  className="input w-full ps-9 pe-3 min-h-[42px] rounded-xl text-xs font-mono"
                />
                <Link2 className="w-4 h-4 text-ink-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              <p className="text-3xs text-ink-500 mt-1">
                {t('set.global_direct_payment_link_for')}
              </p>
            </div>
          </div>

          {/* InstaPay Global Box */}
          <div className="p-4 rounded-xl bg-ink-950/60 border border-violet-500/30 space-y-3.5">
            <div className="flex items-center gap-2.5 pb-2.5 border-b border-ink-800/60">
              <div className="w-8 h-8 rounded-lg bg-violet-500/20 text-violet-400 border border-violet-500/30 flex items-center justify-center font-bold text-xs shrink-0">
                <CreditCard className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold text-ink-100">
                {t('set.instapay')}
              </span>
            </div>

            <div>
              <label className="block text-2xs font-semibold text-ink-300 mb-1">
                {t('set.default_instapay_address_ipa')}
              </label>
              <div className="relative">
                <input
                  type="text"
                  dir="ltr"
                  value={form.instapay_address}
                  onChange={e => updateField('instapay_address', e.target.value)}
                  placeholder="username@instapay"
                  className="input w-full px-3.5 min-h-[42px] rounded-xl text-xs font-mono font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block text-2xs font-semibold text-ink-300 mb-1">
                {t('set.direct_instapay_link')}
              </label>
              <div className="relative">
                <input
                  type="url"
                  dir="ltr"
                  value={form.instapay_link}
                  onChange={e => updateField('instapay_link', e.target.value)}
                  placeholder="https://ipn.eg/..."
                  className="input w-full ps-9 pe-3 min-h-[42px] rounded-xl text-xs font-mono"
                />
                <Link2 className="w-4 h-4 text-ink-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              <p className="text-3xs text-ink-500 mt-1">
                {t('set.global_direct_payment_link_for_2')}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ── GLOBAL EMERGENCY KILL SWITCH ── */}
      <div className={`card p-5 rounded-2xl space-y-3 border-2 transition-all duration-200 ${
        form.global_kill_switch
          ? 'bg-rose-950/20 border-rose-500/50 shadow-lg shadow-rose-500/10'
          : 'bg-ink-900/60 border-ink-800'
      }`}>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              form.global_kill_switch ? 'bg-rose-500 text-white shadow-md' : 'bg-ink-800 text-ink-400'
            }`}>
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-ink-100">{t('settings.kill_switch')}</h3>
                <span className={`text-2xs font-bold px-2 py-0.5 rounded-full ${
                  form.global_kill_switch ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' : 'bg-ink-800 text-ink-400'
                }`}>
                  {form.global_kill_switch ? t('settings.kill_switch_active') : t('settings.kill_switch_normal')}
                </span>
              </div>
              <p className="text-xs text-ink-400 mt-0.5">
                {t('settings.kill_switch_desc')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleToggle('global_kill_switch')}
            role="switch"
            aria-checked={form.global_kill_switch}
            aria-label={t('settings.kill_switch')}
            className={`relative w-12 h-6.5 rounded-full transition-colors shrink-0 cursor-pointer ${
              form.global_kill_switch ? 'bg-rose-600' : 'bg-ink-700'
            }`}
          >
            <span className={`absolute top-0.5 w-5.5 h-5.5 rounded-full bg-white transition-transform ${
              form.global_kill_switch ? 'translate-x-6 rtl:-translate-x-6' : 'translate-x-0.5 rtl:-translate-x-0.5'
            }`} />
          </button>
        </div>
      </div>

      <div className="card p-6 rounded-2xl space-y-4 border border-ink-800/80 bg-ink-900/40 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]">
        <div className="flex items-center gap-2.5 mb-1 pb-3 border-b border-ink-800/60">
          <Bell className="w-4 h-4 text-brand-400" />
          <h3 className="text-sm font-bold text-ink-100">{t('settings.notifications')}</h3>
        </div>
        <label className="flex items-center justify-between cursor-pointer p-3 rounded-xl bg-ink-950/40 border border-ink-800/60 hover:bg-ink-950/60 transition-colors">
          <div>
            <p className="text-xs font-bold text-ink-100">{t('settings.email_notifications')}</p>
            <p className="text-2xs text-ink-400 mt-0.5">{t('settings.email_notifications_desc')}</p>
          </div>
          <div className="flex items-center gap-2.5">
            <span className={`text-2xs font-semibold px-2 py-0.5 rounded-full border transition-all ${
              form.email_notifications
                ? 'bg-brand-500/20 text-brand-300 border-brand-500/40'
                : 'bg-ink-800 text-ink-400 border-ink-700'
            }`}>
              {form.email_notifications ? (t('set.enabled')) : (t('set.disabled'))}
            </span>
            <button
              type="button"
              onClick={() => handleToggle('email_notifications')}
              role="switch"
              aria-checked={form.email_notifications}
              aria-label={t('settings.email_notifications')}
              className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer ${form.email_notifications ? 'bg-brand-600' : 'bg-ink-700'}`}
            >
              <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-transform ${form.email_notifications ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0.5 rtl:-translate-x-0.5'}`} />
            </button>
          </div>
        </label>
        <div>
          <label className="block text-2xs font-semibold uppercase tracking-wider text-ink-300 mb-1.5">{t('settings.auto_refresh')}</label>
          <input
            type="number"
            min={10}
            max={120}
            value={form.auto_refresh_seconds}
            onChange={e => updateField('auto_refresh_seconds', Number(e.target.value))}
            className="input w-36 min-h-[42px] rounded-xl text-xs font-mono font-bold"
          />
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 pt-2">
        <div className="flex items-center gap-2">
          {autoSaveStatus === 'saving' && (
            <span className="flex items-center gap-1.5 text-xs text-brand-400 bg-brand-500/10 px-3 py-1.5 rounded-full border border-brand-500/20 animate-pulse font-semibold">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{t('set.autosaving')}</span>
            </span>
          )}
          {autoSaveStatus === 'saved' && (
            <span className="flex items-center gap-1.5 text-xs text-success-400 bg-success-500/10 px-3 py-1.5 rounded-full border border-success-500/20 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{t('set.saved_applied')}</span>
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleSave} disabled={saving} className="btn-primary min-h-[44px] px-6 rounded-xl font-bold active:scale-95 transition-all shadow-md flex items-center gap-2 cursor-pointer">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? t('common.saving') : t('common.save')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
