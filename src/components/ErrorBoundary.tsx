import { Component, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Home, ChevronDown, ChevronUp, ShieldCheck } from 'lucide-react';
import { useLocale } from '@/context/LocaleContext';

interface Props {
  children: ReactNode;
  moduleKey?: string;
  moduleName?: string;
  moduleNameAr?: string;
  onRetry?: () => void;
  onNavigateHome?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
  showDetails: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    error: null,
    showDetails: false,
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      error,
      showDetails: false,
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    if (import.meta.env.DEV) console.error(`[Ouonex Fault Isolation] Module "${this.props.moduleKey || 'unknown'}" encountered a runtime exception:`, error, errorInfo);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null, showDetails: false });
    this.props.onRetry?.();
  };

  toggleDetails = () => {
    this.setState(prev => ({ showDetails: !prev.showDetails }));
  };

  render() {
    if (this.state.hasError) {
      return (
        <ErrorFallback
          error={this.state.error}
          showDetails={this.state.showDetails}
          moduleName={this.props.moduleName || this.props.moduleKey}
          moduleNameAr={this.props.moduleNameAr}
          onRetry={this.handleRetry}
          onToggleDetails={this.toggleDetails}
          onNavigateHome={this.props.onNavigateHome}
        />
      );
    }
    return this.props.children;
  }
}

interface FallbackProps {
  error: Error | null;
  showDetails: boolean;
  moduleName?: string;
  moduleNameAr?: string;
  onRetry: () => void;
  onToggleDetails: () => void;
  onNavigateHome?: () => void;
}

/** Locale-aware fallback UI (a function component so it can read the active language). */
function ErrorFallback({ error, showDetails, moduleName, moduleNameAr, onRetry, onToggleDetails, onNavigateHome }: FallbackProps) {
  const { t, locale } = useLocale();
  const name = locale === 'ar'
    ? (moduleNameAr || moduleName || t('sys.eb_this_module'))
    : (moduleName || t('sys.eb_this_module'));

  return (
    <div role="alert" className="w-full min-h-[420px] flex flex-col items-center justify-center py-16 px-6 text-center animate-fade-in">
      <div className="relative mb-5">
        <div className="w-16 h-16 rounded-2xl bg-danger-500/15 border border-danger-500/30 flex items-center justify-center text-danger-400 shadow-lg shadow-danger-500/10">
          <AlertTriangle className="w-8 h-8" aria-hidden="true" />
        </div>
        <div className="absolute -bottom-1 -start-1 w-6 h-6 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400" title={t('sys.eb_isolation_title')}>
          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
        </div>
      </div>

      <h3 className="text-lg font-bold text-ink-100">
        {t('sys.eb_title', { name })}
      </h3>

      <div className="mt-4 max-w-md p-3.5 rounded-xl bg-ink-900/80 border border-brand-500/30 text-xs text-ink-300 flex items-start gap-2.5 text-start shadow-sm">
        <ShieldCheck className="w-4 h-4 text-brand-400 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <p className="font-semibold text-brand-300 mb-0.5">{t('sys.eb_isolation_title')}</p>
          <p className="text-ink-400 leading-relaxed text-[11px]">{t('sys.eb_isolation_body')}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
        <button
          onClick={onRetry}
          className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand-500 hover:bg-brand-600 text-white flex items-center gap-2 shadow-md hover:scale-[1.02] active:scale-[0.98] transition-all"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t('sys.eb_retry')}</span>
        </button>

        {onNavigateHome && (
          <button
            onClick={onNavigateHome}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-ink-800 hover:bg-ink-700 text-ink-200 border border-ink-700 flex items-center gap-2 transition-all"
          >
            <Home className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('sys.eb_home')}</span>
          </button>
        )}
      </div>

      {error && (
        <div className="mt-6 max-w-lg w-full text-start">
          <button
            onClick={onToggleDetails}
            aria-expanded={showDetails}
            className="text-[11px] text-ink-500 hover:text-ink-300 flex items-center gap-1 mx-auto transition-colors"
          >
            <span>{showDetails ? t('sys.eb_hide_details') : t('sys.eb_show_details')}</span>
            {showDetails ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>

          {showDetails && (
            <div className="mt-2 p-3 rounded-lg bg-black/40 border border-ink-800 text-[10px] text-danger-300 font-mono text-left overflow-x-auto" dir="ltr">
              <p className="font-bold text-danger-400">{error.name}: {error.message}</p>
              {error.stack && (
                <pre className="mt-1 text-ink-500 text-[9px] whitespace-pre-wrap max-h-32 overflow-y-auto">
                  {error.stack.split('\n').slice(0, 5).join('\n')}
                </pre>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
