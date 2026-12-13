import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Check, X, AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';
import { StatusBadge } from './Badge';
import { money } from '@/lib/format';
import type { Payment } from '@/lib/types';
import { useLocale } from '@/context/LocaleContext';

interface Props {
  open: boolean;
  payment: Payment | null;
  action: 'approve' | 'reject';
  onConfirm: (reason?: string) => void;
  onClose: () => void;
}

export function ConfirmActionModal({ open, payment, action, onConfirm, onClose }: Props) {
  const { t } = useLocale();
  const [reason, setReason] = useState('');
  const isReject = action === 'reject';
  const valid = !isReject || reason.trim().length >= 3;

  if (!payment) return null;
  const cur = payment.currency;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isReject ? t('pay.reject_title') : t('pay.approve_title')}
      description={isReject ? t('pay.reject_desc') : t('pay.approve_desc')}
      icon={
        isReject ? (
          <div className="w-9 h-9 rounded-full bg-danger-500/10 flex items-center justify-center"><X className="w-4.5 h-4.5 text-danger-400" /></div>
        ) : (
          <div className="w-9 h-9 rounded-full bg-success-500/10 flex items-center justify-center"><Check className="w-4.5 h-4.5 text-success-400" /></div>
        )
      }
      footer={
        <>
          <button onClick={onClose} className="btn-secondary">{t('common.cancel')}</button>
          <button
            onClick={() => onConfirm(isReject ? reason.trim() : undefined)}
            disabled={!valid}
            className={isReject ? 'btn-danger' : 'btn-success'}
          >
            {isReject ? t('pay.reject_title') : t('pay.approve_title')}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="rounded-lg bg-ink-950 border border-ink-800 p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-ink-400">{t('pay.reference')}</span>
            <span className="text-sm font-mono text-ink-100" dir="ltr">{payment.reference_id}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-ink-400">{t('pay.from')}</span>
            <span className="text-sm text-ink-100">{payment.user_name}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-ink-400">{t('pay.amount')}</span>
            <span className="text-sm font-semibold text-ink-100">{money(payment.submitted_amount, cur)}</span>
          </div>
          {payment.expected_amount !== payment.submitted_amount && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-ink-400">{t('pay.expected')}</span>
              <span className="text-sm text-warning-400 font-medium">{money(payment.expected_amount, cur)}</span>
            </div>
          )}
          <div className="flex items-center justify-between">
            <span className="text-xs text-ink-400">{t('pay.method')}</span>
            <span className="text-sm text-ink-100">{payment.method}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-ink-400">{t('pay.current_status')}</span>
            <StatusBadge status={payment.status} />
          </div>
        </div>
        {isReject && (
          <div>
            <label className="block text-xs font-medium text-ink-300 mb-1.5">{t('pay.reject_reason')}</label>
            <textarea
              value={reason}
              onChange={e => setReason(e.target.value)}
              placeholder={t('pay.reject_placeholder')}
              rows={3}
              className="input w-full resize-none"
            />
            {reason.length > 0 && reason.length < 3 && (
              <p className="text-xs text-danger-400 mt-1 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" /> {t('pay.reject_min')}
              </p>
            )}
          </div>
        )}
        {isReject && (
          <div className="flex items-start gap-2 rounded-lg bg-danger-500/5 border border-danger-500/20 p-3">
            <AlertTriangle className="w-4 h-4 text-danger-400 mt-0.5 shrink-0" />
            <p className="text-xs text-ink-300">{t('pay.reject_notice')}</p>
          </div>
        )}
      </div>
    </Modal>
  );
}

// ── Generic confirmation dialog (UX-15: replaces window.confirm) ─────────────

export interface ConfirmOptions {
  title?: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary' | 'warning';
}

export function ConfirmDialog({
  open, options, onResolve,
}: { open: boolean; options: ConfirmOptions | null; onResolve: (ok: boolean) => void }) {
  const { t } = useLocale();
  if (!options) return null;
  const tone = options.tone ?? 'danger';
  const btn = tone === 'danger' ? 'btn-danger' : tone === 'warning' ? 'btn-primary' : 'btn-primary';
  return (
    <Modal
      open={open}
      onClose={() => onResolve(false)}
      title={options.title ?? t('confirm.title')}
      size="sm"
      icon={
        <div className={`w-9 h-9 rounded-full flex items-center justify-center ${tone === 'danger' ? 'bg-danger-500/10' : 'bg-warning-500/10'}`}>
          <AlertTriangle className={`w-4.5 h-4.5 ${tone === 'danger' ? 'text-danger-400' : 'text-warning-400'}`} />
        </div>
      }
      footer={
        <>
          <button onClick={() => onResolve(false)} className="btn-secondary">{options.cancelLabel ?? t('common.cancel')}</button>
          <button onClick={() => onResolve(true)} className={btn} autoFocus>{options.confirmLabel ?? t('common.confirm')}</button>
        </>
      }
    >
      <div className="text-sm text-ink-300 whitespace-pre-line">{options.message}</div>
    </Modal>
  );
}

/**
 * Promise-based confirm: `const { confirm, confirmDialog } = useConfirm();`
 * then `if (!(await confirm({ message }))) return;` and render `{confirmDialog}` once.
 */
export function useConfirm() {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  const confirm = useCallback((opts: ConfirmOptions) => {
    setOptions(opts);
    return new Promise<boolean>(resolve => {
      resolver.current = resolve;
    });
  }, []);

  const onResolve = useCallback((ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setOptions(null);
  }, []);

  const confirmDialog = <ConfirmDialog open={!!options} options={options} onResolve={onResolve} />;
  return { confirm, confirmDialog };
}
