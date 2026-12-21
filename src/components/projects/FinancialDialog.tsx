'use client';

/**
 * فاز ۱۲٫۴۹ — پوستهٔ مشترک پنجره‌های مالی.
 *
 * ریشهٔ مشکل ارتفاع: `.pad-dialog` هیچ سقف ارتفاعی و چیدمان انعطاف‌پذیری نداشت؛
 * محتوای بلند از کادر بیرون می‌زد و دکمه‌های پایین از دید خارج می‌شدند. این
 * پوسته سه ناحیهٔ مستقل می‌سازد:
 *
 *   سربرگ ثابت  →  بدنهٔ اسکرول‌شو  →  فوتر ثابت با دکمه‌ها
 *
 * ارتفاع از `100dvh` (viewport پویا، سازگار با نوار آدرس موبایل و کیبورد
 * مجازی) گرفته می‌شود، نه از `100vh`. اسکرول صفحهٔ پشت هم قفل می‌شود.
 */

import { useEffect, useId, type ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';

/* ── قفل اسکرول با شمارنده: چند پنجرهٔ هم‌زمان یکدیگر را باز نمی‌کنند ── */
let scrollLocks = 0;
let savedOverflow = '';

function useBodyScrollLock(): void {
  useEffect(() => {
    if (scrollLocks === 0) {
      savedOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    scrollLocks += 1;
    return () => {
      scrollLocks = Math.max(0, scrollLocks - 1);
      if (scrollLocks === 0) document.body.style.overflow = savedOverflow;
    };
  }, []);
}

export interface FinancialDialogProps {
  title: string;
  /** خط دوم سربرگ (کد/نام سفارش). */
  subtitle?: ReactNode;
  onClose: () => void;
  /** بستن با کلیک بیرون؛ وقتی پنجرهٔ تو‌در‌تو باز است خاموش می‌شود. */
  dismissible?: boolean;
  /** دکمه‌های تصمیم؛ همیشه پایین و قابل مشاهده. */
  footer: ReactNode;
  /** لینک پایین فوتر (اختیاری). */
  footerLink?: ReactNode;
  children: ReactNode;
}

export function FinancialDialog({
  title,
  subtitle,
  onClose,
  dismissible = true,
  footer,
  footerLink,
  children,
}: FinancialDialogProps) {
  useBodyScrollLock();
  const titleId = useId();

  return (
    <div
      className="fin-backdrop"
      role="presentation"
      onMouseDown={() => {
        if (dismissible) onClose();
      }}
    >
      <div
        className="fin-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="fin-dialog__head">
          <div className="fin-dialog__titles">
            <h2 id={titleId}>{title}</h2>
            {subtitle ? <p className="fin-dialog__subtitle">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            className="fin-dialog__close"
            onClick={onClose}
            aria-label="بستن"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        <div className="fin-dialog__body">{children}</div>

        <div className="fin-dialog__footer">
          {footer}
          {footerLink}
        </div>
      </div>
    </div>
  );
}

/**
 * بخش جمع‌شوندهٔ «جزئیات بیشتر». محتوای آن همیشه رندر می‌ماند (فقط پنهان
 * می‌شود) تا مقادیر وارد‌شده با باز/بسته کردن از دست نروند. فیلدهای اصلی و
 * مبلغ قابل ورود هرگز داخل این بخش قرار نمی‌گیرند.
 */
export function DialogDetails({
  summary,
  children,
  open = false,
}: {
  summary: string;
  children: ReactNode;
  open?: boolean;
}) {
  return (
    <details className="fin-details" open={open}>
      <summary className="fin-details__summary">{summary}</summary>
      <div className="fin-details__body">{children}</div>
    </details>
  );
}
