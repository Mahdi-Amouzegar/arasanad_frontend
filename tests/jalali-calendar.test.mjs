/**
 * فاز ۱۲٫۶۶ — نگهبان‌های تقویم شمسی و قرارداد مقدار انتخابگر تاریخ.
 *
 * ⚠️ این تست‌ها فقط از ماژول‌های خالص (`jalali-core.mjs` / `jalali-input.mjs`)
 *    استفاده می‌کنند؛ نه DOM لازم دارند، نه Build. برای بخش UI، نگهبان‌های
 *    منبع (source guards) بررسی می‌کنند که قرارداد در کامپوننت رعایت شده است.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  JALALI_MONTHS,
  JALALI_WEEKDAYS,
  JALALI_WEEKDAYS_SHORT,
  clampJalaliDay,
  isJalaliLeap,
  jalaliMonthLength,
  jalaliMonthMatrix,
  jalaliWeekdayOf,
  shiftJalaliMonth,
  toGregorian,
  toJalali,
} from '../src/lib/jalali-core.mjs';
import {
  compareJalali,
  formatJalaliLongFa,
  formatJalaliMonthFa,
  formatJalaliNumericFa,
  isIsoDate,
  isValidJalaliDate,
  isoDateFromJalali,
  jalaliFromIsoDate,
  parseJalaliText,
  toEnDigits,
  toFaDigits,
} from '../src/lib/jalali-input.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

/* ─────────────────────────── تبدیل دوطرفه ─────────────────────────── */

test('JD-01: تبدیل میلادی→شمسی برای لنگرهای شناخته‌شده درست است', () => {
  // نوروز ۱۴۰۵
  assert.deepEqual(toJalali(2026, 3, 21), { jy: 1405, jm: 1, jd: 1 });
  // نمونهٔ مستند design.md §11.1.1 (۱۸ آبان ۱۴۰۵)
  assert.deepEqual(toJalali(2026, 11, 9), { jy: 1405, jm: 8, jd: 18 });
  // روز جاری مأموریت
  assert.deepEqual(toJalali(2026, 12, 10), { jy: 1405, jm: 9, jd: 19 });
});

test('JD-02: رفت‌وبرگشت تبدیل برای هر روز یک بازهٔ ۴۰ ساله بی‌خطاست', () => {
  // از ۱۳۷۵/۰۱/۰۱ تا ۱۴۱۵/۱۲/۲۹ — همهٔ روزهای ممکن
  let checked = 0;
  for (let jy = 1375; jy <= 1415; jy += 1) {
    for (let jm = 1; jm <= 12; jm += 1) {
      const length = jalaliMonthLength(jy, jm);
      for (let jd = 1; jd <= length; jd += 1) {
        const g = toGregorian(jy, jm, jd);
        const back = toJalali(g.gy, g.gm, g.gd);
        assert.deepEqual(back, { jy, jm, jd }, `رفت‌وبرگشت ${jy}/${jm}/${jd}`);
        checked += 1;
      }
    }
  }
  assert.ok(checked > 14000, `تعداد روز بررسی‌شده: ${checked}`);
});

test('JD-03: سال کبیسه و تعداد روز ماه‌ها طبق قاعدهٔ شمسی است', () => {
  for (let jm = 1; jm <= 6; jm += 1) assert.equal(jalaliMonthLength(1405, jm), 31);
  for (let jm = 7; jm <= 11; jm += 1) assert.equal(jalaliMonthLength(1405, jm), 30);
  // ۱۴۰۳ کبیسه است (اسفند ۳۰ روز) و ۱۴۰۴ غیرکبیسه (اسفند ۲۹ روز).
  assert.equal(isJalaliLeap(1403), true);
  assert.equal(jalaliMonthLength(1403, 12), 30);
  assert.equal(isJalaliLeap(1404), false);
  assert.equal(jalaliMonthLength(1404, 12), 29);
});

/* ─────────────────────────── چیدمان تقویم ─────────────────────────── */

test('JD-04: هفتهٔ ایرانی از شنبه شروع می‌شود و روز هفته از JDN می‌آید', () => {
  assert.equal(JALALI_WEEKDAYS[0], 'شنبه');
  assert.equal(JALALI_WEEKDAYS[6], 'جمعه');
  assert.equal(JALALI_WEEKDAYS_SHORT.length, 7);
  // ۱۴۰۵/۰۹/۱۹ = پنجشنبه ۱۰ دسامبر ۲۰۲۶
  assert.equal(jalaliWeekdayOf(1405, 9, 19), 5);
  // ۱۴۰۵/۰۹/۲۱ = شنبه
  assert.equal(jalaliWeekdayOf(1405, 9, 21), 0);
});

test('JD-05: ماتریس ماه کامل، مستطیلی و بدون جاافتادگی است', () => {
  const grid = jalaliMonthMatrix(1405, 9);
  assert.equal(grid.length, 30);
  assert.equal(grid.leading, 1);
  assert.equal(grid.weeks.length, 5);
  for (const week of grid.weeks) assert.equal(week.length, 7);

  const days = grid.weeks.flat().filter((day) => day !== null);
  assert.deepEqual(days, Array.from({ length: 30 }, (_, index) => index + 1));

  // خانهٔ خالی در میانهٔ ماه وجود ندارد.
  const firstNull = grid.weeks.flat().indexOf(null);
  assert.ok(firstNull === 0 || firstNull === -1);
  // اسفند ۱۴۰۳ (۳۰ روز، کبیسه) هم چیدمان سالم دارد.
  assert.equal(jalaliMonthMatrix(1403, 12).length, 30);
});

test('JD-06: جابه‌جایی ماه در مرز سال درست است', () => {
  assert.deepEqual(shiftJalaliMonth(1405, 12, 1), { jy: 1406, jm: 1 });
  assert.deepEqual(shiftJalaliMonth(1405, 1, -1), { jy: 1404, jm: 12 });
  assert.deepEqual(shiftJalaliMonth(1405, 6, 12), { jy: 1406, jm: 6 });
  assert.deepEqual(shiftJalaliMonth(1405, 1, -12), { jy: 1404, jm: 1 });
  // روز بزرگ‌تر از طول ماه جدید به آخرین روز همان ماه محدود می‌شود.
  assert.equal(clampJalaliDay(1405, 12, 31), 29);
  assert.equal(clampJalaliDay(1405, 1, 31), 31);
});

/* ─────────────────────── قرارداد مقدار با API ─────────────────────── */

test('JD-07: خروجی انتخاب تاریخ دقیقاً `YYYY-MM-DD` است و ساعت ندارد', () => {
  const iso = isoDateFromJalali({ jy: 1405, jm: 9, jd: 19 });
  assert.equal(iso, '2026-12-10');
  assert.match(iso, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(iso.includes('T'), false);
  assert.equal(iso.includes('Z'), false);
});

test('JD-08: مرز روز تهران جابه‌جا نمی‌شود', () => {
  // همان محاسبه‌ای که Backend انجام می‌دهد: روز تقویمی تهران → مرز UTC.
  const TEHRAN_OFFSET_MIN = 210;
  const dayStart = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d) - TEHRAN_OFFSET_MIN * 60_000);
  };

  const iso = isoDateFromJalali({ jy: 1405, jm: 9, jd: 19 });
  assert.equal(dayStart(iso).toISOString(), '2026-12-09T20:30:00.000Z');
  // همان لحظه، به وقت تهران، همان روز تقویمی است (نه روز قبل).
  const backToTehran = new Date(dayStart(iso).getTime() + TEHRAN_OFFSET_MIN * 60_000);
  assert.equal(backToTehran.toISOString().slice(0, 10), '2026-12-10');
  // و انتخاب مجدد همان روز، همان مقدار را می‌دهد (بدون شیفت).
  assert.equal(isoDateFromJalali(jalaliFromIsoDate(iso)), iso);
});

test('JD-09: تاریخ پایان روز آخر ماه، رکوردهای همان روز را حذف نمی‌کند', () => {
  // انتخاب ۳۰ آذر = ۲۱ دسامبر ۲۰۲۶؛ مرز پایان روز در UTC باید همان روز بماند.
  const iso = isoDateFromJalali({ jy: 1405, jm: 9, jd: 30 });
  assert.equal(iso, '2026-12-21');
  const [y, m, d] = iso.split('-').map(Number);
  const endOfDayTehran = new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999) - 210 * 60_000);
  assert.equal(endOfDayTehran.toISOString(), '2026-12-21T20:29:59.999Z');
});

test('JD-10: اعتبارسنجی مقدار و بازهٔ خالی', () => {
  assert.equal(isIsoDate('2026-12-10'), true);
  assert.equal(isIsoDate('2026-02-30'), false);
  assert.equal(isIsoDate('2026-13-01'), false);
  assert.equal(isIsoDate(''), false);
  assert.equal(jalaliFromIsoDate(''), null);
  assert.equal(jalaliFromIsoDate('2026-12-10')?.jy, 1405);

  // «پاک‌کردن» تاریخ = مقدار null در قرارداد API.
  assert.equal(isoDateFromJalali(null), null);
  assert.equal(isoDateFromJalali(undefined), null);

  assert.equal(isValidJalaliDate({ jy: 1405, jm: 12, jd: 30 }), false);
  assert.equal(isValidJalaliDate({ jy: 1403, jm: 12, jd: 30 }), true);
  assert.equal(isValidJalaliDate({ jy: 1405, jm: 13, jd: 1 }), false);
});

test('JD-11: مقایسه و محدودهٔ کمینه/بیشینه (min/max) درست عمل می‌کند', () => {
  const a = { jy: 1405, jm: 9, jd: 1 };
  const b = { jy: 1405, jm: 9, jd: 19 };
  const c = { jy: 1406, jm: 1, jd: 1 };
  assert.equal(compareJalali(a, b), -1);
  assert.equal(compareJalali(b, a), 1);
  assert.equal(compareJalali(b, b), 0);
  assert.equal(compareJalali(a, c), -1);
  assert.equal(compareJalali(null, b), 0);

  // شبیه‌سازی همان قاعده‌ای که انتخابگر برای غیرفعال‌کردن روزها دارد.
  const min = jalaliFromIsoDate(isoDateFromJalali(a));
  const max = jalaliFromIsoDate(isoDateFromJalali(b));
  const outOfRange = (parts) =>
    (min && compareJalali(parts, min) < 0) || (max && compareJalali(parts, max) > 0);
  assert.equal(Boolean(outOfRange({ jy: 1405, jm: 8, jd: 31 })), true);
  assert.equal(Boolean(outOfRange({ jy: 1405, jm: 9, jd: 10 })), false);
  assert.equal(Boolean(outOfRange({ jy: 1405, jm: 10, jd: 1 })), true);
});

/* ─────────────────────────── نمایش و ورودی ─────────────────────────── */

test('JD-12: نمایش شمسی با ارقام فارسی و نام ماه درست است', () => {
  const parts = { jy: 1405, jm: 9, jd: 19 };
  assert.equal(formatJalaliLongFa(parts), '۱۹ آذر ۱۴۰۵');
  assert.equal(formatJalaliNumericFa(parts), '۱۴۰۵/۰۹/۱۹');
  assert.equal(formatJalaliMonthFa(1405, 9), 'آذر ۱۴۰۵');
  assert.equal(JALALI_MONTHS[8], 'آذر');
  assert.equal(formatJalaliLongFa(null), '');
});

test('JD-13: ورودی متنی شمسی با ارقام فارسی/لاتین و جداکننده‌های مختلف خوانده می‌شود', () => {
  assert.deepEqual(parseJalaliText('۱۴۰۵/۰۹/۱۹'), { jy: 1405, jm: 9, jd: 19 });
  assert.deepEqual(parseJalaliText('1405/9/19'), { jy: 1405, jm: 9, jd: 19 });
  assert.deepEqual(parseJalaliText('1405-09-19'), { jy: 1405, jm: 9, jd: 19 });
  assert.equal(parseJalaliText('۱۴۰۵/۱۲/۳۰'), null); // ۱۴۰۵ کبیسه نیست
  assert.equal(parseJalaliText('۱۴۰۳/۱۲/۳۰')?.jd, 30); // ۱۴۰۳ کبیسه است
  assert.equal(parseJalaliText(''), null);
  assert.equal(parseJalaliText('abc'), null);
  assert.equal(toEnDigits('۱۴۰۵'), '1405');
  assert.equal(toFaDigits(1405), '۱۴۰۵');
});

/* ─────────────────── نگهبان‌های اتصال به UI ─────────────────── */

test('JD-14: پنل مراجع پرداخت از تقویم شمسی استفاده می‌کند و فیلد بومی ندارد', () => {
  const panel = read('src/components/finance/PaymentReferencesPanel.tsx');
  assert.match(panel, /import \{ JalaliDatePicker \} from '@\/components\/ui\/JalaliDatePicker'/);
  assert.match(panel, /<JalaliDatePicker[\s\S]*?label="از تاریخ"/);
  assert.match(panel, /<JalaliDatePicker[\s\S]*?label="تا تاریخ"/);
  // هیچ فیلد تاریخ بومی مرورگر باقی نمانده است.
  assert.doesNotMatch(panel, /type="date"/);
  // قرارداد API دست‌نخورده: همان `from`/`to` رشته‌ای به سرور می‌رود.
  assert.match(panel, /from: draft\.from \|\| undefined/);
  assert.match(panel, /to: draft\.to \|\| undefined/);
  // محاسبهٔ محلی تاریخ در این فایل ممنوع است (تست بستهٔ ۵ هم همین را می‌خواهد).
  assert.doesNotMatch(panel, /Date\.parse|new Date\(/);
});

test('JD-15: انتخابگر هیچ تبدیل تاریخی از خودش ندارد و از کتابخانهٔ مرکزی می‌خواند', () => {
  const picker = read('src/components/ui/JalaliDatePicker.tsx');
  assert.match(picker, /from '@\/lib\/jalali'/);
  assert.match(picker, /from '@\/lib\/jalali-input\.mjs'/);
  // تبدیل دستی یا خواندن روز هفته از تقویم مرورگر ممنوع است.
  assert.doesNotMatch(picker, /getDay\(/);
  assert.doesNotMatch(picker, /getMonth\(/);
  assert.doesNotMatch(picker, /new Date\(\s*value/);
  // مقدار API فقط از تابع مرکزی ساخته می‌شود.
  assert.match(picker, /isoDateFromJalali\(/);
});

test('JD-16: RTL، کاهش حرکت و چیدمان موبایل در CSS رعایت شده است', () => {
  const css = read('src/styles/date-picker.css');
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /@media \(max-width: 640px\)/);
  // هیچ جهت اجباری چپ‌به‌راست در تقویم نیست.
  assert.doesNotMatch(css, /direction:\s*ltr/);
  // جای‌گذاری پنل مهار شده است تا از عرض صفحه فراتر نرود.
  assert.match(css, /max-width: calc\(100vw/);
  // لایهٔ پاپ‌اور از توکن می‌آید، نه عدد خام.
  assert.match(css, /z-index: var\(--z-popover\)/);
  // حتی اگر ماشه پایین‌تر از کادر دید باشد، پنل مهار می‌شود.
  const picker = read('src/components/ui/JalaliDatePicker.tsx');
  assert.match(picker, /Math\.min\(top, maxTop\)/);
});

test('JD-17: کتابخانهٔ تاریخ یک منبع واحد دارد و منطق دو جا نوشته نشده است', () => {
  const typed = read('src/lib/jalali.ts');
  const core = read('src/lib/jalali-core.mjs');
  // سطح تایپ‌دار فقط باز‌صادر می‌کند.
  assert.match(typed, /from '\.\/jalali-core\.mjs'/);
  assert.doesNotMatch(typed, /function jalCal/);
  // منطق واقعی در ماژول خالص است.
  assert.match(core, /export function jalCal/);
  assert.match(core, /export function jalaliMonthMatrix/);
  assert.match(core, /export function jalaliWeekdayOf/);
});

/* ────────────────── فاز ۱۲٫۶۶ — مهاجرت مانده افتتاحیه ────────────────── */

test('JD-18: مانده افتتاحیه از انتخابگر مرکزی استفاده می‌کند و قرارداد تاریخ حفظ می‌شود', () => {
  const src = read('src/components/finance/OpeningBalanceDialog.tsx');
  // فقط کامپوننت موجود؛ هیچ پیاده‌سازی موازی و هیچ ورودی بومی تاریخ.
  assert.match(src, /from '@\/components\/ui\/JalaliDatePicker'/);
  assert.doesNotMatch(src, /type="date"/);
  assert.doesNotMatch(src, /id="ob-year"/);
  assert.doesNotMatch(src, /id="ob-month"/);
  assert.doesNotMatch(src, /id="ob-day"/);
  // الزام فیلد حفظ شده است.
  assert.match(src, /clearable=\{false\}/);
  assert.match(src, /id="ob-effective-date"/);
  // تبدیل تقویمی فقط از مسیر مرکزی است؛ محاسبهٔ دستی حذف شد.
  assert.doesNotMatch(src, /toGregorian\(/);
  assert.doesNotMatch(src, /getUTCFullYear\(\)\s*-\s*621/);
  assert.match(src, /isoDateFromJalali\(/);
  // قرارداد API و مسیر «بدون مانده» تغییری نکردهاند.
  assert.match(src, /noOpeningBalance: true/);
  assert.match(src, /effectiveDate,/);
});

/* ───────────── فاز ۱۲٫۶۶ — گزارش‌های مدیر ───────────── */

test('JD-19: بازهٔ تحلیل مالی از انتخابگر مرکزی استفاده می‌کند و قرارداد API حفظ می‌شود', () => {
  const src = read('src/components/finance/FinanceAnalytics.tsx');
  assert.match(src, /import \{ JalaliDatePicker \} from '@\/components\/ui\/JalaliDatePicker'/);
  assert.match(src, /<JalaliDatePicker[\s\S]*?label="از تاریخ"/);
  assert.match(src, /<JalaliDatePicker[\s\S]*?label="تا تاریخ"/);
  // هیچ فیلد بومی و هیچ تبدیل تقویمی موازی در کامپوننت باقی نمانده است.
  assert.doesNotMatch(src, /type="date"/);
  assert.doesNotMatch(src, /toJalali\(|toGregorian\(|tehranDayBoundaryIso/);
  // مهار بازه همان الگوی پنل مراجع است؛ مقادیر هنگام جابه‌جایی scope پاک نمی‌شوند.
  assert.match(src, /max=\{to \|\| null\}/);
  assert.match(src, /min=\{from \|\| null\}/);
  assert.match(src, /from && to && from > to/);
  assert.doesNotMatch(src, /setFrom\(''\)|setTo\(''\)/);
  // قرارداد API (فاز ۱۲٫۶۶ بستهٔ ۶): فقط روز تقویمی تهران فرستاده می‌شود؛
  // ساخت `T00:00:00Z` در فرانت ممنوع است چون مرز روز را به UTC می‌برد.
  assert.doesNotMatch(src, /T00:00:00\.000Z/);
  assert.doesNotMatch(src, /T23:59:59\.999Z/);
  assert.match(src, /scope === 'range' && from && to[\s\S]*?\{ metric, from, to \}/);
  assert.match(src, /isoDateFromJalali\(\{ jy: year, jm: 1, jd: 1 \}\)/);
  assert.match(src, /jalaliMonthLength\(year, 12\)/);
  assert.match(src, /reportAnalytics\(/);
});
