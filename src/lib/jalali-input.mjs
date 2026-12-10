/**
 * قرارداد مقدار «تاریخ روز» بین رابط کاربری و API — خالص و بدون وابستگی.
 *
 * ⚠️ قرارداد Backend (تغییرنکرده): فیلترهای بازه، `from`/`to` را به شکل
 *    `YYYY-MM-DD` میلادی می‌گیرند و سرور آن را **روز تقویمی به وقت تهران**
 *    تفسیر می‌کند (`tehranDayBoundaryIso` در `src/lib/time.ts`).
 *    پس تبدیل شمسی → میلادی باید فقط «روز تقویمی» بدهد و هیچ جابه‌جایی
 *    منطقه‌ی زمانی در آن انجام نشود؛ وگرنه مرز روز تهران جابه‌جا می‌شود.
 *
 * ⚠️ همه‌ی توابع این فایل خالص‌اند: نه `Date` می‌سازند، نه منطقه‌ی زمانی
 *    می‌خوانند. تنها منبع ریاضیات تقویم، `jalali-core.mjs` است.
 */

import { jalaliMonthLength, jalaliMonthName, toGregorian, toJalali } from './jalali-core.mjs';

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const EN_DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

/** ارقام لاتین → فارسی. */
export function toFaDigits(value) {
  return String(value).replace(/[0-9]/g, (d) => FA_DIGITS[Number(d)] ?? d);
}

/** ارقام فارسی/عربی → لاتین (برای خواندن ورودی کاربر). */
export function toEnDigits(value) {
  return String(value)
    .replace(/[\u06F0-\u06F9]/g, (d) => EN_DIGITS[d.charCodeAt(0) - 0x06f0] ?? d)
    .replace(/[\u0660-\u0669]/g, (d) => EN_DIGITS[d.charCodeAt(0) - 0x0660] ?? d);
}

const pad2 = (n) => (n < 10 ? `0${n}` : String(n));

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** آیا رشته، تاریخ میلادی معتبر `YYYY-MM-DD` است؟ (بدون ساخت `Date`) */
export function isIsoDate(value) {
  if (typeof value !== 'string') return false;
  const match = ISO_DATE.exec(value.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  // اعتبارسنجی روزِ ماه با برگشت از تقویم جلالی (همان ریاضیات مرکزی).
  const j = toJalali(year, month, day);
  const back = toGregorian(j.jy, j.jm, j.jd);
  return back.gy === year && back.gm === month && back.gd === day;
}

/** آیا اجزای تاریخ جلالی یک روز واقعی را می‌سازند؟ */
export function isValidJalaliDate(parts) {
  if (!parts) return false;
  const { jy, jm, jd } = parts;
  if (!Number.isInteger(jy) || !Number.isInteger(jm) || !Number.isInteger(jd)) return false;
  if (jm < 1 || jm > 12) return false;
  if (jd < 1) return false;
  try {
    return jd <= jalaliMonthLength(jy, jm);
  } catch {
    return false; // سال خارج از بازه‌ی پشتیبانی‌شده
  }
}

/** `YYYY-MM-DD` میلادی → اجزای جلالی؛ ورودی نامعتبر → `null`. */
export function jalaliFromIsoDate(value) {
  if (!isIsoDate(value)) return null;
  const match = ISO_DATE.exec(value.trim());
  return toJalali(Number(match[1]), Number(match[2]), Number(match[3]));
}

/**
 * اجزای جلالی → `YYYY-MM-DD` میلادی (همان چیزی که API می‌خواهد).
 *
 * ⚠️ عمداً هیچ ساعت/منطقه‌ی زمانی در خروجی نیست: سرور خودش مرز روز تهران را
 *    می‌سازد. افزودن `T00:00:00Z` همین نقطه، بازه را یک روز جابه‌جا می‌کرد.
 */
export function isoDateFromJalali(parts) {
  if (!isValidJalaliDate(parts)) return null;
  const g = toGregorian(parts.jy, parts.jm, parts.jd);
  return `${g.gy}-${pad2(g.gm)}-${pad2(g.gd)}`;
}

/** مقایسه‌ی دو تاریخ جلالی: منفی = اولی کوچک‌تر، صفر = برابر. */
export function compareJalali(a, b) {
  if (!a || !b) return 0;
  if (a.jy !== b.jy) return a.jy < b.jy ? -1 : 1;
  if (a.jm !== b.jm) return a.jm < b.jm ? -1 : 1;
  if (a.jd !== b.jd) return a.jd < b.jd ? -1 : 1;
  return 0;
}

/** نمایش خوانا: `۱۹ آذر ۱۴۰۵`. */
export function formatJalaliLongFa(parts) {
  if (!isValidJalaliDate(parts)) return '';
  return toFaDigits(`${parts.jd} ${jalaliMonthName(parts.jm)} ${parts.jy}`);
}

/** نمایش عددی: `۱۴۰۵/۰۹/۱۹`. */
export function formatJalaliNumericFa(parts) {
  if (!isValidJalaliDate(parts)) return '';
  return toFaDigits(`${parts.jy}/${pad2(parts.jm)}/${pad2(parts.jd)}`);
}

/** برچسب کامل ماه و سال برای سرستون تقویم: `آذر ۱۴۰۵`. */
export function formatJalaliMonthFa(jy, jm) {
  return toFaDigits(`${jalaliMonthName(jm)} ${jy}`);
}

const TEXT_DATE = /^(\d{1,4})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{1,2})$/;

/**
 * خواندن تاریخ شمسی از متن ورودی (ارقام فارسی یا لاتین، جداکننده‌ی / - .).
 * خروجی نامعتبر → `null`.
 */
export function parseJalaliText(text) {
  if (typeof text !== 'string') return null;
  const normalized = toEnDigits(text).trim();
  if (!normalized) return null;
  const match = TEXT_DATE.exec(normalized);
  if (!match) return null;
  const parts = { jy: Number(match[1]), jm: Number(match[2]), jd: Number(match[3]) };
  if (parts.jy < 1000) return null; // ورودی دو رقمی سال پذیرفته نمی‌شود
  return isValidJalaliDate(parts) ? parts : null;
}
