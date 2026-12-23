/**
 * قالب‌بندی اعداد، مبالغ و تاریخ.
 *
 * ⚠️ قواعد قطعی (design.md §11):
 *   - ذخیره‌سازی تاریخ همیشه UTC است؛ تبدیل و قالب‌بندی فقط این‌جا انجام می‌شود.
 *   - نمایش تاریخ به شمسی، با منطقه‌ی زمانی Asia/Tehran.
 *   - اعداد رابط کاربری با رقم فارسی؛ شناسه‌ها و مقادیر فنی با رقم لاتین.
 */

import { toJalali, jalaliMonthName } from './jalali';
import { toFaDigits } from './jalali-input.mjs';
import { nowMs } from './connectivity/index.mjs';
import { formatRelativeTime } from './relative-time.mjs';

export {
  configureRelativeTime,
  DEFAULT_RELATIVE_WINDOW_DAYS,
  UI_RELATIVE_WINDOW_DAYS,
  relativeTimeWindowDays,
  resetRelativeTimeConfig,
} from './relative-time.mjs';

/**
 * تبدیل ارقام لاتین به فارسی.
 * ⚠️ پیاده‌سازی در `jalali-input.mjs` است تا انتخابگر تاریخ هم بدون
 *    دوباره‌کاری همان تبدیل رقم را داشته باشد.
 */
export { toFaDigits, toEnDigits } from './jalali-input.mjs';

/** Batch 13: Formatter مرکزی اعداد نمایشی (همان مرجع واحد برای کل رابط). */
export { formatUserNumber, formatPercentFa, formatCountFa, toNumeric } from './number-format.mjs';

/** جداکننده‌ی هزارگان استاندارد فارسی (U+066C). */
export const FA_THOUSANDS_SEPARATOR = '٬';

/** عدد با جداکننده‌ی هزارگان فارسی و رقم فارسی. */
export function formatNumberFa(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const rounded = Math.round(value);
  const sign = rounded < 0 ? '-' : '';
  const digits = Math.abs(rounded)
    .toLocaleString('en-US')
    .replace(/,/g, FA_THOUSANDS_SEPARATOR);
  return sign + toFaDigits(digits);
}

/** مبلغ به تومان با رقم فارسی و جداکننده‌ی هزارگان. */
export function formatMoneyFa(toman: number): string {
  if (!Number.isFinite(toman)) return '—';
  return `${formatNumberFa(Math.round(toman))} تومان`;
}

/** مبلغ بدون واحد — برای جدول‌ها که سرستون واحد دارد. */
export function formatAmountFa(toman: number): string {
  if (!Number.isFinite(toman)) return '—';
  return formatNumberFa(Math.round(toman));
}

/* ─────────────────────────── تاریخ و ساعت ─────────────────────────── */

const TEHRAN_TZ = 'Asia/Tehran';

export interface TehranParts {
  gy: number;
  gm: number;
  gd: number;
  hour: number;
  minute: number;
  second: number;
}

const partsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TEHRAN_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

/** اجزای تاریخ و ساعت در منطقه‌ی تهران. */
export function tehranParts(input: string | Date): TehranParts | null {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return null;

  const parts = partsFormatter.formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes): number => {
    const found = parts.find((p) => p.type === type);
    return found ? Number(found.value) : 0;
  };

  return {
    gy: pick('year'),
    gm: pick('month'),
    gd: pick('day'),
    hour: pick('hour'),
    minute: pick('minute'),
    second: pick('second'),
  };
}

const pad2 = (n: number): string => (n < 10 ? `0${n}` : String(n));

export interface JalaliDisplay {
  jy: number;
  jm: number;
  jd: number;
  hour: number;
  minute: number;
  second: number;
}

/** تبدیل هر ورودی زمانی به اجزای جلالی در منطقه‌ی تهران. */
export function toJalaliDisplay(input: string | Date): JalaliDisplay | null {
  const p = tehranParts(input);
  if (!p) return null;
  const j = toJalali(p.gy, p.gm, p.gd);
  return { ...j, hour: p.hour, minute: p.minute, second: p.second };
}

/** `۱۴۰۵/۰۸/۱۸ - ۱۵:۳۰` */
export function formatDateShort(input: string | Date): string {
  const d = toJalaliDisplay(input);
  if (!d) return '—';
  return toFaDigits(
    `${d.jy}/${pad2(d.jm)}/${pad2(d.jd)} - ${pad2(d.hour)}:${pad2(d.minute)}`,
  );
}

/** `۱۸ آبان ۱۴۰۵، ساعت ۱۵:۳۰:۴۵` */
export function formatDateFull(input: string | Date): string {
  const d = toJalaliDisplay(input);
  if (!d) return '—';
  return toFaDigits(
    `${d.jd} ${jalaliMonthName(d.jm)} ${d.jy}، ساعت ${pad2(d.hour)}:${pad2(d.minute)}:${pad2(
      d.second,
    )}`,
  );
}

/** فقط ساعت: `۱۵:۳۰` */
export function formatTime(input: string | Date): string {
  const d = toJalaliDisplay(input);
  if (!d) return '—';
  return toFaDigits(`${pad2(d.hour)}:${pad2(d.minute)}`);
}

/** فقط تاریخ بدون ساعت: `۱۴۰۵/۰۸/۱۸` */
export function formatDateOnly(input: string | Date): string {
  const d = toJalaliDisplay(input);
  if (!d) return '—';
  return toFaDigits(`${d.jy}/${pad2(d.jm)}/${pad2(d.jd)}`);
}

export interface RelativeDateOptions {
  /** بازهٔ پیکربندپذیر به روز؛ پیش‌فرض: ۱۰ روز. */
  windowDays?: number;
}

/**
 * زمان نسبی در بازهٔ پیکربندپذیر؛ خارج از بازه، تاریخ دقیق شمسی برگردانده می‌شود.
 * ⚠️ در رابط کاربری باید هر دقیقه به‌روزرسانی شود تا ثابت نماند.
 */
export function formatRelative(
  input: string | Date,
  now: Date = new Date(nowMs()),
  options: RelativeDateOptions = {},
): string {
  return formatRelativeTime(input, {
    now,
    windowDays: options.windowDays,
    formatExact: (value) => formatDateShort(value),
  });
}

/** نمایش تاریخ میلادی برای Tooltip. */
export function formatGregorianIso(input: string | Date): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toISOString().replace('T', ' ').slice(0, 19);
}
