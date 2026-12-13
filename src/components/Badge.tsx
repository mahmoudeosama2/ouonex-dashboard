import type { PaymentStatus, InvitationStatus, RestaurantStatus, Order } from '@/lib/types';
import { useLocale } from '@/context/LocaleContext';

const MAP: Record<string, { label: string; cls: string; dot: string }> = {
  pending_review: { label: 'Pending Review', cls: 'bg-warning-500/15 text-warning-400 border border-warning-500/30', dot: 'bg-warning-400' },
  paid: { label: 'Paid', cls: 'bg-success-500/15 text-success-400 border border-success-500/30', dot: 'bg-success-400' },
  rejected: { label: 'Rejected', cls: 'bg-danger-500/15 text-danger-400 border border-danger-500/30', dot: 'bg-danger-400' },
  draft: { label: 'Draft', cls: 'bg-ink-500/15 text-ink-300 border border-ink-600/40', dot: 'bg-ink-400' },
  published: { label: 'Published', cls: 'bg-accent-500/15 text-accent-400 border border-accent-500/30', dot: 'bg-accent-400' },
  expired: { label: 'Expired', cls: 'bg-ink-500/10 text-ink-400 border border-ink-700/40 line-through', dot: 'bg-ink-500' },
  active: { label: 'Active', cls: 'bg-success-500/15 text-success-400 border border-success-500/30', dot: 'bg-success-400' },
  suspended: { label: 'Suspended', cls: 'bg-danger-500/15 text-danger-400 border border-danger-500/30', dot: 'bg-danger-400' },
  trial: { label: 'Trial', cls: 'bg-warning-500/15 text-warning-400 border border-warning-500/30', dot: 'bg-warning-400' },
  pending: { label: 'Pending', cls: 'bg-warning-500/15 text-warning-400 border border-warning-500/30', dot: 'bg-warning-400' },
  preparing: { label: 'Preparing', cls: 'bg-accent-500/15 text-accent-400 border border-accent-500/30', dot: 'bg-accent-400' },
  ready: { label: 'Ready', cls: 'bg-brand-500/15 text-brand-400 border border-brand-500/30', dot: 'bg-brand-400' },
  completed: { label: 'Completed', cls: 'bg-success-500/15 text-success-400 border border-success-500/30', dot: 'bg-success-400' },
  inactive: { label: 'Inactive', cls: 'bg-ink-500/15 text-ink-300 border border-ink-600/40', dot: 'bg-ink-400' },
  pending_payment: { label: 'Pending Payment', cls: 'bg-warning-500/15 text-warning-400 border border-warning-500/30', dot: 'bg-warning-400' },
  pending_approval: { label: 'Pending Approval', cls: 'bg-amber-500/15 text-amber-400 border border-amber-500/30', dot: 'bg-amber-400' },
  success: { label: 'Success', cls: 'bg-success-500/15 text-success-400 border border-success-500/30', dot: 'bg-success-400' },
  approved: { label: 'Approved', cls: 'bg-success-500/15 text-success-400 border border-success-500/30', dot: 'bg-success-400' },
  archived: { label: 'Archived', cls: 'bg-ink-500/10 text-ink-400 border border-ink-700/40', dot: 'bg-ink-500' },
  trial_pending: { label: 'Trial Pending', cls: 'bg-amber-500/15 text-amber-400 border border-amber-500/30', dot: 'bg-amber-400' },
  banned: { label: 'Banned', cls: 'bg-danger-500/15 text-danger-400 border border-danger-500/30', dot: 'bg-danger-400' },
  cancelled: { label: 'Cancelled', cls: 'bg-ink-500/15 text-ink-300 border border-ink-600/40', dot: 'bg-ink-400' },
  failed: { label: 'Failed', cls: 'bg-danger-500/15 text-danger-400 border border-danger-500/30', dot: 'bg-danger-400' },
};

type Status = PaymentStatus | InvitationStatus | RestaurantStatus | Order['status'] | 'success' | 'failed';

export function StatusBadge({ status }: { status: Status | string }) {
  const { t } = useLocale();
  const s = MAP[status] ?? MAP.draft;
  const key = `status.${MAP[status] ? status : 'draft'}`;
  const label = t(key);
  return (
    <span className={`badge ${s.cls}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
      {label === key ? s.label : label}
    </span>
  );
}

import type { Product, Plan } from '@/lib/types';

export function PlanBadge({ plan }: { plan: Plan }) {
  const cls = plan === 'enterprise' || plan === 'yearly' ? 'bg-brand-500/15 text-brand-400 border border-brand-500/30'
    : plan === 'pro' || plan === 'monthly' ? 'bg-accent-500/15 text-accent-400 border border-accent-500/30'
    : 'bg-ink-500/15 text-ink-300 border border-ink-600/40';
  return <span className={`badge ${cls}`}>{plan}</span>;
}

export function ProductBadge({ product }: { product: Product }) {
  if (product === 'dawaty') {
    return <span className="badge bg-pink-500/10 text-pink-300 border border-pink-500/30">Dawaty</span>;
  }
  if (product === 'cv_maker') {
    return <span className="badge bg-purple-500/10 text-purple-300 border border-purple-500/30">CV Maker</span>;
  }
  if (product === 'qr_me') {
    return <span className="badge bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">QR Me</span>;
  }
  if (product === 'local_store') {
    return <span className="badge bg-sky-500/10 text-sky-300 border border-sky-500/30">Local Store</span>;
  }
  return <span className="badge bg-brand-500/10 text-brand-300 border border-brand-500/30">Digital Menu</span>;
}
