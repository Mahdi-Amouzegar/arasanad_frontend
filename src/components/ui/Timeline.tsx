import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';
import { Tooltip } from './Tooltip';
/**
 * Batch 13: این کامپوننت توسط تست‌ها به‌صورت ایزوله با tsc کامپایل می‌شود و
 * نمی‌تواند به ماژول‌های ESM بیرونی وابسته باشد؛ بنابراین همان ارقام Formatter
 * مرکزی (`number-format.mjs`) این‌جا به‌صورت محلی نگاشته شده‌اند (استثناء فنی مستند).
 */
const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const faCount = (value: number) => String(value).replace(/[0-9]/g, (d) => FA_DIGITS[Number(d)] ?? d);

/**
 * کامپوننت پایه و عمومی نوار زمانی / مراحل.
 *
 * ⚠️ این کامپوننت کاملاً مستقل از سفارش است: فقط آرایه‌ای از مراحل و وضعیت
 *    آن‌ها دریافت می‌کند. هیچ APIای فراخوانی نمی‌کند، وضعیتی را تغییر نمی‌دهد
 *    و نمی‌داند «بیعانه» یا «تسویه» چیست. لایهٔ اختصاصی مصرف‌کننده
 *    (`src/lib/order-workflow.ts`) وضعیت دامنه را به این ساختار تبدیل می‌کند.
 *
 * جهت نمایش از طریق `dir` قابل تنظیم است؛ پیش‌فرض، جهت سند (RTL) است.
 * تمام فاصله‌ها و رنگ‌ها از Design Tokenهای پروژه می‌آیند.
 */

export type TimelineStepStatus =
  | 'completed'
  | 'current'
  | 'upcoming'
  | 'skipped'
  | 'cancelled'
  | 'error'
  | 'disabled';

export interface TimelineStep {
  /** شناسهٔ پایدار — کلید رندر و مقصد کلیک */
  id: string;
  title: string;
  description?: string;
  icon?: ReactNode;
  status: TimelineStepStatus;
  /** متای اختیاری مانند زمان تکمیل */
  meta?: string;
  /** غیرفعال کردن این مرحله بدون تغییر وضعیت آن */
  disabled?: boolean;
  className?: string;
}

export interface TimelineProps {
  steps: TimelineStep[];
  orientation?: 'horizontal' | 'vertical';
  /** rtl | ltr — پیش‌فرض inherit از سند */
  dir?: 'rtl' | 'ltr';
  size?: 'sm' | 'md' | 'lg';
  compact?: boolean;
  /**
   * شیوهٔ نمایش `description` هر مرحله:
   * - tooltip (پیش‌فرض): توضیح فقط در Tooltip همان عنوان نمایش داده می‌شود.
   * - inline: متن دائمی زیر عنوان، فقط برای سازگاری با مصرف‌کنندگان قدیمی.
   * - none: بدون نمایش توضیح.
   */
  descriptionMode?: 'tooltip' | 'inline' | 'none';
  /** @deprecated به جای آن از `descriptionMode` استفاده کنید. */
  showDescriptions?: boolean;
  /** نمایش شمارهٔ مرحله؛ در صورت وجود icon، icon جایگزین می‌شود */
  showNumbers?: boolean;
  showConnectors?: boolean;
  /** مرحلهٔ فعال/منتخب حتی اگر وضعیتش `current` نباشد */
  activeId?: string;
  /** قابلیت کلیک مراحل؛ پیش‌فرض زمانی که onStepClick وجود دارد */
  clickable?: boolean;
  onStepClick?: (step: TimelineStep, index: number) => void;
  /** غیرفعال کردن کل نوار */
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  emptyLabel?: string;
  ariaLabel?: string;
}

function CheckMark() {
  return (
    <svg
      className="timeline__check"
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

/** قابلیت کلیک خالص — جدا از رندر تا قابل تست باشد. */
export function timelineStepClickable(
  step: TimelineStep,
  options: {
    clickable?: boolean;
    hasHandler: boolean;
    disabled?: boolean;
    loading?: boolean;
  },
): boolean {
  if (options.disabled || options.loading || step.disabled) return false;
  if (step.status === 'disabled' || step.status === 'cancelled') return false;
  if (!options.hasHandler) return false;
  return options.clickable !== false;
}

export function Timeline({
  steps,
  orientation = 'horizontal',
  dir,
  size = 'md',
  compact = false,
  descriptionMode,
  showDescriptions,
  showNumbers = true,
  showConnectors = true,
  activeId,
  clickable,
  onStepClick,
  disabled = false,
  loading = false,
  className,
  emptyLabel = 'مرحله‌ای برای نمایش وجود ندارد',
  ariaLabel = 'مراحل فرآیند',
}: TimelineProps) {
  // استاندارد کامپوننت Tooltip است؛ پراپ قدیمی فقط به‌عنوان حالت سازگاری خوانده می‌شود.
  const mode =
    descriptionMode ??
    (showDescriptions === true ? 'inline' : showDescriptions === false ? 'none' : 'tooltip');

  if (loading) {
    return (
      <div
        className={cx('timeline', 'timeline--loading', `timeline--${orientation}`, className)}
        dir={dir}
        aria-busy="true"
        aria-label={ariaLabel}
        role="status"
      >
        {[0, 1, 2, 3].map((n) => (
          <span key={n} className="timeline__skeleton" aria-hidden="true" />
        ))}
      </div>
    );
  }

  if (steps.length === 0) {
    return (
      <p className={cx('timeline__empty', className)} dir={dir} role="status">
        {emptyLabel}
      </p>
    );
  }

  return (
    <ol
      className={cx(
        'timeline',
        `timeline--${orientation}`,
        `timeline--${size}`,
        compact && 'timeline--compact',
        className,
      )}
      dir={dir}
      aria-label={ariaLabel}
      data-disabled={disabled || undefined}
    >
      {steps.map((step, index) => {
        const isActive = step.status === 'current' || step.id === activeId;
        const canClick = timelineStepClickable(step, {
          clickable,
          hasHandler: typeof onStepClick === 'function',
          disabled,
          loading,
        });
        const marker = step.icon ??
          (step.status === 'completed' ? (
            <CheckMark />
          ) : showNumbers ? (
            <span aria-hidden="true">{faCount(index + 1)}</span>
          ) : (
            <span className="timeline__dot" aria-hidden="true" />
          ));
        const commonMarkerProps = {
          className: 'timeline__marker',
          'aria-current': isActive ? ('step' as const) : undefined,
        };

        return (
          <li
            key={step.id}
            className={cx(
              'timeline__step',
              `timeline__step--${step.status}`,
              isActive && 'timeline__step--active',
              canClick && 'timeline__step--clickable',
              step.className,
            )}
          >
            {showConnectors && index < steps.length - 1 ? (
              <span className="timeline__connector" aria-hidden="true" />
            ) : null}
            {canClick ? (
              <button
                {...commonMarkerProps}
                type="button"
                onClick={() => onStepClick?.(step, index)}
                aria-label={`${step.title}${step.description ? ` — ${step.description}` : ''}`}
              >
                {marker}
              </button>
            ) : (
              <span {...commonMarkerProps}>{marker}</span>
            )}
            <span className="timeline__body">
              {mode === 'tooltip' && step.description ? (
                <Tooltip label={step.description}>
                  <span className="timeline__title">{step.title}</span>
                </Tooltip>
              ) : (
                <span className="timeline__title">{step.title}</span>
              )}
              {mode === 'inline' && step.description ? (
                <span className="timeline__description">{step.description}</span>
              ) : null}
              {step.meta ? <span className="timeline__meta">{step.meta}</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export default Timeline;
