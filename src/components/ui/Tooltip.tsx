'use client';

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface TooltipProps {
  /** متن راهنما — برای تاریخ نسبی، تاریخ و زمان دقیق همان رکورد */
  label: string;
  children: ReactNode;
  /** پینشدن با کلیک/لمس (پیش‌فرض و رفتار استاندارد تمام تولتیپها) */
  pinnable?: boolean;
}

/**
 * Batch 13 / B13-04.02 — مرجع واحد رفتار Tooltip (هم تاریخ‌ها، هم سایر راهنماها).
 *
 * رفتار مصوب:
 *  • دسکتاپ: Hover/Focus نمایش، خروج نشانگر محو (مگر پینشده).
 *  • لمسی: کلیک/لمس پین می‌کند؛ تا لمس داخل یا خارج تولتیپ باز می‌ماند (بدون محو خودکار).
 *  • Escape می‌بندد؛ با بازشدن تولتیپ دیگری، تولتیپ قبلی بسته می‌شود.
 *  • موقعیت نسبت به viewport مهار می‌شود (لبهها / بریدهشدن) و در صورت کمبود فضا
 *    به بالای عنصر flip می‌کند؛ در اسکرول، تغییر اندازه، Modal و Drawer به‌روز می‌ماند.
 *  • `popover="manual"` لایهٔ بالای مرورگر ⇒ بالاتر از Dialogها، جدول‌ها و Drawerها.
 *
 * ⚠️ فقط یک پیاده‌سازی مشترک؛ هیچ کامپوننتی نباید تولتیپ اختصاصی بسازد.
 */

/** هماهنگی سراسری «فقط یک تولتیپ باز» — بدون Context و بدون رندر اضافی. */
let closeActiveTooltip: (() => void) | null = null;

type Position = { top: number; right: number; placement: 'below' | 'above' };
const EDGE = 8;

export function Tooltip({ label, children, pinnable = true }: TooltipProps) {
  const id = useId();
  const anchorRef = useRef<HTMLSpanElement>(null);
  const tooltipRef = useRef<HTMLSpanElement>(null);
  const [position, setPosition] = useState<Position | null>(null);
  const [pinned, setPinned] = useState(false);

  const close = useCallback(() => {
    setPinned(false);
    setPosition(null);
    if (closeActiveTooltip === close) closeActiveTooltip = null;
  }, []);

  /** محاسبهٔ موقعیت مهارشده؛ بعد از رندر تولتیپ دوباره اجرا می‌شود تا اندازهٔ واقعی معلوم شود. */
  const place = useCallback(() => {
    const el = anchorRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const tip = tooltipRef.current;
    const width = tip?.offsetWidth ?? 240;
    const height = tip?.offsetHeight ?? 40;
    const maxRight = Math.max(EDGE, window.innerWidth - width - EDGE);
    const right = Math.min(maxRight, Math.max(EDGE, window.innerWidth - rect.right));
    let placement: Position['placement'] = 'below';
    let top = rect.bottom + EDGE;
    if (top + height > window.innerHeight - EDGE) {
      const above = rect.top - height - EDGE;
      if (above >= EDGE) { top = above; placement = 'above'; }
      else top = Math.max(EDGE, window.innerHeight - height - EDGE);
    }
    setPosition((prev) => (
      prev && prev.top === top && prev.right === right && prev.placement === placement
        ? prev
        : { top, right, placement }
    ));
  }, []);

  const show = useCallback(() => {
    place();
  }, [place]);

  const hide = useCallback(() => {
    if (!pinned) setPosition(null);
  }, [pinned]);

  const togglePin = useCallback(() => {
    if (!pinnable) return;
    if (pinned) { close(); return; }
    if (closeActiveTooltip && closeActiveTooltip !== close) closeActiveTooltip();
    closeActiveTooltip = close;
    setPinned(true);
    place();
  }, [pinnable, pinned, close, place]);

  const onKeyDown = (event: KeyboardEvent<HTMLSpanElement>) => {
    if (!pinnable || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    togglePin();
  };

  // لایهٔ بالای مرورگر: تولتیپ زیر Dialog/Drawer نمی‌رود.
  useEffect(() => {
    if (!position) return undefined;
    const el = tooltipRef.current as (HTMLSpanElement & {
      showPopover?: () => void;
      hidePopover?: () => void;
      matches?: (selector: string) => boolean;
    }) | null;
    if (!el) return undefined;
    if (typeof el.showPopover === 'function' && !el.matches?.(':popover-open')) el.showPopover();
    place(); // اندازهٔ واقعی اکنون در دسترس است
    return () => {
      if (typeof el.hidePopover === 'function' && el.matches?.(':popover-open')) el.hidePopover();
    };
  }, [position, place]);

  // بستن با لمس داخل/خارج، Escape و به‌روزرسانی در اسکرول/تغییر اندازهٔ لایه‌های تعاملی.
  useEffect(() => {
    if (!pinned) return undefined;
    const closeOnPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (anchorRef.current?.contains(target)) return;
      close(); // داخل تولتیپ و خارج آن، هر دو می‌بندند
    };
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') { event.stopPropagation(); close(); }
    };
    const reposition = () => place();
    document.addEventListener('pointerdown', closeOnPointer, true);
    document.addEventListener('keydown', closeOnEscape, true);
    window.addEventListener('resize', reposition, { passive: true });
    window.addEventListener('scroll', reposition, { passive: true, capture: true });
    return () => {
      document.removeEventListener('pointerdown', closeOnPointer, true);
      document.removeEventListener('keydown', closeOnEscape, true);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [pinned, close, place]);

  useEffect(() => () => { if (closeActiveTooltip === close) closeActiveTooltip = null; }, [close]);

  return (
    <span
      ref={anchorRef}
      className="tooltip-anchor"
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      onClick={togglePin}
      onKeyDown={onKeyDown}
      role={pinnable ? 'button' : undefined}
      tabIndex={pinnable ? 0 : undefined}
      aria-expanded={pinnable ? Boolean(position) : undefined}
      aria-describedby={position ? id : undefined}
      aria-haspopup={pinnable ? 'dialog' : undefined}
    >
      {children}
      {position
        ? createPortal(
            <span
              ref={tooltipRef}
              role="tooltip"
              id={id}
              className="tooltip"
              data-placement={position.placement}
              popover="manual"
              style={{ top: position.top, right: position.right }}
            >
              {label}
            </span>,
            document.body,
          )
        : null}
    </span>
  );
}
