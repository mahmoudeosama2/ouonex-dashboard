import type { Dict } from './index';

// Finance page (src/pages/Finance.tsx). Base `finance.*` keys live in LocaleContext.
export const finance: Dict = {
  'fin.load_failed': { en: 'Failed to load payments.', ar: 'فشل تحميل المدفوعات.' },
  'fin.stats_failed': { en: 'Could not load finance totals', ar: 'تعذّر تحميل إجماليات المالية' },
  'fin.approved_toast': { en: 'Payment approved', ar: 'تم اعتماد الدفعة' },
  'fin.rejected_toast': { en: 'Payment rejected', ar: 'تم رفض الدفعة' },
  'fin.action_failed': { en: 'Action failed', ar: 'فشل تنفيذ الإجراء' },
  'fin.search_placeholder': { en: 'Search by reference ID, customer name, email, or method...', ar: 'بحث بالرقم المرجعي، اسم العميل، الإيميل، أو الوسيلة...' },
  'fin.monthly_subscriber': { en: 'Monthly Subscriber', ar: 'مشترك (اشتراك شهري)' },
  'fin.monthly_subscription': { en: 'Monthly Subscription', ar: 'اشتراك شهري' },
  'fin.expected_amount': { en: 'expected {amount}', ar: 'المتوقع {amount}' },
  'fin.partial_note': { en: 'Amounts are calculated from the latest {n} records per status; counts are exact.', ar: 'المبالغ محسوبة من آخر {n} سجل لكل حالة؛ الأعداد دقيقة.' },
  'fin.no_matching_pending': { en: 'No matching pending payments', ar: 'لم يتم العثور على دفعات معلقة' },
  'fin.no_matching_pending_for': { en: 'No pending payments match "{q}"', ar: 'لا توجد دفعات بانتظار المراجعة تطابق: "{q}"' },
  'fin.no_rejected': { en: 'No rejected payments', ar: 'لا توجد دفعات مرفوضة' },
  'fin.no_transactions': { en: 'No transactions found', ar: 'لم يتم العثور على معاملات' },
  'fin.proceed_approve': { en: 'Proceed to approve', ar: 'متابعة للاعتماد' },
  'fin.requires_finance_role': { en: 'Requires Finance role', ar: 'الاعتماد يتطلب صلاحية المالية' },
  'fin.requires_finance_role_long': { en: 'Requires Owner, Admin, or Finance role', ar: 'يتطلب صلاحية المالك أو المدير أو المالية' },
  'fin.submitted_ago': { en: 'Submitted {ago}', ar: 'أُرسلت {ago}' },
};
