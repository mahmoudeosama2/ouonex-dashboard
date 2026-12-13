import { useState, type FormEvent } from 'react';
import { Activity, Mail, Lock, Eye, EyeOff, Loader2, AlertTriangle, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useLocale } from '@/context/LocaleContext';
import { api, ApiError } from '@/lib/api';
import { ROLES } from '@/lib/rbac';
import type { Role } from '@/lib/types';

const KNOWN_ROLES = new Set<string>(ROLES.map(r => r.id));

/**
 * SEC-09: never default to a privileged role. Unknown/missing roles map to the
 * least-privileged role ("viewer"); the server still enforces real permissions.
 */
function resolveRole(raw: unknown): Role {
  return typeof raw === 'string' && KNOWN_ROLES.has(raw) ? (raw as Role) : 'viewer';
}

export function Login() {
  const auth = useAuth();
  const toast = useToast();
  const { t } = useLocale();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // INT-15: second step when the backend answers 403 TWO_FACTOR_REQUIRED.
  const [needs2fa, setNeeds2fa] = useState(false);
  const [code, setCode] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email || !password) { setError(t('login.missing_fields')); return; }
    if (needs2fa && code.trim().length < 6) { setError(t('login.2fa_hint')); return; }
    setLoading(true);
    setError('');
    try {
      const body = await api.auth.login(email, password, needs2fa ? code.trim() : undefined);
      const token = body?.data?.token ?? body?.token ?? body?.access_token;
      if (!token) throw new Error(t('login.failed'));
      const adminData = body?.data?.admin;
      const role = resolveRole(adminData?.role ?? body?.role);
      auth.login(token, role, adminData);
      toast.success(t('login.welcome'), t('login.welcome_msg'));
    } catch (err) {
      if (err instanceof ApiError && err.code === 'TWO_FACTOR_REQUIRED') {
        setNeeds2fa(true);
        setError('');
      } else if (err instanceof ApiError && err.code === 'INVALID_TWO_FACTOR_CODE') {
        setNeeds2fa(true);
        setCode('');
        setError(t('login.2fa_invalid'));
      } else if (err instanceof ApiError) {
        setError(err.status === 401 || err.status === 422 ? (err.message || t('login.invalid')) : (err.message || t('login.failed')));
      } else {
        setError(err instanceof Error && err.message ? err.message : t('login.failed'));
      }
    } finally {
      setLoading(false);
    }
  };

  const resetTo1stStep = () => {
    setNeeds2fa(false);
    setCode('');
    setError('');
  };

  return (
    <div className="min-h-screen bg-ink-970 flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background accent */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -start-40 w-96 h-96 rounded-full bg-brand-600/10 blur-3xl" />
        <div className="absolute -bottom-40 -end-40 w-96 h-96 rounded-full bg-accent-600/10 blur-3xl" />
      </div>

      <div className="relative w-full max-w-sm">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center shadow-soft mb-3">
            <Activity className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-lg font-bold text-ink-50">Ouonex Dashboard</h1>
          <p className="text-xs text-ink-400 mt-0.5">{t('login.subtitle')}</p>
        </div>

        <form onSubmit={handleSubmit} className="card p-6 space-y-4" noValidate>
          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-lg bg-danger-500/10 border border-danger-500/30 p-3 animate-fade-in">
              <AlertTriangle className="w-4 h-4 text-danger-400 mt-0.5 shrink-0" />
              <p className="text-sm text-danger-300">{error}</p>
            </div>
          )}

          {!needs2fa ? (
            <>
              <div>
                <label htmlFor="login-email" className="block text-xs font-medium text-ink-300 mb-1.5">{t('login.email')}</label>
                <div className="relative">
                  <Mail className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-500" aria-hidden="true" />
                  <input
                    id="login-email"
                    type="text"
                    dir="ltr"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="admin@ouonex.com"
                    className="input w-full ps-9 text-start"
                    autoComplete="username email"
                    autoFocus
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-medium text-ink-300 mb-1.5">{t('login.password')}</label>
                <div className="relative">
                  <Lock className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-500" aria-hidden="true" />
                  <input
                    id="login-password"
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="input w-full ps-9 pe-9"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw(v => !v)}
                    aria-label={showPw ? t('login.hide_password') : t('login.show_password')}
                    title={showPw ? t('login.hide_password') : t('login.show_password')}
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-ink-500 hover:text-ink-300 transition-colors"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-2">
              <div className="flex items-start gap-2 rounded-lg bg-brand-500/10 border border-brand-500/30 p-3">
                <ShieldCheck className="w-4 h-4 text-brand-400 mt-0.5 shrink-0" />
                <p className="text-xs text-ink-200">{t('login.2fa_required')}</p>
              </div>
              <label htmlFor="login-2fa" className="block text-xs font-medium text-ink-300">{t('login.2fa_label')}</label>
              <input
                id="login-2fa"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={8}
                dir="ltr"
                value={code}
                onChange={e => setCode(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="123456"
                className="input w-full text-center tracking-[0.4em] font-mono"
                autoComplete="one-time-code"
                autoFocus
              />
              <p className="text-2xs text-ink-500">{t('login.2fa_hint')}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full py-2.5"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : (needs2fa ? t('login.verify') : t('login.sign_in'))}
          </button>

          {needs2fa && (
            <button type="button" onClick={resetTo1stStep} className="btn-ghost w-full text-xs">
              {t('login.back')}
            </button>
          )}
        </form>

        <p className="text-2xs text-ink-500 text-center mt-4">
          {t('login.footer')}
        </p>
      </div>
    </div>
  );
}
