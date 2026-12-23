/**
 * Batch 13 / B13-05.01 — Formatter مرکزی و واحد اعداد نمایشی فارسی.
 *
 * ⚠️ فقط لایهٔ نمایش: مقدار عددی در محاسبات، API، دیتابیس و منطق تجاری
 *    دست‌نخورده می‌ماند. شناسه‌ها/کدهای فنی (AR-26-…، مرجع بانکی، کد فایل)
 *    نباید از این Formatter عبور کنند؛ آن قراردادها لاتین باقی می‌مانند.
 * ⚠️ ارقام فارسی ۰-۹، جداکنندهٔ هزارگان «٬» و اعشار «٫».
 */
import { toFaDigits, toEnDigits } from './jalali-input.mjs';

export const FA_THOUSANDS = '٬';
export const FA_DECIMAL = '٫';

/** تبدیل امن ورودی (عدد، رشتهٔ لاتین یا فارسی) به number؛ نامعتبر → null. */
export function toNumeric(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (value === null || value === undefined || value === '') return null;
  const normalized = String(value).trim().replace(/[٬,]/g, '').replace(FA_DECIMAL, '.');
  const n = Number(toEnDigits(normalized));
  return Number.isFinite(n) ? n : null;
}

/**
 * عدد نمایشی فارسی با گروهبندی هزارگان و اعشار اختیاری.
 * @param {number|string|null|undefined} value
 * @param {{decimals?:number}} [options]
 */
export function formatUserNumber(value, options = {}) {
  const n = toNumeric(value);
  if (n === null) return '—';
  const decimals = Math.max(0, Math.min(6, Math.floor(options.decimals ?? 0)));
  const fixed = Math.abs(n).toFixed(decimals);
  const [intPart, fracPart] = fixed.split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, FA_THOUSANDS);
  const text = grouped + (fracPart ? FA_DECIMAL + fracPart : '');
  return (n < 0 ? '-' : '') + toFaDigits(text);
}

/** درصد با ارقام فارسی (نماد «٪» مطابق نگارش پروژه). */
export function formatPercentFa(value, decimals = 0) {
  const n = toNumeric(value);
  return n === null ? '—' : `${formatUserNumber(n, { decimals })}٪`;
}

/** عدد ساده بدون جداکننده — برای شمارندههای کوتاه و شمارهٔ ردیف. */
export function formatCountFa(value) {
  const n = toNumeric(value);
  return n === null ? '—' : toFaDigits(String(Math.round(n)));
}

export { toFaDigits, toEnDigits };
