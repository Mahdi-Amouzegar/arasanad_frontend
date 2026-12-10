/**
 * سطح تایپ‌دار کتابخانه‌ی تقویم جلالی.
 *
 * ⚠️ منطق واقعی در `jalali-core.mjs` است (خالص، بدون وابستگی، آزمون‌پذیر با
 *    `node --test`). این فایل هیچ محاسبه‌ای ندارد و فقط همان API را با تایپ
 *    TypeScript باز‌صادر می‌کند؛ پس هیچ منطق تبدیلی دو جا نوشته نمی‌شود.
 *    پیش از این، همین محاسبه‌ها داخل فایل تایپ‌دار بودند و آزمون مستقیم آن‌ها
 *    به ابزار ساخت وابسته می‌شد؛ جداسازی انجام‌شده این وابستگی را حذف کرد.
 *
 * ⚠️ این ماژول هیچ دانشی از منطقه‌ی زمانی یا قالب نمایش ندارد.
 *    تبدیل منطقه‌ی زمانی در `datetime.ts` انجام می‌شود.
 *
 * ⚠️ مصرف‌کننده‌ها (نمایش تاریخ، انتخابگر تاریخ و گزارش‌ها) باید فقط از همین
 *    مسیر ایمپورت کنند تا تبدیل تاریخ یک‌جا بماند و تکرار نشود.
 *
 * دقت: بازه‌ی سال‌های ۱۱۷۸ تا ۳۱۷۷ شمسی.
 */

export {
  JALALI_MAX_YEAR,
  JALALI_MIN_YEAR,
  JALALI_MONTHS,
  JALALI_WEEKDAYS,
  JALALI_WEEKDAYS_SHORT,
  clampJalaliDay,
  d2g,
  d2j,
  g2d,
  isJalaliLeap,
  j2d,
  jalCal,
  jalaliMonthLength,
  jalaliMonthMatrix,
  jalaliMonthName,
  jalaliWeekdayOf,
  shiftJalaliMonth,
  toGregorian,
  toJalali,
} from './jalali-core.mjs';

export type { GregorianParts, JalaliMonthMatrix, JalaliParts } from './jalali-core.mjs';
