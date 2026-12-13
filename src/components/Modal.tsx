import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useLocale } from '@/context/LocaleContext';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  icon?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
}

export function Modal({ open, onClose, title, description, children, footer, icon, size = 'md' }: Props) {
  const { t } = useLocale();
  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onEsc);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onEsc);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;
  const maxW = size === 'sm' ? 'max-w-sm' : size === 'lg' ? 'max-w-2xl' : 'max-w-md';

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-ink-970/80 backdrop-blur-sm animate-fade-in" onClick={onClose} />
      {/* UX-14: never taller than the viewport; header/footer stay visible and the body scrolls. */}
      <div className={`relative w-full ${maxW} max-h-[calc(100dvh-2rem)] flex flex-col card shadow-pop animate-scale-in`}>
        <div className="flex items-start justify-between p-5 pb-4 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            {icon && <div className="mt-0.5">{icon}</div>}
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-ink-100">{title}</h3>
              {description && <p className="text-sm text-ink-400 mt-0.5">{description}</p>}
            </div>
          </div>
          <button onClick={onClose} className="btn-ghost p-1.5 -mt-1 -me-1" aria-label={t('common.close')} title={t('common.close')}>
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-5 pb-5 overflow-y-auto min-h-0 flex-1">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-ink-800 bg-ink-900/50 rounded-b-xl2 shrink-0">{footer}</div>}
      </div>
    </div>
  );
}
