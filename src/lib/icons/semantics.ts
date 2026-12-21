/**
 * ICON_SEMANTICS — مرجع واحد معنایی آیکن‌های آراسند (Batch 8 / زیرفاز ۲۱).
 *
 * ⚠️ قواعد:
 *   - کلید هر مفهوم «<حوزه>.<مفهوم>» با حروف کوچک و camelCase است.
 *   - هر مفهوم فقط یک آیکن اصلی دارد؛ نسخهٔ فعال (`activeIcon`) فقط برای
 *     حالت انتخاب‌شده/تأکید و در صورت وجود نسخهٔ filled همان خانواده است.
 *   - نام فایل یا نام کتابخانه هرگز مستقیم در کامپوننت‌های دامنه‌ای استفاده
 *     نمی‌شود؛ مصرف‌کننده‌ها این کلید معنایی را به <Icon semantic="..." /> می‌دهند.
 *   - آیکن‌های جهت‌دار (`directional`) فقط در حالت semantic در RTL آینه می‌شوند.
 *   - رنگ از توکن‌های وضعیت/متن می‌آید، نه از خود آیکن.
 *
 * افزودن مفهوم جدید: کلید را این‌جا اضافه کنید، در صورت نیاز گلیف را به
 * `tools/import-tabler-icons.mjs` بیفزایید و داده را بازتولید کنید.
 */
import type { TablerOutlineName } from './tabler-outline';
import type { TablerFilledName } from './tabler-filled';

export type IconCategory =
  | 'navigation'
  | 'actions'
  | 'status'
  | 'finance'
  | 'files'
  | 'users'
  | 'notifications'
  | 'security'
  | 'reports'
  | 'messages'
  | 'settings'
  | 'theme'
  | 'ui'
  | 'connectivity';

export type IconTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

export interface SemanticIconDefinition {
  /** آیکن اصلی (outline) از خانوادهٔ Tabler */
  readonly icon: TablerOutlineName;
  /** نسخهٔ filled برای حالت فعال/انتخاب‌شده (در صورت وجود) */
  readonly activeIcon?: TablerFilledName;
  /** برچسب فارسی مفهوم — برای aria-label و Tooltip */
  readonly label: string;
  readonly category: IconCategory;
  /** آیکن جهت‌دار که در RTL باید آینه شود (فقط در حالت semantic) */
  readonly directional?: true;
}

export const ICON_SEMANTICS = {
  /* ─────────────────────────── ناوبری ─────────────────────────── */
  'navigation.dashboard': { icon: 'layout-dashboard', activeIcon: 'layout-dashboard', label: 'داشبورد', category: 'navigation' },
  'navigation.orders': { icon: 'clipboard-list', activeIcon: 'clipboard-list', label: 'سفارش‌ها', category: 'navigation' },
  'navigation.newOrder': { icon: 'file-plus', label: 'ثبت سفارش جدید', category: 'navigation' },
  'navigation.operations': { icon: 'activity', label: 'سفارش‌گردانی', category: 'navigation' },
  'navigation.delivery': { icon: 'package', label: 'تحویل و اصلاح', category: 'navigation' },
  'navigation.files': { icon: 'folder', activeIcon: 'folder', label: 'فایل‌ها', category: 'navigation' },
  'navigation.messages': { icon: 'messages', activeIcon: 'messages', label: 'پیام‌ها', category: 'navigation' },
  'navigation.wallet': { icon: 'wallet', label: 'کیف پول', category: 'navigation' },
  'navigation.reports': { icon: 'report-money', activeIcon: 'report-money', label: 'گزارش‌ها', category: 'navigation' },
  'navigation.payments': { icon: 'credit-card', activeIcon: 'credit-card', label: 'پرداخت‌ها', category: 'navigation' },
  'navigation.notifications': { icon: 'bell', activeIcon: 'bell', label: 'اعلان‌ها', category: 'navigation' },
  'navigation.profile': { icon: 'user-circle', label: 'پروفایل', category: 'navigation' },
  'navigation.users': { icon: 'users', label: 'کاربران', category: 'navigation' },
  'navigation.chatAdmin': { icon: 'message', activeIcon: 'message', label: 'مدیریت پیام‌ها', category: 'navigation' },
  'navigation.pricing': { icon: 'file-invoice', activeIcon: 'file-invoice', label: 'قیمت‌گذاری', category: 'navigation' },
  'navigation.portfolio': { icon: 'presentation', activeIcon: 'presentation', label: 'نمونه‌کارها', category: 'navigation' },
  'navigation.storage': { icon: 'database', activeIcon: 'database', label: 'ذخیره‌سازی', category: 'navigation' },
  'navigation.audit': { icon: 'shield-check', activeIcon: 'shield-check', label: 'سوابق حسابرسی', category: 'navigation' },
  'navigation.reminders': { icon: 'bell-ringing', activeIcon: 'bell-ringing', label: 'یادآوری مانده حساب', category: 'navigation' },
  'navigation.ledger': { icon: 'book', activeIcon: 'book', label: 'دفتر حساب و گزارش‌ها', category: 'navigation' },
  'navigation.refunds': { icon: 'arrow-back-up', label: 'برگشت وجه', category: 'navigation' },
  'navigation.reconciliation': { icon: 'scale', activeIcon: 'scale', label: 'گزارش مغایرت', category: 'navigation' },
  'navigation.danger': { icon: 'alert-triangle', activeIcon: 'alert-triangle', label: 'منطقه پرخطر', category: 'navigation' },
  'navigation.home': { icon: 'home', activeIcon: 'home', label: 'صفحه اصلی', category: 'navigation' },
  'navigation.services': { icon: 'sparkles', activeIcon: 'sparkles', label: 'خدمات', category: 'navigation' },
  'navigation.faq': { icon: 'help-circle', label: 'پرسش‌های متداول', category: 'navigation' },
  'navigation.about': { icon: 'info-circle', label: 'درباره ما', category: 'navigation' },
  'navigation.contact': { icon: 'phone', label: 'تماس با ما', category: 'navigation' },
  'navigation.revisionPolicy': { icon: 'file-check', activeIcon: 'file-check', label: 'سیاست اصلاح', category: 'navigation' },
  'navigation.calculator': { icon: 'calculator', activeIcon: 'calculator', label: 'محاسبه نرخ', category: 'navigation' },
  'navigation.login': { icon: 'login', label: 'ورود', category: 'navigation' },
  'navigation.settings': { icon: 'settings', activeIcon: 'settings', label: 'تنظیمات', category: 'navigation' },

  /* ─────────────────────────── اقدامات ─────────────────────────── */
  'actions.add': { icon: 'plus', label: 'افزودن', category: 'actions' },
  'actions.edit': { icon: 'pencil', activeIcon: 'pencil', label: 'ویرایش', category: 'actions' },
  'actions.delete': { icon: 'trash', activeIcon: 'trash', label: 'حذف', category: 'actions' },
  'actions.download': { icon: 'download', activeIcon: 'download', label: 'دریافت', category: 'actions' },
  'actions.upload': { icon: 'upload', label: 'بارگذاری', category: 'actions' },
  'actions.uploadCloud': { icon: 'cloud-upload', label: 'بارگذاری فایل', category: 'actions' },
  'actions.search': { icon: 'search', activeIcon: 'search', label: 'جستجو', category: 'actions' },
  'actions.filter': { icon: 'filter', activeIcon: 'filter', label: 'فیلتر', category: 'actions' },
  'actions.refresh': { icon: 'refresh', label: 'بازخوانی', category: 'actions' },
  'actions.copy': { icon: 'copy', activeIcon: 'copy', label: 'رونوشت', category: 'actions' },
  'actions.link': { icon: 'link', activeIcon: 'link', label: 'پیوند', category: 'actions' },
  'actions.send': { icon: 'send', activeIcon: 'send', label: 'ارسال', category: 'actions' },
  'actions.close': { icon: 'x', label: 'بستن', category: 'actions' },
  'actions.confirm': { icon: 'check', label: 'تأیید', category: 'actions' },
  'actions.cancel': { icon: 'circle-x', activeIcon: 'circle-x', label: 'لغو', category: 'actions' },
  'actions.more': { icon: 'dots-vertical', activeIcon: 'dots-vertical', label: 'گزینه‌های بیشتر', category: 'actions' },
  'actions.view': { icon: 'eye', activeIcon: 'eye', label: 'مشاهده', category: 'actions' },
  'actions.hide': { icon: 'eye-off', label: 'پنهان‌سازی', category: 'actions' },
  'actions.open': { icon: 'external-link', activeIcon: 'external-link', label: 'باز کردن', category: 'actions' },
  'actions.print': { icon: 'printer', label: 'چاپ', category: 'actions' },
  'actions.save': { icon: 'device-floppy', label: 'ذخیره', category: 'actions' },
  'actions.pin': { icon: 'pin', activeIcon: 'pin', label: 'سنجاق', category: 'actions' },
  'actions.share': { icon: 'share-2', label: 'اشتراک‌گذاری', category: 'actions' },
  'actions.forward': { icon: 'arrow-forward-up', label: 'ارسال به جلو', category: 'actions' },
  'actions.back': { icon: 'arrow-back-up', label: 'بازگشت', category: 'actions' },
  'actions.next': { icon: 'chevron-right', label: 'بعدی', category: 'actions', directional: true },
  'actions.previous': { icon: 'chevron-left', label: 'قبلی', category: 'actions', directional: true },

  /* ─────────────────────────── وضعیت‌ها ─────────────────────────── */
  'status.draft': { icon: 'pencil', activeIcon: 'pencil', label: 'پیش‌نویس', category: 'status' },
  'status.pending': { icon: 'clock', activeIcon: 'clock', label: 'در انتظار', category: 'status' },
  'status.awaitingReview': { icon: 'hourglass', activeIcon: 'hourglass', label: 'در انتظار بررسی', category: 'status' },
  'status.awaitingPayment': { icon: 'credit-card', activeIcon: 'credit-card', label: 'در انتظار پرداخت', category: 'status' },
  'status.awaitingSettlement': { icon: 'wallet', label: 'در انتظار تسویه', category: 'status' },
  'status.awaitingSettlementConfirmation': { icon: 'hourglass', activeIcon: 'hourglass', label: 'در انتظار تأیید تسویه', category: 'status' },
  'status.inProgress': { icon: 'activity', label: 'در حال انجام', category: 'status' },
  'status.readyForDelivery': { icon: 'inbox', label: 'آماده تحویل', category: 'status' },
  'status.delivered': { icon: 'package', label: 'تحویل‌شده', category: 'status' },
  'status.revisionRequested': { icon: 'writing', label: 'درخواست اصلاح', category: 'status' },
  'status.approved': { icon: 'circle-check', activeIcon: 'circle-check', label: 'تأیید‌شده', category: 'status' },
  'status.rejected': { icon: 'circle-x', activeIcon: 'circle-x', label: 'ردشده', category: 'status' },
  'status.completed': { icon: 'rosette', label: 'تکمیل‌شده', category: 'status' },
  'status.cancelled': { icon: 'x', label: 'لغوشده', category: 'status' },
  'status.cancelRequested': { icon: 'alert-triangle', activeIcon: 'alert-triangle', label: 'در انتظار لغو', category: 'status' },
  'status.paid': { icon: 'checks', label: 'پرداخت‌شده', category: 'status' },
  'status.processing': { icon: 'building-bank', label: 'در حال پردازش بانکی', category: 'status' },
  'status.onTrack': { icon: 'clock', activeIcon: 'clock', label: 'در زمان مقرر', category: 'status' },
  'status.dueSoon': { icon: 'hourglass', activeIcon: 'hourglass', label: 'نزدیک موعد تحویل', category: 'status' },
  'status.overdue': { icon: 'alert-triangle', activeIcon: 'alert-triangle', label: 'تأخیر در تحویل', category: 'status' },
  'status.deliveredOnTime': { icon: 'circle-check', activeIcon: 'circle-check', label: 'تحویل در موعد', category: 'status' },
  'status.deliveredLate': { icon: 'package', label: 'تحویل با تأخیر', category: 'status' },
  'status.unpaid': { icon: 'coins', label: 'پرداخت‌نشده', category: 'status' },
  'status.depositPaid': { icon: 'wallet', label: 'بیعانه پرداخت‌شده', category: 'status' },
  'status.partiallyPaid': { icon: 'chart-pie', activeIcon: 'chart-pie', label: 'پرداخت ناقص', category: 'status' },
  'status.settled': { icon: 'scale', activeIcon: 'scale', label: 'تسویه‌شده', category: 'status' },
  'status.sent': { icon: 'checks', label: 'ارسال‌شده', category: 'status' },
  'status.queued': { icon: 'clock', activeIcon: 'clock', label: 'در صف ارسال', category: 'status' },
  'status.failed': { icon: 'alert-triangle', activeIcon: 'alert-triangle', label: 'ناموفق', category: 'status' },

  /* ─────────────────────────── مالی ─────────────────────────── */
  'finance.wallet': { icon: 'wallet', label: 'کیف پول', category: 'finance' },
  'finance.payment': { icon: 'credit-card', activeIcon: 'credit-card', label: 'پرداخت', category: 'finance' },
  'finance.debt': { icon: 'receipt', activeIcon: 'receipt', label: 'بدهی', category: 'finance' },
  'finance.revenue': { icon: 'report-money', activeIcon: 'report-money', label: 'درآمد', category: 'finance' },
  'finance.settlement': { icon: 'scale', activeIcon: 'scale', label: 'تسویه', category: 'finance' },
  'finance.refund': { icon: 'arrow-back-up', label: 'برگشت وجه', category: 'finance' },
  'finance.reminder': { icon: 'bell-ringing', activeIcon: 'bell-ringing', label: 'یادآوری', category: 'finance' },
  'finance.ledger': { icon: 'book', activeIcon: 'book', label: 'دفتر حساب', category: 'finance' },
  'finance.credit': { icon: 'cash-banknote', activeIcon: 'cash-banknote', label: 'اعتبار', category: 'finance' },
  'finance.transaction': { icon: 'arrows-exchange', label: 'گردش مالی', category: 'finance' },
  'finance.openingBalance': { icon: 'flag', activeIcon: 'flag', label: 'مانده افتتاحیه', category: 'finance' },
  'finance.balance': { icon: 'scale', activeIcon: 'scale', label: 'مانده حساب', category: 'finance' },
  'finance.cash': { icon: 'cash', label: 'نقدی', category: 'finance' },
  'finance.savings': { icon: 'pig-money', label: 'پس‌انداز', category: 'finance' },
  'finance.currency': { icon: 'currency-dollar', label: 'واحد پول', category: 'finance' },
  'finance.invoice': { icon: 'file-invoice', activeIcon: 'file-invoice', label: 'فاکتور', category: 'finance' },
  'finance.receipt': { icon: 'receipt-2', label: 'رسید', category: 'finance' },
  'finance.discount': { icon: 'file-percent', activeIcon: 'file-percent', label: 'تخفیف', category: 'finance' },

  /* ─────────────────────────── فایل‌ها ─────────────────────────── */
  'files.document': { icon: 'file-text', activeIcon: 'file-text', label: 'سند', category: 'files' },
  'files.file': { icon: 'file', label: 'فایل', category: 'files' },
  'files.image': { icon: 'photo', activeIcon: 'photo', label: 'تصویر', category: 'files' },
  'files.audio': { icon: 'music', label: 'صوت', category: 'files' },
  'files.archive': { icon: 'file-zip', label: 'بستهٔ فشرده', category: 'files' },
  'files.attach': { icon: 'paperclip', label: 'پیوست', category: 'files' },
  'files.upload': { icon: 'upload', label: 'بارگذاری فایل', category: 'files' },
  'files.download': { icon: 'download', activeIcon: 'download', label: 'دریافت فایل', category: 'files' },
  'files.folder': { icon: 'folder', activeIcon: 'folder', label: 'پوشه', category: 'files' },
  'files.receipt': { icon: 'receipt', activeIcon: 'receipt', label: 'رسید پرداخت', category: 'files' },
  'files.delivery': { icon: 'package', label: 'فایل تحویل', category: 'files' },

  /* ─────────────────────────── کاربران ─────────────────────────── */
  'users.customer': { icon: 'user', activeIcon: 'user', label: 'سفارش‌دهنده', category: 'users' },
  'users.admin': { icon: 'user-shield', label: 'مدیر', category: 'users' },
  'users.list': { icon: 'users', label: 'کاربران', category: 'users' },
  'users.profile': { icon: 'user-circle', label: 'پروفایل', category: 'users' },
  'users.access': { icon: 'lock-access', label: 'دسترسی کاربر', category: 'users' },
  'users.suspended': { icon: 'user-off', label: 'کاربر معلق', category: 'users' },
  'users.verified': { icon: 'user-check', label: 'کاربر تأیید‌شده', category: 'users' },

  /* ─────────────────────────── اعلان‌ها ─────────────────────────── */
  'notifications.alert': { icon: 'bell', activeIcon: 'bell', label: 'اعلان', category: 'notifications' },
  'notifications.unread': { icon: 'bell-ringing', activeIcon: 'bell-ringing', label: 'اعلان خوانده‌نشده', category: 'notifications' },
  'notifications.activity': { icon: 'heartbeat', label: 'عملیات سفارش', category: 'notifications' },
  'notifications.inbox': { icon: 'inbox', label: 'صندوق اعلان', category: 'notifications' },
  'notifications.telegram': { icon: 'brand-telegram', label: 'تلگرام', category: 'notifications' },
  'notifications.email': { icon: 'mail', activeIcon: 'mail', label: 'ایمیل', category: 'notifications' },

  /* ─────────────────────────── امنیت ─────────────────────────── */
  'security.lock': { icon: 'lock', activeIcon: 'lock', label: 'قفل', category: 'security' },
  'security.shield': { icon: 'shield-check', activeIcon: 'shield-check', label: 'امنیت', category: 'security' },
  'security.key': { icon: 'key', activeIcon: 'key', label: 'کلید', category: 'security' },
  'security.qr': { icon: 'qrcode', label: 'کد QR', category: 'security' },
  'security.otp': { icon: 'key', activeIcon: 'key', label: 'کد یک‌بارمصرف', category: 'security' },
  'security.warning': { icon: 'alert-triangle', activeIcon: 'alert-triangle', label: 'هشدار', category: 'security' },
  'security.access': { icon: 'lock-access', label: 'دسترسی', category: 'security' },

  /* ─────────────────────────── گزارش‌ها ─────────────────────────── */
  'reports.analytics': { icon: 'report-analytics', activeIcon: 'report-analytics', label: 'تحلیل', category: 'reports' },
  'reports.finance': { icon: 'report-money', activeIcon: 'report-money', label: 'گزارش مالی', category: 'reports' },
  'reports.chart': { icon: 'chart-bar', label: 'نمودار', category: 'reports' },
  'reports.pie': { icon: 'chart-pie', activeIcon: 'chart-pie', label: 'نمودار دایره‌ای', category: 'reports' },
  'reports.ledger': { icon: 'book', activeIcon: 'book', label: 'دفتر حساب', category: 'reports' },
  'reports.search': { icon: 'report-search', label: 'جستجوی گزارش', category: 'reports' },
  'reports.certificate': { icon: 'file-certificate', label: 'گواهی‌نامه', category: 'reports' },

  /* ─────────────────────────── پیام‌ها ─────────────────────────── */
  'messages.chat': { icon: 'message', activeIcon: 'message', label: 'گفتگو', category: 'messages' },
  'messages.conversation': { icon: 'messages', activeIcon: 'messages', label: 'گفتگو‌ها', category: 'messages' },
  'messages.send': { icon: 'send', activeIcon: 'send', label: 'ارسال پیام', category: 'messages' },
  'messages.phone': { icon: 'phone', label: 'تلفن', category: 'messages' },
  'messages.mail': { icon: 'mail', activeIcon: 'mail', label: 'ایمیل', category: 'messages' },

  /* ─────────────────────────── تنظیمات ─────────────────────────── */
  'settings.general': { icon: 'settings', activeIcon: 'settings', label: 'تنظیمات', category: 'settings' },
  'settings.catalog': { icon: 'list-details', activeIcon: 'list-details', label: 'کاتالوگ', category: 'settings' },
  'settings.currency': { icon: 'currency-dollar', label: 'تنظیمات ارز', category: 'settings' },
  'settings.adjustments': { icon: 'adjustments', activeIcon: 'adjustments', label: 'تنظیمات نمایش', category: 'settings' },

  /* ─────────────────────────── تم ─────────────────────────── */
  'theme.light': { icon: 'sun', activeIcon: 'sun', label: 'تم روشن', category: 'theme' },
  'theme.dark': { icon: 'moon', activeIcon: 'moon', label: 'تم تیره', category: 'theme' },
  'theme.system': { icon: 'device-desktop', activeIcon: 'device-desktop', label: 'تم سیستم', category: 'theme' },

  /* ─────────────────────────── کنترل‌های عمومی ─────────────────────────── */
  'ui.menu': { icon: 'menu-2', activeIcon: 'menu-2', label: 'منو', category: 'ui' },
  'ui.close': { icon: 'x', label: 'بستن', category: 'ui' },
  'ui.chevronDown': { icon: 'chevron-down', activeIcon: 'chevron-down', label: 'باز کردن', category: 'ui' },
  'ui.chevronUp': { icon: 'chevron-up', label: 'بستن', category: 'ui' },
  'ui.chevronRight': { icon: 'chevron-right', label: 'بعدی', category: 'ui', directional: true },
  'ui.chevronLeft': { icon: 'chevron-left', label: 'قبلی', category: 'ui', directional: true },
  'ui.check': { icon: 'check', label: 'تأیید', category: 'ui' },
  'ui.checkDouble': { icon: 'checks', label: 'تحویل‌شده', category: 'ui' },
  'ui.star': { icon: 'star', activeIcon: 'star', label: 'ستاره', category: 'ui' },
  'ui.calendar': { icon: 'calendar', activeIcon: 'calendar', label: 'تقویم', category: 'ui' },
  'ui.camera': { icon: 'camera', activeIcon: 'camera', label: 'دوربین', category: 'ui' },
  'ui.loading': { icon: 'loader-2', label: 'در حال بارگذاری', category: 'ui' },
  'ui.empty': { icon: 'inbox', label: 'خالی', category: 'ui' },
  'ui.info': { icon: 'info-circle', label: 'اطلاعات', category: 'ui' },
  'ui.help': { icon: 'help-circle', label: 'راهنما', category: 'ui' },
  'ui.alert': { icon: 'alert-triangle', activeIcon: 'alert-triangle', label: 'هشدار', category: 'ui' },
  'ui.search': { icon: 'search', activeIcon: 'search', label: 'جستجو', category: 'ui' },
  'ui.filter': { icon: 'filter', activeIcon: 'filter', label: 'فیلتر', category: 'ui' },
  'ui.more': { icon: 'dots-vertical', activeIcon: 'dots-vertical', label: 'بیشتر', category: 'ui' },
  'ui.sparkles': { icon: 'sparkles', activeIcon: 'sparkles', label: 'ویژه', category: 'ui' },

  /* ─────────────────────────── اتصال ─────────────────────────── */
  'connectivity.offline': { icon: 'wifi-off', label: 'قطع اتصال', category: 'connectivity' },
  'connectivity.online': { icon: 'world', label: 'آنلاین', category: 'connectivity' },
} as const satisfies Record<string, SemanticIconDefinition>;

export type IconSemanticKey = keyof typeof ICON_SEMANTICS;

/** فهرست پایدار کلیدها — برای تست پوشش و ابزار‌های توسعه. */
export const ICON_SEMANTIC_KEYS = Object.keys(ICON_SEMANTICS) as IconSemanticKey[];

export function semanticDefinition(key: IconSemanticKey): SemanticIconDefinition {
  return ICON_SEMANTICS[key];
}
