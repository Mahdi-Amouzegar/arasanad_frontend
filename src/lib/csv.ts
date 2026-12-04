/**
 * خروجی CSV سبک برای گزارش‌های مالی (فاز ۱۲٫۵۳ زیرفاز ۱۱).
 *
 * ⚠️ این ماژول هیچ محاسبهٔ مالی انجام نمی‌دهد؛ فقط ردیف‌هایی را که سرور
 *    محاسبه کرده به متن تبدیل می‌کند. اعداد با رقم لاتین و بدون جداکنندهٔ
 *    هزارگان نوشته می‌شوند تا Excel بتواند مستقیم جمع بزند.
 */

export interface CsvColumn<T> {
  header: string;
  value: (row: T) => string | number;
}

function escapeCell(input: string | number): string {
  const text = String(input ?? '');
  if (/[",\n\r]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

/** ساخت متن CSV با BOM تا Excel فارسی را درست باز کند. */
export function toCsv<T>(rows: T[], columns: Array<CsvColumn<T>>): string {
  const header = columns.map((column) => escapeCell(column.header)).join(',');
  const body = rows.map((row) =>
    columns.map((column) => escapeCell(column.value(row))).join(','),
  );
  return `\uFEFF${[header, ...body].join('\r\n')}\r\n`;
}

/** دانلود متن آماده در مرورگر. نام فایل لاتین است تا در همهٔ سیستم‌ها سالم بماند. */
export function downloadCsv(filename: string, csv: string): void {
  if (typeof window === 'undefined') return;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** تاریخ شمسی کوتاه برای ستون‌های CSV (همان قالب نمایش سایت). */
export function csvDate(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('fa-IR-u-nu-latn', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}
