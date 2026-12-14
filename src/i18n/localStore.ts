import type { Dict } from './index';

// Local Brand Store page (src/pages/LocalStore.tsx)
export const localStore: Dict = {
  'nav.local_store': { en: 'Local Store', ar: 'متجر البراندات' },

  'lstore.title': { en: 'Local Brand Store', ar: 'متجر البراندات' },
  'lstore.description': { en: 'Brand storefronts, subscriptions and subscription payments (shop.ouonex.com).', ar: 'متاجر البراندات واشتراكاتها ومدفوعات الاشتراك (shop.ouonex.com).' },
  'lstore.service_unavailable': { en: 'The Local Store service is unreachable right now. Other pages are not affected.', ar: 'خدمة متجر البراندات غير متاحة حالياً. باقي الصفحات لا تتأثر.' },
  'lstore.stats_failed': { en: 'Could not load store stats', ar: 'تعذّر تحميل إحصائيات المتاجر' },
  'lstore.stores_failed': { en: 'Failed to load stores.', ar: 'فشل تحميل المتاجر.' },
  'lstore.payments_failed': { en: 'Failed to load payments.', ar: 'فشل تحميل المدفوعات.' },
  'lstore.detail_failed': { en: 'Could not load store details', ar: 'تعذّر تحميل تفاصيل المتجر' },

  // KPIs
  'lstore.kpi_stores': { en: 'Total Stores', ar: 'إجمالي المتاجر' },
  'lstore.kpi_active': { en: 'Active Stores', ar: 'المتاجر النشطة' },
  'lstore.kpi_new_month': { en: 'New This Month', ar: 'جديدة هذا الشهر' },
  'lstore.kpi_pending': { en: 'Pending Payments', ar: 'مدفوعات بانتظار المراجعة' },
  'lstore.kpi_revenue_month': { en: 'Subscription Revenue (Month)', ar: 'إيراد الاشتراكات (الشهر)' },
  'lstore.kpi_revenue_total': { en: 'Subscription Revenue (Total)', ar: 'إيراد الاشتراكات (الإجمالي)' },
  'lstore.kpi_orders': { en: 'Merchant Orders', ar: 'طلبات المتاجر' },
  'lstore.kpi_gmv': { en: 'Merchant GMV', ar: 'إجمالي مبيعات المتاجر' },

  // Tabs
  'lstore.tab_stores': { en: 'Stores', ar: 'المتاجر' },
  'lstore.tab_payments': { en: 'Payments', ar: 'المدفوعات' },

  // Filters
  'lstore.search': { en: 'Search by store, slug or owner…', ar: 'ابحث باسم المتجر أو الرابط أو المالك…' },
  'lstore.f_status': { en: 'Store status', ar: 'حالة المتجر' },
  'lstore.f_subscription': { en: 'Subscription', ar: 'الاشتراك' },
  'lstore.f_payment_status': { en: 'Payment status', ar: 'حالة الدفع' },

  // Store statuses
  'lstore.st_trial_pending': { en: 'Trial pending', ar: 'بانتظار بدء التجربة' },
  'lstore.st_active': { en: 'Active', ar: 'نشط' },
  'lstore.st_suspended': { en: 'Suspended', ar: 'موقوف' },
  'lstore.st_expired': { en: 'Expired', ar: 'منتهي' },

  // Subscription statuses
  'lstore.sub_trialing': { en: 'Trial', ar: 'فترة تجريبية' },
  'lstore.sub_active': { en: 'Active', ar: 'نشط' },
  'lstore.sub_grace_period': { en: 'Grace period', ar: 'فترة سماح' },
  'lstore.sub_expired': { en: 'Expired', ar: 'منتهي' },
  'lstore.sub_none': { en: 'No subscription', ar: 'بدون اشتراك' },
  'lstore.days_left': { en: '{days}d left', ar: 'متبقي {days} يوم' },

  // Payment statuses
  'lstore.pay_pending': { en: 'Pending', ar: 'قيد الانتظار' },
  'lstore.pay_pending_review': { en: 'Pending review', ar: 'بانتظار المراجعة' },
  'lstore.pay_approved': { en: 'Approved', ar: 'مقبول' },
  'lstore.pay_rejected': { en: 'Rejected', ar: 'مرفوض' },

  // Table headers
  'lstore.th_store': { en: 'Store', ar: 'المتجر' },
  'lstore.th_owner': { en: 'Owner', ar: 'المالك' },
  'lstore.th_status': { en: 'Status', ar: 'الحالة' },
  'lstore.th_subscription': { en: 'Subscription', ar: 'الاشتراك' },
  'lstore.th_products': { en: 'Products', ar: 'المنتجات' },
  'lstore.th_orders': { en: 'Orders', ar: 'الطلبات' },
  'lstore.th_images': { en: 'Images', ar: 'الصور' },
  'lstore.th_created': { en: 'Created', ar: 'تاريخ الإنشاء' },
  'lstore.th_actions': { en: 'Actions', ar: 'إجراءات' },
  'lstore.th_plan': { en: 'Plan', ar: 'الباقة' },
  'lstore.th_provider': { en: 'Provider', ar: 'وسيلة الدفع' },
  'lstore.th_reference': { en: 'Reference', ar: 'المرجع' },
  'lstore.th_amount': { en: 'Amount', ar: 'المبلغ' },
  'lstore.th_expected': { en: 'Expected', ar: 'المتوقع' },
  'lstore.th_date': { en: 'Date', ar: 'التاريخ' },

  // Actions
  'lstore.open_storefront': { en: 'Open storefront', ar: 'فتح المتجر' },
  'lstore.suspend': { en: 'Suspend', ar: 'إيقاف' },
  'lstore.unsuspend': { en: 'Unsuspend', ar: 'إلغاء الإيقاف' },
  'lstore.renew': { en: 'Renew', ar: 'تجديد' },
  'lstore.review_in_finance': { en: 'Reviewed in Finance', ar: 'تُراجع من صفحة المالية' },
  'lstore.approve': { en: 'Approve', ar: 'قبول' },
  'lstore.reject': { en: 'Reject', ar: 'رفض' },

  // Suspend
  'lstore.suspend_title': { en: 'Suspend store', ar: 'إيقاف المتجر' },
  'lstore.suspend_desc': { en: 'The storefront "{name}" will be hidden until it is unsuspended.', ar: 'سيتم إخفاء المتجر "{name}" حتى يتم إلغاء الإيقاف.' },
  'lstore.reason': { en: 'Reason', ar: 'السبب' },
  'lstore.reason_required': { en: 'A reason is required.', ar: 'يجب كتابة السبب.' },
  'lstore.suspended_ok': { en: 'Store suspended', ar: 'تم إيقاف المتجر' },
  'lstore.suspend_failed': { en: 'Failed to suspend store', ar: 'فشل إيقاف المتجر' },
  'lstore.unsuspend_title': { en: 'Unsuspend store', ar: 'إلغاء إيقاف المتجر' },
  'lstore.unsuspend_confirm': { en: 'Restore the storefront "{name}"?', ar: 'هل تريد إعادة تفعيل المتجر "{name}"؟' },
  'lstore.unsuspended_ok': { en: 'Store unsuspended', ar: 'تم إلغاء إيقاف المتجر' },
  'lstore.unsuspend_failed': { en: 'Failed to unsuspend store', ar: 'فشل إلغاء إيقاف المتجر' },
  'lstore.suspension_reason': { en: 'Suspension reason', ar: 'سبب الإيقاف' },

  // Renew
  'lstore.renew_title': { en: 'Renew subscription', ar: 'تجديد الاشتراك' },
  'lstore.renew_monthly': { en: 'Monthly (30d)', ar: 'شهري (30 يوم)' },
  'lstore.renew_yearly': { en: 'Yearly (365d)', ar: 'سنوي (365 يوم)' },
  'lstore.renew_custom': { en: 'Custom days', ar: 'أيام مخصصة' },
  'lstore.renew_until': { en: 'Until date', ar: 'حتى تاريخ' },
  'lstore.renew_days': { en: 'Subscription days', ar: 'عدد أيام الاشتراك' },
  'lstore.renew_until_date': { en: 'Activate until', ar: 'تفعيل حتى' },
  'lstore.renew_mode': { en: 'Calculation mode', ar: 'طريقة الحساب' },
  'lstore.renew_extend': { en: 'Extend remaining time', ar: 'إضافة على المدة المتبقية' },
  'lstore.renew_reset': { en: 'Reset from today', ar: 'البدء من اليوم' },
  'lstore.renew_date_invalid': { en: 'Pick a date today or later.', ar: 'اختر تاريخاً من اليوم أو بعده.' },
  'lstore.renew_submit': { en: 'Activate subscription', ar: 'تفعيل الاشتراك' },
  'lstore.renewed_ok': { en: 'Subscription renewed', ar: 'تم تجديد الاشتراك' },
  'lstore.renew_failed': { en: 'Failed to renew subscription', ar: 'فشل تجديد الاشتراك' },
  'lstore.current_expiry': { en: 'Current expiry', ar: 'تاريخ الانتهاء الحالي' },

  // Payments
  'lstore.approve_title': { en: 'Approve payment', ar: 'قبول الدفعة' },
  'lstore.approve_desc': { en: 'Approve {amount} from "{name}" (ref {ref})? This activates the store subscription.', ar: 'قبول مبلغ {amount} من "{name}" (مرجع {ref})؟ سيتم تفعيل اشتراك المتجر.' },
  'lstore.note_optional': { en: 'Admin note (optional)', ar: 'ملاحظة الإدارة (اختياري)' },
  'lstore.approved_ok': { en: 'Payment approved', ar: 'تم قبول الدفعة' },
  'lstore.approve_failed': { en: 'Failed to approve payment', ar: 'فشل قبول الدفعة' },
  'lstore.reject_title': { en: 'Reject payment', ar: 'رفض الدفعة' },
  'lstore.reject_desc': { en: 'Reject {amount} from "{name}" (ref {ref}).', ar: 'رفض مبلغ {amount} من "{name}" (مرجع {ref}).' },
  'lstore.rejected_ok': { en: 'Payment rejected', ar: 'تم رفض الدفعة' },
  'lstore.reject_failed': { en: 'Failed to reject payment', ar: 'فشل رفض الدفعة' },
  'lstore.rejection_reason': { en: 'Rejection reason', ar: 'سبب الرفض' },

  // Detail drawer
  'lstore.detail_owner': { en: 'Owner', ar: 'المالك' },
  'lstore.detail_partner': { en: 'Partner referral', ar: 'كود الشريك' },
  'lstore.detail_source': { en: 'Acquisition source', ar: 'مصدر الاكتساب' },
  'lstore.detail_payments': { en: 'Payments', ar: 'المدفوعات' },
  'lstore.detail_orders': { en: 'Recent orders', ar: 'أحدث الطلبات' },
  'lstore.detail_none': { en: 'Nothing yet', ar: 'لا يوجد بعد' },
  'lstore.published': { en: 'Published', ar: 'منشور' },
  'lstore.unpublished': { en: 'Not published', ar: 'غير منشور' },
  'lstore.empty_stores': { en: 'No stores found', ar: 'لا توجد متاجر' },
  'lstore.empty_payments': { en: 'No payments found', ar: 'لا توجد مدفوعات' },
};
