'use client';

import type { ReactNode } from 'react';
import { Icon } from './Icon';
import { Button } from './Button';
import { Skeleton } from './Skeleton';
import { cx } from '@/lib/cx';

/**
 * Batch 12 / B12-05.03 — مرجع واحد تمام وضعیت‌های رابط کاربری.
 *
 * پوشش: loading · empty · error · success · pending · disabled (و از طریق
 * کلاس‌های استاندارد DS: hover / focus / active / selected).
 *
 * قواعد ثبت‌شده در design.md:
 *  - Empty با Error اشتباه نمی‌شود؛ پیام متناسب همان بخش و اقدام بعدی اختیاری.
 *  - Error جزئیات فنی حساس نشان نمی‌دهد و در صورت امکان Retry می‌دهد؛
 *    داده‌های فرم توسط مصرف‌کننده حفظ می‌شوند (این کامپوننت چیزی reset نمی‌کند).
 *  - Loading از Skeleton همشکل محتوا استفاده می‌کند تا چیدمان نپرد؛
 *    هنگام درخواست طولانی `role="status"` و `aria-busy` اعلام می‌شود.
 *  - کاهش حرکت و توکن‌های مدت در `tokens.css`/`components.css` سراسریاند.
 */

export type StatePanelVariant = 'loading' | 'empty' | 'error' | 'success' | 'pending' | 'disabled';

const VARIANT_ICON = {
  loading: 'ui.loading',
  empty: 'ui.empty',
  error: 'ui.alert',
  success: 'ui.check',
  pending: 'ui.loading',
  disabled: 'ui.info',
} as const;

export interface StatePanelProps {
  variant: StatePanelVariant;
  title: string;
  description?: string;
  /** اقدام بعدی (مثلاً «ثبت سفارش جدید») — فقط در صورت نیاز. */
  action?: ReactNode;
  /** فراخوان تلاش مجدد؛ دکمهٔ «تلاش مجدد» را می‌سازد. */
  onRetry?: () => void;
  /** تعداد خطوط Skeleton متناسب با ساختار واقعی محتوا. */
  skeletonLines?: number;
  compact?: boolean;
  inline?: boolean;
  className?: string;
}

export function StatePanel({
  variant,
  title,
  description,
  action,
  onRetry,
  skeletonLines = 3,
  compact = false,
  inline = false,
  className,
}: StatePanelProps) {
  const loading = variant === 'loading';
  return (
    <div
      className={cx('state-panel', `state-panel--${variant}`, compact && 'state-panel--compact', inline && 'state-panel--inline', className)}
      role={loading ? 'status' : variant === 'error' ? 'alert' : undefined}
      aria-busy={loading || variant === 'pending' || undefined}
      aria-live={loading || variant === 'error' ? 'polite' : undefined}
    >
      <div className="state-panel__icon" aria-hidden="true">
        <Icon semantic={VARIANT_ICON[variant]} size={24} />
      </div>
      <p className="state-panel__title">{title}</p>
      {description ? <p className="state-panel__desc">{description}</p> : null}
      {loading ? (
        <div className="state-panel__skeleton" aria-hidden="true">
          {Array.from({ length: Math.max(1, skeletonLines) }, (_, index) => (
            <Skeleton key={index} height={14} width={index === 0 ? '55%' : index === 1 ? '90%' : '70%'} />
          ))}
        </div>
      ) : null}
      {action || onRetry ? (
        <div className="state-panel__actions">
          {onRetry ? (
            <Button variant="outline" size="sm" onClick={onRetry}>تلاش مجدد</Button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}
