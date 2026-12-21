/**
 * فاز ۱۲٫۶۶-۱۴ — برچسب و لحن «وضعیت درخواست پرداخت».
 *
 * ⚠️ وضعیت از سرور می‌آید (`referenceState`) و این ماژول فقط آن را به متن و
 *    رنگ نگاشت می‌کند. هیچ انقضا، مبلغ یا اعتباری در فرانت محاسبه نمی‌شود.
 * ⚠️ طبق design.md، رنگ تنها حامل معنا نیست؛ متن وضعیت همیشه نمایش داده می‌شود.
 */

export const REFERENCE_STATES = Object.freeze([
  'open',
  'expired',
  'approved',
  'rejected',
  'failed',
]);

export const REFERENCE_STATE_LABELS = Object.freeze({
  open: 'در انتظار بررسی',
  expired: 'منقضی',
  approved: 'تأیید‌شده',
  rejected: 'ردشده',
  failed: 'ناموفق',
});

export const REFERENCE_STATE_TONES = Object.freeze({
  open: 'warning',
  expired: 'neutral',
  approved: 'success',
  rejected: 'danger',
  failed: 'danger',
});

/** گزینه‌های فیلتر وضعیت؛ «all» یعنی بدون فیلتر. */
export const REFERENCE_STATE_FILTERS = Object.freeze([
  { value: 'all', label: 'همه وضعیت‌ها' },
  { value: 'open', label: 'در انتظار بررسی' },
  { value: 'expired', label: 'منقضی' },
  { value: 'approved', label: 'تأیید‌شده' },
  { value: 'rejected', label: 'ردشده' },
  { value: 'failed', label: 'ناموفق' },
]);

export function referenceStateLabel(state) {
  return REFERENCE_STATE_LABELS[state] ?? 'نامشخص';
}

export function referenceStateTone(state) {
  return REFERENCE_STATE_TONES[state] ?? 'neutral';
}

/** برچسب فارسی مقصد پرداخت (کلید خام سرور تغییر نمی‌کند). */
export const REFERENCE_PURPOSE_LABELS = Object.freeze({
  wallet_topup: 'شارژ کیف پول',
  order_deposit: 'بیعانه',
  order_final: 'تسویه نهایی',
  credit_settlement: 'تسویه بدهی اعتباری',
});

export function referencePurposeLabel(purpose) {
  return REFERENCE_PURPOSE_LABELS[purpose] ?? 'نامشخص';
}

/** متن کوتاه اعتبار مرجع؛ مقدار تاریخ همیشه از سرور است. */
export function referenceValidityLabel(referenceState, hasExpiry) {
  if (referenceState === 'expired') return 'مهلت گذشته (سابقه محفوظ)';
  if (referenceState === 'open') return hasExpiry ? 'دارای مهلت فعال' : 'بدون مهلت ثبت‌شده';
  return 'مهلت منقضی/بی‌اثر';
}


/**
 * فاز ۱۲٫۶۶-B5 / A4-1 — برچسب مخصوص نمای مشتری.
 *
 * ⚠️ منبع وضعیت همان `referenceState` سرور است؛ فقط ترجمهٔ انسانی متفاوت است.
 *    برای پرداخت دستی، «منقضی» نباید بهمعنای «پرداخت مردود» خوانده شود.
 *    نمای مدیر و فیلتر `expired` دقیقاً همان وضعیت سرور را حفظ می‌کنند.
 */
export const CUSTOMER_EXPIRED_LABEL = 'مهلت نمایشی گذشته';

export function customerReferenceStateLabel(state, rail) {
  if (state === 'expired' && rail !== 'online') return CUSTOMER_EXPIRED_LABEL;
  return referenceStateLabel(state);
}
