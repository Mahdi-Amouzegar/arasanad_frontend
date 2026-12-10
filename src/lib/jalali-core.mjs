/**
 * ریاضیات تقویم جلالی — خالص، بدون وابستگی و بدون دانش منطقه‌ی زمانی.
 *
 * پورت‌شده از کتابخانه‌ی آزموده‌ی پروژه‌ی مرجع (پیاده‌سازی استاندارد
 * بر پایه‌ی جدول breaks). دقیق برای بازه‌ی سال‌های ۱۱۷۸ تا ۳۱۷۷ شمسی.
 *
 * ⚠️ چرا `.mjs` و نه `.ts`؟ منطق تقویم باید با `node --test` بدون هیچ
 *    ابزار ساخت و روی هر نسخه‌ی Node قابل آزمون باشد (همان الگوی
 *    `relative-time.mjs`). تایپهای عمومی در `jalali-core.d.mts` و
 *    سطح تایپ‌دار پروژه در `jalali.ts` قرار دارد.
 *
 * ⚠️ این ماژول هیچ دانشی از منطقه‌ی زمانی یا قالب نمایش ندارد.
 *    تبدیل منطقه‌ی زمانی در `datetime.ts` انجام می‌شود.
 * ⚠️ تنها منبع تبدیل تاریخ پروژه همین فایل است؛ هیچ کامپوننتی نباید
 *    تبدیل تاریخ را دوباره بنویسد.
 */

const BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324,
  2394, 2456, 3178,
];

/** کمینه و بیشینه‌ی سال جلالی که این پیاده‌سازی پشتیبانی می‌کند. */
export const JALALI_MIN_YEAR = 1178;
export const JALALI_MAX_YEAR = 3177;

export const JALALI_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

/** روزهای هفته به ترتیب تقویم ایرانی: شنبه اول هفته است. */
export const JALALI_WEEKDAYS = [
  'شنبه',
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنجشنبه',
  'جمعه',
];

/** برچسب کوتاه سرستون تقویم (شنبه اول). */
export const JALALI_WEEKDAYS_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

const div = (a, b) => Math.trunc(a / b);
const mod = (a, b) => a - Math.trunc(a / b) * b;

/** محاسبه‌ی پارامترهای سال جلالی: کبیسه بودن و روز شروع. */
export function jalCal(jy) {
  const bl = BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = BREAKS[0];
  let jump = 0;

  if (jy < jp || jy >= BREAKS[bl - 1]) {
    throw new RangeError(`سال جلالی خارج از بازه: ${jy}`);
  }

  for (let i = 1; i < bl; i += 1) {
    const jm = BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }

  let n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);

  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;

  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;

  if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;

  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;

  return { leap, gy, march };
}

/** تبدیل تاریخ میلادی به شماره‌ی روز جولیَن. */
export function g2d(gy, gm, gd) {
  let d =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
    div(153 * mod(gm + 9, 12) + 2, 5) +
    gd -
    34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

/** تبدیل شماره‌ی روز جولیَن به تاریخ میلادی. */
export function d2g(jdn) {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

/** تبدیل تاریخ جلالی به شماره‌ی روز جولیَن. */
export function j2d(jy, jm, jd) {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}

/** تبدیل شماره‌ی روز جولیَن به تاریخ جلالی. */
export function d2j(jdn) {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy, 3, r.march);
  let jd;
  let jm;
  let k = jdn - jdn1f;

  if (k >= 0) {
    if (k <= 185) {
      jm = 1 + div(k, 31);
      jd = mod(k, 31) + 1;
      return { jy, jm, jd };
    }
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }

  jm = 7 + div(k, 30);
  jd = mod(k, 30) + 1;
  return { jy, jm, jd };
}

/** میلادی → جلالی. */
export function toJalali(gy, gm, gd) {
  return d2j(g2d(gy, gm, gd));
}

/** جلالی → میلادی. */
export function toGregorian(jy, jm, jd) {
  return d2g(j2d(jy, jm, jd));
}

/** تعداد روزهای یک ماه جلالی. */
export function jalaliMonthLength(jy, jm) {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return jalCal(jy).leap === 0 ? 30 : 29;
}

/** آیا سال جلالی کبیسه است؟ */
export function isJalaliLeap(jy) {
  return jalCal(jy).leap === 0;
}

/** نام ماه جلالی (۱ تا ۱۲). */
export function jalaliMonthName(jm) {
  return JALALI_MONTHS[jm - 1] ?? '';
}

/* ───────────────────────── چیدمان تقویم ───────────────────────── */

/**
 * شماره‌ی روز هفته برای یک تاریخ جلالی؛ **شنبه = ۰** و جمعه = ۶.
 *
 * ⚠️ از شماره‌ی روز جولیَن محاسبه می‌شود، نه از `new Date(...).getDay()`؛
 *    بنابراین به منطقه‌ی زمانی مرورگر وابسته نیست و در هر محیطی یکسان است.
 *    (JDN ۲۴۵۱۵۴۵ = شنبه → باقی‌ماندهٔ ۵؛ پس شنبه با `(jdn + 2) % 7` صفر می‌شود.)
 */
export function jalaliWeekdayOf(jy, jm, jd) {
  return mod(j2d(jy, jm, jd) + 2, 7);
}

/** یک ماه به جلو/عقب؛ با عبور از مرز سال، سال هم اصلاح می‌شود. */
export function shiftJalaliMonth(jy, jm, delta) {
  const total = jy * 12 + (jm - 1) + delta;
  return { jy: Math.floor(total / 12), jm: mod(total, 12) + 1 };
}

/** محدودکردن روز به بازه‌ی معتبر همان ماه (برای تغییر ماه/سال). */
export function clampJalaliDay(jy, jm, jd) {
  const length = jalaliMonthLength(jy, jm);
  if (!Number.isFinite(jd)) return 1;
  return Math.min(Math.max(1, Math.trunc(jd)), length);
}

/**
 * ماتریس تقویم یک ماه جلالی برای نمایش.
 *
 * خروجی: هفته‌ها به ترتیب شنبه→جمعه؛ خانه‌های خالی `null` هستند و ماتریس
 * همیشه مضربی از ۷ خانه دارد تا ارتفاع تقویم هنگام جابه‌جایی ماه نپرد.
 */
export function jalaliMonthMatrix(jy, jm) {
  const length = jalaliMonthLength(jy, jm);
  const leading = jalaliWeekdayOf(jy, jm, 1);
  const cells = [];
  for (let i = 0; i < leading; i += 1) cells.push(null);
  for (let day = 1; day <= length; day += 1) cells.push(day);
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return { jy, jm, length, leading, weeks };
}
