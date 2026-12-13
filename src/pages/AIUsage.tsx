import { useCallback, useEffect, useState } from 'react';
import { Sparkles, CheckCircle2, AlertCircle, Wallet, TrendingUp, Key, Plus, RefreshCw, Trash2, ShieldCheck, Zap, Power, Calendar, Clock, ExternalLink, Copy, Check } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { useConfirm } from '@/components/ConfirmActionModal';
import type { AIUsageSummary, AIScan, Product, AiApiKey, AIErrorDetail } from '@/lib/types';
import { KPICard } from '@/components/KPICard';
import { LineChart, BarChart, CHART_COLORS } from '@/components/Charts';
import { DataTable, type Column } from '@/components/DataTable';
import { FilterBar, type FilterItem } from '@/components/FilterBar';
import { CardSkeleton } from '@/components/Skeleton';
import { ErrorState } from '@/components/EmptyState';
import { PageHeader } from '@/components/Layout';
import { ProductBadge } from '@/components/Badge';
import { Modal } from '@/components/Modal';
import { num, usd, dateTime, timeAgo, durationSec } from '@/lib/format';
import { useLocale } from '@/context/LocaleContext';

export function AIUsage() {
  const { t, locale } = useLocale();
  const [summary, setSummary] = useState<AIUsageSummary | null>(null);
  const [scans, setScans] = useState<AIScan[]>([]);
  const [keys, setKeys] = useState<AiApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scansLoading, setScansLoading] = useState(true);
  const [keysError, setKeysError] = useState<string | null>(null);
  const [productFilter, setProductFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const { confirm, confirmDialog } = useConfirm();
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  // Key Pool Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newKey, setNewKey] = useState('');
  const [newPriority, setNewPriority] = useState<number>(1);
  const [savingKey, setSavingKey] = useState(false);
  const [testingKey, setTestingKey] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [keyActionId, setKeyActionId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [selectedError, setSelectedError] = useState<AIErrorDetail | null>(null);
  const [copiedError, setCopiedError] = useState(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Summary + key pool (filtered by date range only, as the summary endpoint expects).
  const loadData = useCallback(() => {
    setLoading(true);
    setError(null);
    Promise.all([
      api.ai.summary({ from: fromDate || undefined, to: toDate || undefined }),
      api.ai.keys.list().then(k => { setKeysError(null); return k; }).catch(err => {
        setKeysError(errorMessage(err, t('sys.ai_keys_failed')));
        return null;
      }),
    ]).then(([s, k]) => {
      setSummary(s);
      if (k && Array.isArray(k.data)) setKeys(k.data);
    }).catch(err => setError(errorMessage(err, t('sys.ai_load_failed')))).finally(() => setLoading(false));
  }, [fromDate, toDate, t]);

  // INT-16: scan log filters sent as the backend reads them (status, from, to, product, page, per_page).
  const loadScans = useCallback(() => {
    setScansLoading(true);
    api.ai.scans({
      product: productFilter === 'all' ? undefined : productFilter as Product,
      status: statusFilter === 'all' ? undefined : statusFilter,
      from: fromDate || undefined,
      to: toDate || undefined,
      page,
      per_page: 10,
    }).then(r => {
      setScans(r.data);
      setTotal(r.meta.total);
    }).catch(err => {
      showToast(errorMessage(err, t('sys.ai_scans_failed')));
    }).finally(() => setScansLoading(false));
  }, [productFilter, statusFilter, fromDate, toDate, page, t]);

  useEffect(() => { loadData(); }, [loadData]);
  useEffect(() => { loadScans(); }, [loadScans]);

  const handleTestCandidateKey = async () => {
    if (!newKey.trim()) {
      setTestResult({ success: false, message: t('sys.ai.please_enter_an_api_key_first') });
      return;
    }
    setTestingKey(true);
    setTestResult(null);
    try {
      const res = await api.ai.keys.test(newKey.trim(), 'gemini');
      setTestResult(res);
    } catch (e) {
      setTestResult({ success: false, message: errorMessage(e, t('sys.ai_connection_failed')) });
    } finally {
      setTestingKey(false);
    }
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim() || !newKey.trim()) return;
    setSavingKey(true);
    try {
      await api.ai.keys.create({
        account_label: newLabel.trim(),
        api_key: newKey.trim(),
        priority: newPriority,
        provider: 'gemini',
      });
      setModalOpen(false);
      setNewLabel('');
      setNewKey('');
      setTestResult(null);
      showToast(t('sys.ai.api_key_added_to_failover_pool'));
      loadData();
    } catch (err) {
      showToast(t('sys.ai_save_failed', { msg: errorMessage(err, '') }));
    } finally {
      setSavingKey(false);
    }
  };

  const handleResetCooldown = async (id: string) => {
    setKeyActionId(id);
    try {
      await api.ai.keys.resetCooldown(id);
      showToast(t('sys.ai.key_cooldown_reset_key_is_active'));
      loadData();
    } catch (e) {
      showToast(errorMessage(e, t('common.action_failed')));
    } finally {
      setKeyActionId(null);
    }
  };

  const handleToggleKeyStatus = async (key: AiApiKey) => {
    setKeyActionId(key.id);
    try {
      await api.ai.keys.update(key.id, { is_active: !key.is_active });
      showToast(key.is_active 
        ? t('sys.ai.key_disabled') 
        : t('sys.ai.key_activated'));
      loadData();
    } catch (e) {
      showToast(errorMessage(e, t('common.action_failed')));
    } finally {
      setKeyActionId(null);
    }
  };

  const handleDeleteKey = async (id: string) => {
    const ok = await confirm({ message: t('sys.ai_delete_key_confirm'), confirmLabel: t('common.delete') });
    if (!ok) return;
    setKeyActionId(id);
    try {
      await api.ai.keys.delete(id);
      showToast(t('sys.ai.key_deleted_successfully'));
      loadData();
    } catch (e) {
      showToast(errorMessage(e, t('common.action_failed')));
    } finally {
      setKeyActionId(null);
    }
  };

  if (error && !summary) return <ErrorState message={error} onRetry={loadData} />;
  if (!summary) return (
    <div>
      <PageHeader title={t('ai.title')} description={t('ai.description')} icon={<Sparkles className="w-5 h-5" />} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">{Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)}</div>
    </div>
  );

  const filters: FilterItem[] = [
    {
      type: 'select', label: t('finance.th_product'), value: productFilter,
      options: [
        { label: t('common.all'), value: 'all' },
        { label: 'Digital Menu', value: 'digital_menu' },
        { label: 'Dawaty', value: 'dawaty' },
      ],
      onChange: v => { setProductFilter(v); setPage(1); },
    },
    {
      type: 'select', label: t('ai.th_status'), value: statusFilter,
      options: [
        { label: t('common.all'), value: 'all' },
        { label: t('status.success'), value: 'success' },
        { label: t('status.failed'), value: 'failed' },
      ],
      onChange: v => { setStatusFilter(v); setPage(1); },
    },
    {
      type: 'custom',
      node: (
        <div className="flex items-center gap-2 text-xs text-ink-400">
          <label className="flex items-center gap-1.5">
            <span>{t('sys.ai_from')}</span>
            <input type="date" value={fromDate} max={toDate || undefined} onChange={e => { setFromDate(e.target.value); setPage(1); }} className="input py-1.5 text-xs" aria-label={t('sys.ai_from')} />
          </label>
          <label className="flex items-center gap-1.5">
            <span>{t('sys.ai_to')}</span>
            <input type="date" value={toDate} min={fromDate || undefined} onChange={e => { setToDate(e.target.value); setPage(1); }} className="input py-1.5 text-xs" aria-label={t('sys.ai_to')} />
          </label>
        </div>
      ),
    },
  ];

  const columns: Column<AIScan>[] = [
    { key: 'id', header: t('ai.th_scan_id'), sortValue: r => r.id, render: r => <span className="font-mono text-xs text-ink-100">{String(r.id ?? '').slice(0, 12)}...</span> },
    { key: 'product', header: t('finance.th_product'), render: r => <ProductBadge product={r.product} /> },
    { key: 'restaurant', header: t('ai.th_restaurant'), sortValue: r => r.restaurant_name ?? '', render: r => <span className="text-ink-200 font-medium">{r.restaurant_name ?? '—'}</span> },
    { 
      key: 'model', 
      header: t('sys.ai.model_key'), 
      render: r => (
        <div className="text-xs">
          <span className="font-mono text-ink-200 block">{r.model || '—'}</span>
          <span className="text-ink-400 text-[11px] block">{r.account_label || t('sys.ai_default_account')}</span>
        </div>
      )
    },
    {
      key: 'tokens',
      header: t('sys.ai.tokens_in_out'),
      render: r => (
        <span className="text-xs tabular-nums text-ink-300">
          {num(r.tokens_in || 0)} / {num(r.tokens_out || 0)} <span className="text-ink-400">({num((r.tokens_in || 0) + (r.tokens_out || 0))})</span>
        </span>
      )
    },
    { key: 'status', header: t('ai.th_status'), sortValue: r => r.status, render: r => (
      <span className={`badge ${r.status === 'success' ? 'bg-success-500/15 text-success-400 border border-success-500/30' : 'bg-danger-500/15 text-danger-400 border border-danger-500/30'}`}>
        <span className={`w-1.5 h-1.5 rounded-full ${r.status === 'success' ? 'bg-success-400' : 'bg-danger-400'}`} />
        {r.status === 'success' ? t('sys.ai.success') : t('sys.ai.failed')}
      </span>
    ) },
    { key: 'cost', header: t('ai.th_cost'), sortValue: r => r.cost, render: r => <span className="tabular-nums text-ink-200" dir="ltr">{usd(r.cost)}</span> },
    { key: 'duration', header: t('ai.th_duration'), sortValue: r => r.duration_ms, render: r => <span className="text-xs text-ink-400 tabular-nums">{durationSec(r.duration_ms)}</span> },
    { key: 'date', header: t('ai.th_date'), sortValue: r => r.created_at, render: r => <span className="text-xs text-ink-400">{dateTime(r.created_at)}</span> },
  ];

  return (
    <div>
      <PageHeader 
        title={t('ai.title')} 
        description={t('sys.ai_description')}
        icon={<Sparkles className="w-5 h-5 text-brand-400" />} 
      />

      {error && (
        <div role="alert" className="mb-4 p-3 bg-danger-500/10 border border-danger-500/30 text-danger-300 text-xs rounded-xl flex items-center justify-between">
          <span>{error}</span>
          <button onClick={loadData} className="btn-ghost text-xs">{t('state.try_again')}</button>
        </div>
      )}
      {loading && <p className="mb-2 text-2xs text-ink-500">{t('common.loading')}</p>}

      {toastMessage && (
        <div role="status" className="mb-4 p-3 bg-brand-500/20 border border-brand-500/40 text-brand-300 text-sm rounded-xl flex items-center justify-between animate-fade-in">
          <span>{toastMessage}</span>
          <button onClick={() => setToastMessage(null)} className="text-ink-400 hover:text-ink-200 text-xs" aria-label={t('common.close')}>✕</button>
        </div>
      )}

      {/* Primary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KPICard 
          label={t('ai.kpi_total_scans')} 
          value={summary.totalScans} 
          format="num" 
          icon={<Sparkles className="w-4 h-4" />} 
        />
        <KPICard 
          label={t('sys.ai.total_tokens_consumed')} 
          value={summary.totalTokens || (summary.totalTokensIn || 0) + (summary.totalTokensOut || 0)} 
          format="compactNum" 
          icon={<Zap className="w-4 h-4" />} 
          accent="default"
        />
        <KPICard 
          label={t('ai.kpi_success_rate')} 
          value={summary.successRate} 
          format="num" 
          icon={<CheckCircle2 className="w-4 h-4" />} 
          accent="success" 
        />
        <KPICard 
          label={t('ai.kpi_total_cost')} 
          value={summary.totalCost} 
          display={usd(summary.totalCost)}
          icon={<Wallet className="w-4 h-4" />} 
          accent="warning" 
        />
      </div>

      {/* GEMINI MULTI-ACCOUNT API KEY POOL & FAILOVER SECTION */}
      <div className="card p-6 rounded-2xl mb-6 border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5 pb-5 border-b border-ink-800/80">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30 flex items-center justify-center shadow-soft">
                <Key className="w-4 h-4" />
              </div>
              <h3 className="text-base font-bold text-ink-100">
                {t('sys.ai.gemini_multi_account_fallback_pool')}
              </h3>
            </div>
            <p className="text-xs text-ink-400 mt-1.5 leading-relaxed">
              {t('sys.ai.zero_downtime_failover_when_one_google')}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button 
              onClick={() => {
                setTestResult(null);
                setNewPriority(keys.length + 1);
                setModalOpen(true);
              }}
              className="btn-primary flex items-center gap-2 min-h-[42px] px-4 rounded-xl text-xs font-bold active:scale-95 transition-all shadow-md cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t('sys.ai.add_gemini_key')}</span>
            </button>
          </div>
        </div>

        {keysError && (
          <p role="alert" className="mb-3 text-xs text-danger-400">{keysError}</p>
        )}
        {/* Keys List */}
        {keys.length === 0 ? (
          <div className="text-center py-8 text-ink-400 text-sm">
            {t('sys.ai.no_custom_keys_found_system_is')}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {keys.map((k, index) => {
              const isRateLimited = k.status === 'rate_limited';
              const isQuotaExceeded = k.status === 'quota_exceeded';
              const isError = k.status === 'error';
              const isActive = k.is_active && !isRateLimited && !isQuotaExceeded && !isError;

              return (
                <div 
                  key={k.id} 
                  className={`card p-5 rounded-2xl border shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] transition-all flex flex-col justify-between ${
                    isActive ? 'border-success-500/30 bg-success-500/[0.02]' : 
                    isRateLimited ? 'border-amber-500/40 bg-amber-500/[0.03]' : 
                    isQuotaExceeded ? 'border-orange-500/40 bg-orange-500/[0.03]' : 
                    'border-danger-500/30 bg-danger-500/[0.02]'
                  }`}
                >
                  <div>
                    {/* Header */}
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2">
                        <span className={`text-[11px] font-mono px-2 py-0.5 rounded-lg font-semibold ${
                          index === 0 ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30' : 'bg-ink-800 text-ink-300'
                        }`}>
                          #{k.priority} {index === 0 ? t('sys.ai.primary') : t('sys.ai_fallback_n', { n: index })}
                        </span>
                        <h4 className="text-sm font-bold text-ink-100 truncate">{k.account_label}</h4>
                      </div>

                      {/* Status Badge */}
                      <span className={`badge text-[11px] ${
                        isActive ? 'bg-success-500/15 text-success-400 border border-success-500/30' :
                        isRateLimited ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30' :
                        isQuotaExceeded ? 'bg-orange-500/15 text-orange-400 border border-orange-500/30' :
                        'bg-danger-500/15 text-danger-400 border border-danger-500/30'
                      }`}>
                        {isActive ? t('sys.ai.active') :
                         isRateLimited ? t('sys.ai.cooldown_60s') :
                         isQuotaExceeded ? t('sys.ai.daily_quota_hit') :
                         t('sys.ai.disabled')}
                      </span>
                    </div>

                    {/* Masked Key */}
                    <div className="font-mono text-xs text-ink-400 bg-ink-950/70 px-3 py-2 rounded-xl mb-3 flex items-center justify-between border border-ink-800/80 shadow-inner">
                      <span>{k.masked_key}</span>
                      <span className="text-[10px] text-ink-500 uppercase font-bold">{k.provider}</span>
                    </div>

                    {/* Usage Stats */}
                    <div className="grid grid-cols-3 gap-2 text-center py-2.5 bg-ink-950/50 border border-ink-800/60 rounded-xl mb-3 text-xs">
                      <div>
                        <span className="text-ink-400 text-[10px] block font-semibold">{t('sys.ai.requests')}</span>
                        <span className="font-bold text-ink-100 tabular-nums">{num(k.total_requests)}</span>
                      </div>
                      <div>
                        <span className="text-ink-400 text-[10px] block font-semibold">{t('sys.ai.tokens')}</span>
                        <span className="font-bold text-ink-100 tabular-nums">{num(k.total_tokens)}</span>
                      </div>
                      <div>
                        <span className="text-ink-400 text-[10px] block font-semibold">{t('sys.ai.errors')}</span>
                        <span className={`font-bold tabular-nums ${k.failed_requests > 0 ? 'text-amber-400' : 'text-ink-300'}`}>
                          {num(k.failed_requests)}
                        </span>
                      </div>
                    </div>

                    {k.last_error && (
                      <p className="text-[11px] text-danger-400 bg-danger-500/10 p-2.5 rounded-xl border border-danger-500/20 mb-3 truncate" title={k.last_error}>
                        {k.last_error}
                      </p>
                    )}
                  </div>

                  {/* Actions Row */}
                  <div className="flex items-center justify-between pt-3 border-t border-ink-800/60 text-xs">
                    {(isRateLimited || isQuotaExceeded) ? (
                      <button 
                        onClick={() => handleResetCooldown(k.id)}
                        disabled={keyActionId === k.id}
                        className="text-amber-400 hover:text-amber-300 flex items-center gap-1.5 font-bold active:scale-95 transition-all"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${keyActionId === k.id ? 'animate-spin' : ''}`} />
                        <span>{t('sys.ai.clear_cooldown')}</span>
                      </button>
                    ) : (
                      <button 
                        onClick={() => handleToggleKeyStatus(k)}
                        disabled={keyActionId === k.id}
                        className={`flex items-center gap-1.5 font-bold active:scale-95 transition-all ${k.is_active ? 'text-ink-400 hover:text-amber-400' : 'text-success-400 hover:text-success-300'}`}
                      >
                        <Power className="w-3.5 h-3.5" />
                        <span>{k.is_active ? t('sys.ai.disable') : t('sys.ai.enable')}</span>
                      </button>
                    )}

                    <button 
                      onClick={() => handleDeleteKey(k.id)}
                      disabled={keyActionId === k.id}
                      className="text-ink-500 hover:text-danger-400 p-1.5 rounded-lg hover:bg-rose-500/10 transition active:scale-95"
                      title={t('sys.ai_delete_key')}
                      aria-label={t('sys.ai_delete_key')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="card p-6 rounded-2xl border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-ink-100">{t('sys.ai.cost_over_time')}</h3>
              <p className="text-xs text-ink-400">{t('sys.ai.last_30_days')}</p>
            </div>
            <TrendingUp className="w-4 h-4 text-ink-400" />
          </div>
          <LineChart data={summary.costOverTime.map(c => ({ date: c.date, value: c.cost }))} height={200} color={CHART_COLORS.warning} format={n => usd(n)} />
        </div>
        <div className="card p-6 rounded-2xl border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-ink-100">{t('sys.ai.top_errors_diagnostics')}</h3>
              <p className="text-xs text-ink-400">{t('sys.ai.detailed_log_with_timestamps_and_models')}</p>
            </div>
            <AlertCircle className="w-4 h-4 text-danger-400" />
          </div>

          <div className="space-y-3">
            {summary.topErrors.length === 0 ? (
              <p className="text-xs text-ink-400 py-6 text-center">{t('sys.ai.no_recorded_errors')}</p>
            ) : (
              summary.topErrors.map((e, i) => (
                <div 
                  key={i} 
                  onClick={() => setSelectedError(e)}
                  className="p-3.5 rounded-xl bg-ink-950/60 border border-ink-800/80 hover:border-ink-700/80 hover:bg-ink-900/60 transition-all duration-150 cursor-pointer flex flex-col gap-2.5 active:scale-[0.98]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-bold text-ink-400 w-5">#{i + 1}</span>
                      {e.category && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-danger-500/15 text-danger-300 border border-danger-500/30">
                          {e.category}
                        </span>
                      )}
                      {e.model && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-ink-800 text-ink-300">
                          {e.model}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-bold text-ink-100 tabular-nums">{num(e.count)} {t('sys.ai.times')}</span>
                    </div>
                  </div>

                  <p className="text-xs text-ink-200 line-clamp-2 font-mono leading-relaxed bg-ink-950/80 p-2.5 rounded-lg border border-ink-800/60" dir="ltr">
                    {e.error}
                  </p>

                  <div className="flex items-center justify-between text-[11px] text-ink-400 pt-1">
                    <div className="flex items-center gap-3">
                      {e.last_seen_at && (
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3 text-ink-500" />
                          <span>{t('sys.ai.last')} {timeAgo(e.last_seen_at, locale)}</span>
                        </span>
                      )}
                      {e.first_seen_at && (
                        <span className="flex items-center gap-1 text-ink-500 hidden sm:flex">
                          <Calendar className="w-3 h-3" />
                          <span>{t('sys.ai.first')} {dateTime(e.first_seen_at)}</span>
                        </span>
                      )}
                    </div>

                    <span className="text-brand-400 hover:text-brand-300 font-medium text-[11px] flex items-center gap-1">
                      <span>{t('sys.ai.details')}</span>
                      <ExternalLink className="w-3 h-3" />
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="card p-6 rounded-2xl mb-6 border border-ink-800/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
        <h3 className="text-sm font-bold text-ink-100 mb-4">{t('sys.ai.scans_by_restaurant')}</h3>
        <BarChart
          data={summary.byRestaurant.map((r, i) => ({ label: r.name.split(' ').slice(0, 2).join(' '), value: r.scans, color: i % 2 === 0 ? CHART_COLORS.brand : CHART_COLORS.accent }))}
          height={220}
          format={n => num(n)}
        />
      </div>

      <div className="mb-6">
        <FilterBar filters={filters} />
      </div>

      <DataTable
        columns={columns}
        rows={scans}
        loading={scansLoading}
        page={page}
        perPage={10}
        total={total}
        onPageChange={setPage}
        emptyTitle={t('sys.ai.no_ai_scans_found')}
      />

      {/* Add New Key Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={t('sys.ai.add_new_gemini_api_key')}
        description={t('sys.ai.add_an_api_key_from_another')}
        icon={<Key className="w-5 h-5 text-amber-400" />}
        size="md"
      >
        <form onSubmit={handleCreateKey} className="space-y-4 pt-2">
          <div>
            <label className="text-xs font-semibold text-ink-200 block mb-1">
              {t('sys.ai.account_label')}
            </label>
            <input 
              type="text" 
              required 
              placeholder={t('sys.ai.e_g_secondary_google_account')}
              value={newLabel}
              onChange={e => setNewLabel(e.target.value)}
              className="input-field w-full"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-ink-200 block mb-1">
              {t('sys.ai.gemini_api_key')}
            </label>
            <input 
              type="password" 
              required 
              placeholder="AIzaSy..."
              value={newKey}
              onChange={e => {
                setNewKey(e.target.value);
                setTestResult(null);
              }}
              className="input-field font-mono text-xs w-full"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-ink-200 block mb-1">
              {t('sys.ai.priority_order')}
            </label>
            <input 
              type="number" 
              min={1} 
              max={99}
              value={newPriority}
              onChange={e => setNewPriority(parseInt(e.target.value) || 1)}
              className="input-field w-28 text-center"
            />
            <p className="text-[11px] text-ink-400 mt-1">
              {t('sys.ai.1_is_highest_priority_2_is')}
            </p>
          </div>

          {testResult && (
            <div className={`p-3 rounded-xl text-xs flex items-start gap-2 ${
              testResult.success ? 'bg-success-500/15 border border-success-500/30 text-success-300' : 'bg-danger-500/15 border border-danger-500/30 text-danger-300'
            }`}>
              {testResult.success ? <CheckCircle2 className="w-4 h-4 shrink-0 text-success-400" /> : <AlertCircle className="w-4 h-4 shrink-0 text-danger-400" />}
              <span>{testResult.message}</span>
            </div>
          )}

          <div className="flex items-center justify-between pt-4 border-t border-ink-800">
            <button 
              type="button" 
              onClick={handleTestCandidateKey}
              disabled={testingKey || !newKey.trim()}
              className="btn-secondary text-xs flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${testingKey ? 'animate-spin' : ''}`} />
              <span>{t('sys.ai.test_key')}</span>
            </button>

            <div className="flex items-center gap-2">
              <button 
                type="button" 
                onClick={() => setModalOpen(false)}
                className="btn-ghost text-xs"
              >
                {t('sys.ai.cancel')}
              </button>
              <button 
                type="submit" 
                disabled={savingKey || !newKey.trim() || !newLabel.trim()}
                className="btn-primary text-xs"
              >
                {savingKey ? t('sys.ai.saving') : t('sys.ai.save_key')}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* ERROR DETAILS MODAL */}
      <Modal
        open={!!selectedError}
        onClose={() => setSelectedError(null)}
        title={t('sys.ai.error_details_diagnostics')}
        description={t('sys.ai.timestamps_affected_model_and_affected_restaurants')}
        icon={<AlertCircle className="w-5 h-5 text-danger-400" />}
        size="lg"
      >
        {selectedError && (
          <div className="space-y-4 pt-1">
            {/* Meta Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center p-3 rounded-xl bg-ink-900/60 border border-ink-800 text-xs">
              <div>
                <span className="text-ink-400 text-[10px] block">{t('sys.ai.total_count')}</span>
                <span className="font-bold text-danger-400 text-sm tabular-nums">{num(selectedError.count)}</span>
              </div>
              <div>
                <span className="text-ink-400 text-[10px] block">{t('sys.ai.model')}</span>
                <span className="font-mono text-ink-200 text-xs">{selectedError.model || 'gemini'}</span>
              </div>
              <div>
                <span className="text-ink-400 text-[10px] block">{t('sys.ai.first_seen')}</span>
                <span className="text-ink-200 text-xs">{selectedError.first_seen_at ? dateTime(selectedError.first_seen_at) : '—'}</span>
              </div>
              <div>
                <span className="text-ink-400 text-[10px] block">{t('sys.ai.last_seen')}</span>
                <span className="text-ink-200 text-xs font-semibold">{selectedError.last_seen_at ? dateTime(selectedError.last_seen_at) : '—'}</span>
              </div>
            </div>

            {/* Category & Diagnosis Advice */}
            <div className="p-3 rounded-xl bg-brand-500/10 border border-brand-500/20 text-xs">
              <div className="flex items-center gap-2 mb-1">
                <ShieldCheck className="w-4 h-4 text-brand-400" />
                <span className="font-bold text-brand-300">{selectedError.category || t('sys.ai.system_diagnosis')}</span>
              </div>
              <p className="text-ink-300 leading-relaxed">
                {selectedError.category?.includes('Rate Limit')
                  ? t('sys.ai.google_free_tier_rpm_limit_hit')
                  : selectedError.category?.includes('Model Deprecated')
                  ? t('sys.ai.legacy_model_was_retired_by_google')
                  : selectedError.category?.includes('Invalid')
                  ? t('sys.ai.api_key_is_invalid_or_not')
                  : t('sys.ai.network_or_upstream_provider_timeout_timeouts')}
              </p>
            </div>

            {/* Full Error Message Box with Copy */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-ink-300">{t('sys.ai.full_error_message')}</label>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(selectedError.raw_error || selectedError.error);
                    setCopiedError(true);
                    setTimeout(() => setCopiedError(false), 2000);
                  }}
                  aria-label={t('common.copy')}
                  className="btn-ghost text-xs py-1 px-2 flex items-center gap-1 text-ink-400 hover:text-ink-100"
                >
                  {copiedError ? <Check className="w-3.5 h-3.5 text-success-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedError ? t('sys.ai.copied') : t('sys.ai.copy')}</span>
                </button>
              </div>
              <pre className="p-3 bg-ink-950 rounded-xl border border-ink-800 text-xs font-mono text-danger-300 overflow-x-auto whitespace-pre-wrap max-h-48 leading-relaxed" dir="ltr">
                {selectedError.raw_error || selectedError.error}
              </pre>
            </div>

            {/* Recent Affected Scans */}
            {selectedError.recent_occurrences && selectedError.recent_occurrences.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-ink-300 mb-2">{t('sys.ai.recent_affected_scans_restaurants')}</h4>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {selectedError.recent_occurrences.map((occ, idx) => (
                    <div key={idx} className="flex items-center justify-between p-2 rounded-lg bg-ink-900/50 border border-ink-800 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-ink-200">{occ.restaurant_name}</span>
                        <span className="font-mono text-[10px] text-ink-500">{String(occ.scan_id ?? '').slice(0, 10)}...</span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-ink-400">
                        <span>{durationSec(occ.duration_ms)}</span>
                        <span>•</span>
                        <span>{occ.created_at ? dateTime(occ.created_at) : '—'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end pt-3 border-t border-ink-800">
              <button onClick={() => setSelectedError(null)} className="btn-secondary text-xs">
                {t('sys.ai.close')}
              </button>
            </div>
          </div>
        )}
      </Modal>
      {confirmDialog}
    </div>
  );
}
