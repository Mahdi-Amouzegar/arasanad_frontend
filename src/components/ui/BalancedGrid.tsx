'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { cx } from '@/lib/cx';

/**
 * Batch 12 / B12-05.02 — چیدمان متوازن کارت‌ها (قاعدهٔ مرکزی Design System).
 *
 * مسئله: گرید `auto-fit` با ۵ کارت، چهار کارت در ردیف اول و یک کارت تنها در
 * ابتدای ردیف دوم می‌گذارد؛ در RTL این تکیهدستی به چپ/راست میچسبد و متقارن نیست.
 *
 * راهحل: الگوریتم کنترل‌شده و واکنشگرا
 *   ۱. عرض واقعی نگهدارنده با `ResizeObserver` اندازه‌گیری می‌شود (نه عرض صفحه،
 *      پس وجود سایدبار/Drawer تأثیر درست خودش را می‌گذارد).
 *   ۲. بیشینهٔ تعداد ستون‌های قابل جایگیری از `minColumnWidth` و سقف `maxColumns`
 *      به‌دست می‌آید.
 *   ۳. کارت‌ها طوری بین ردیف‌ها توزیع می‌شوند که اختلاف تعداد ردیف‌ها حداکثر ۱
 *      باشد و ردیف‌های پرتر جلوتر قرار گیرند (۵ کارت → ۳ + ۲).
 *   ۴. ردیف آخر و همهٔ ردیف‌ها با Flex `justify-content:center` وسطچیناند؛
 *      فاصلهٔ دو طرف مجموعه متقارن و مستقل از جهت RTL است.
 *
 * ⚠️ SSR/Static Export: نخستین رندر دقیقاً همان ساختاری است که سرور فرستاده
 *    (گرید `auto-fit` در CSS)؛ اندازه‌گیری فقط در `useEffect` و پس از Hydration
 *    انجام می‌شود، پس هیچ Hydration mismatch و هیچ پرش چیدمانی ایجاد نمی‌کند.
 * ⚠️ همهٔ مقادیر طراحی از توکن‌ها/کلاس‌های DS می‌آیند؛ inline style فقط برای
 *    انتقال کمینهٔ عرض پیکربندیپذیر است.
 */

import { balancedRows, columnsForWidth } from '@/lib/balanced-layout.mjs';

export { balancedRows, columnsForWidth } from '@/lib/balanced-layout.mjs';

export interface BalancedGridProps {
  children: ReactNode;
  /** کمینهٔ عرض هر کارت؛ پیش‌فرض `--grid-card-min` (۱۸۰px). */
  minColumnWidth?: number;
  /** سقف ستون‌ها در یک ردیف؛ پیش‌فرض ۴. */
  maxColumns?: number;
  className?: string;
  /** فاصلهٔ افقی مورداستفاده در محاسبهٔ تعداد ستون‌ها (پیش‌فرض `--sp-4`). */
  gap?: number;
  'aria-label'?: string;
  /** نقش گروهی برای مجموعههای انتخابی (مثلاً `group`). */
  role?: string;
}

export function BalancedGrid({
  children,
  minColumnWidth = 180,
  maxColumns = 4,
  gap = 16,
  className,
  'aria-label': ariaLabel,
  role,
}: BalancedGridProps) {
  const items = Array.isArray(children) ? children.flat() : [children];
  const ref = useRef<HTMLDivElement | null>(null);
  const [columns, setColumns] = useState(0);

  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const width = node.getBoundingClientRect().width;
      setColumns(columnsForWidth(width, minColumnWidth, maxColumns, gap));
    };
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(measure);
    };
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    observer?.observe(node);
    window.addEventListener('resize', schedule, { passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [minColumnWidth, maxColumns, gap]);

  const style = { '--balanced-min': `${minColumnWidth}px` } as CSSProperties;
  const cells = items.map((item, index) => (
    <div className="balanced-grid__cell" key={index}>{item}</div>
  ));

  // پیش از اندازه‌گیری (و در SSR): گرید استاندارد DS، بدون هیچ تغییر ساختاری.
  if (columns === 0) {
    return (
      <div ref={ref} className={cx('balanced-grid', className)} style={style} role={role} aria-label={ariaLabel}>
        {cells}
      </div>
    );
  }

  const rows = balancedRows(cells.length, columns);
  let cursor = 0;
  return (
    <div
      ref={ref}
      className={cx('balanced-grid', className)}
      style={style}
      data-measured="true"
      aria-label={ariaLabel}
      role={role}
    >
      {rows.map((size, rowIndex) => {
        const row = cells.slice(cursor, cursor + size);
        cursor += size;
        return <div className="balanced-grid__row" key={rowIndex}>{row}</div>;
      })}
    </div>
  );
}
