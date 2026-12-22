/**
 * Batch 12 — الگوریتم خالص چیدمان متوازن کارت‌ها (قابل تست بدون React/DOM).
 *
 * قاعدهٔ مرکزی Design System: ردیف‌ها تا حد امکان متوازن، ردیف آخر وسطچین،
 * فاصلهٔ دو طرف متقارن. تابعها هیچ وابسته‌ای به مرورگر ندارند تا هم در SSR
 * و هم در تست‌های واحد یکسان رفتار کنند.
 */

/** آرایهٔ تعداد کارت‌های هر ردیف؛ اختلاف طول ردیف‌ها حداکثر ۱ است. */
export function balancedRows(count, columns) {
  const n = Math.max(0, Math.floor(count));
  const c = Math.max(1, Math.floor(columns));
  if (n === 0) return [];
  const rows = Math.ceil(n / c);
  const base = Math.floor(n / rows);
  const extra = n - base * rows;
  return Array.from({ length: rows }, (_, index) => base + (index < extra ? 1 : 0));
}

/** تعداد ستون‌های مجاز بر اساس عرض نگهدارنده (نه عرض صفحه). */
export function columnsForWidth(width, minColumnWidth, maxColumns, gap = 16) {
  if (!Number.isFinite(width) || width <= 0) return 1;
  const min = Math.max(1, minColumnWidth);
  const cap = Math.max(1, maxColumns);
  const fit = Math.floor((width + gap) / (min + gap));
  return Math.min(cap, Math.max(1, fit));
}
