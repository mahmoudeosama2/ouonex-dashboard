import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, Loader2, Palette, Search } from 'lucide-react';
import { api, errorMessage, type DawatyTemplate } from '@/lib/api';
import { useLocale } from '@/context/LocaleContext';
import { useToast } from '@/context/ToastContext';
import { CardSkeleton } from '@/components/Skeleton';
import { ErrorState } from '@/components/EmptyState';

/** Live template preview on the public Dawaty site (same URL the app embeds). */
const PREVIEW_BASE = 'https://dawety.ouonex.com/?preview=true&hideHeader=true&t=';

/**
 * Per-template enable/disable. A disabled template disappears from the public
 * Dawaty website and the backend refuses new invitations on it; invitations
 * already using it keep working.
 */
export function DawatyTemplatesManager() {
  const { t, locale } = useLocale();
  const toast = useToast();
  const [items, setItems] = useState<DawatyTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'on' | 'off'>('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      setItems(await api.dawaty.templates());
    } catch (err) {
      setError(true);
      toast.error(t('daw.tpl_load_failed'), errorMessage(err, t('common.load_failed')));
    } finally {
      setLoading(false);
    }
  }, [t, toast]);

  useEffect(() => { load(); }, [load]);

  const toggle = async (tpl: DawatyTemplate) => {
    const next = !tpl.is_active;
    setBusy(tpl.template_id);
    setItems(list => list.map(x => (x.template_id === tpl.template_id ? { ...x, is_active: next } : x)));
    try {
      await api.dawaty.toggleTemplate(tpl.template_id, next);
      toast.success(next ? t('daw.tpl_enabled') : t('daw.tpl_disabled'));
    } catch (err) {
      setItems(list => list.map(x => (x.template_id === tpl.template_id ? { ...x, is_active: !next } : x)));
      toast.error(t('daw.tpl_toggle_failed'), errorMessage(err, t('common.load_failed')));
    } finally {
      setBusy(null);
    }
  };

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter(x => (filter === 'all' ? true : filter === 'on' ? x.is_active : !x.is_active))
      .filter(x => !q || [x.template_id, x.name_ar, x.name_en, x.web_param].some(v => (v || '').toLowerCase().includes(q)))
      .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
  }, [items, query, filter]);

  const activeCount = items.filter(x => x.is_active).length;

  if (loading) return <CardSkeleton />;
  if (error) return <ErrorState message={t('daw.tpl_load_failed')} onRetry={load} />;

  return (
    <div className="card p-6 rounded-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h3 className="text-sm font-bold text-ink-100 flex items-center gap-2">
            <Palette className="w-4 h-4 text-rose-400" />
            {t('daw.tpl_title')}
          </h3>
          <p className="text-xs text-ink-400 mt-1">{t('daw.tpl_hint')}</p>
        </div>
        <span className="text-xs font-mono px-3 py-1 rounded-full bg-ink-950/80 border border-ink-800 text-ink-200">
          {t('daw.tpl_count', { active: activeCount, total: items.length })}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <label className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 text-ink-500" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={t('daw.tpl_search')}
            className="input w-full ps-9"
          />
        </label>
        {(['all', 'on', 'off'] as const).map(f => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`text-xs px-3 py-1.5 rounded-full border transition ${filter === f ? 'bg-brand-500/20 border-brand-400 text-brand-200' : 'border-ink-800 text-ink-400 hover:text-ink-200'}`}
          >
            {t(`daw.tpl_filter_${f}`)}
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map(tpl => (
          <div
            key={tpl.template_id}
            className={`rounded-xl border p-4 transition ${tpl.is_active ? 'border-ink-800 bg-ink-900/60' : 'border-ink-800/60 bg-ink-950/60 opacity-60'}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-ink-100 truncate">
                  {locale === 'ar' ? tpl.name_ar || tpl.name_en : tpl.name_en || tpl.name_ar}
                </div>
                <div className="text-3xs font-mono text-ink-500 mt-0.5 truncate" dir="ltr">{tpl.template_id}</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={tpl.is_active}
                aria-label={t('daw.tpl_switch', { name: tpl.name_en || tpl.template_id })}
                disabled={busy === tpl.template_id}
                onClick={() => toggle(tpl)}
                className={`relative shrink-0 w-11 h-6 rounded-full transition-colors disabled:opacity-60 ${tpl.is_active ? 'bg-emerald-500' : 'bg-ink-700'}`}
              >
                <span
                  className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${tpl.is_active ? 'start-[1.375rem]' : 'start-0.5'}`}
                />
                {busy === tpl.template_id && <Loader2 className="w-3 h-3 animate-spin absolute inset-0 m-auto text-ink-900" />}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-3">
              {(tpl.occasions || []).map(o => (
                <span key={o} className="text-3xs px-2 py-0.5 rounded-full bg-ink-950/80 border border-ink-800 text-ink-300">
                  {t(`daw.occ_${o}`) === `daw.occ_${o}` ? o : t(`daw.occ_${o}`)}
                </span>
              ))}
              <a
                href={PREVIEW_BASE + encodeURIComponent(tpl.web_param || tpl.template_id)}
                target="_blank"
                rel="noreferrer"
                className="ms-auto text-3xs inline-flex items-center gap-1 text-brand-300 hover:text-brand-200"
              >
                {t('daw.tpl_preview')} <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        ))}
      </div>
      {shown.length === 0 && <p className="text-center text-xs text-ink-500 py-8">{t('daw.tpl_empty')}</p>}
    </div>
  );
}
