'use client';

import { useEffect, useState } from 'react';
import {
  formatDateFull,
  formatDateOnly,
  formatDateShort,
  formatRelative,
  UI_RELATIVE_WINDOW_DAYS,
} from '@/lib/datetime';
import { Tooltip } from './Tooltip';
import { serverNow } from '@/lib/connectivity/index.mjs';
import { useServerTime } from '@/lib/connectivity/useConnectivity';

export type DateVariant = 'short' | 'full' | 'date' | 'relative';

export interface JalaliDateProps {
  /** ISO UTC (مثلاً 2026-11-09T11:30:45.123Z) */
  value: string | Date;
  variant?: DateVariant;
  /** نمایش تاریخ کامل شمسی در تولتیپ (پیش‌فرض: بله) */
  withTooltip?: boolean;
  className?: string;
}

/** ISO امن برای `dateTime`؛ ورودی نامعتبر هرگز استثناء پرتاب نمی‌کند. */
function safeIso(value: string | Date): string | undefined {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function render(value: string | Date, variant: DateVariant, now?: Date): string {
  switch (variant) {
    case 'full':
      return formatDateFull(value);
    case 'date':
      return formatDateOnly(value);
    case 'relative':
      return formatRelative(value, now);
    default:
      return formatDateShort(value);
  }
}

/**
 * نمایش تاریخ شمسی.
 * ⚠️ ورودی همیشه UTC است؛ تبدیل به شمسی و منطقهٔ تهران همین‌جا انجام می‌شود.
 * ⚠️ Batch 13: حالت `relative` استاندارد نمایش عادی است و به `RelativeTime`
 *    (زنده + تولتیپ دقیق پینشده) واگذار می‌شود؛ `full`/`date`/`short` فقط برای
 *    بخشهاییاند که ماهیت عملکردیشان نمایش دائم تاریخ دقیق میطلبد
 *    (تاریخ مؤثر دفترکل، نسخهٔ نرخ، فیلدهای انتخاب تاریخ).
 */
export function JalaliDate({
  value,
  variant = 'short',
  withTooltip = true,
  className,
}: JalaliDateProps) {
  if (variant === 'relative') return <RelativeTime value={value} className={className} />;

  const text = render(value, variant);
  const iso = safeIso(value);

  const node = (
    <time dateTime={iso} className={className} suppressHydrationWarning>
      {text}
    </time>
  );

  if (!withTooltip) return node;
  return <Tooltip label={formatDateFull(value)}>{node}</Tooltip>;
}

/**
 * زمان نسبی زنده — هر دقیقه یک بار به‌روز می‌شود.
 * ⚠️ «اکنون» فقط از کتابخانهٔ اتصال (ساعت سرور معتبر) می‌آید؛
 *    بدون `new Date()` مستقیم، بدون رندر سنگین و بدون اختلال Hydration.
 */
export function RelativeTime({
  value,
  className,
  windowDays,
}: {
  value: string | Date;
  className?: string;
  windowDays?: number;
}) {
  const clock = useServerTime();
  const [now, setNow] = useState<Date>(() => serverNow());

  useEffect(() => {
    const id = setInterval(() => setNow(serverNow()), 60_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    setNow(serverNow());
  }, [clock.phase, clock.syncedAt]);

  const iso = safeIso(value);

  // پیش‌فرض رابط کاربری پنجرهٔ بلند است تا «۲ ماه پیش» و «۳ سال پیش» هم
  // نسبی نمایش داده شوند؛ تولتیپ همیشه تاریخ دقیق شمسی با ساعت را می‌دهد.
  return (
    <Tooltip label={formatDateFull(value)} pinnable>
      <time dateTime={iso} className={className} suppressHydrationWarning>
        {formatRelative(value, now, { windowDays: windowDays ?? UI_RELATIVE_WINDOW_DAYS })}
      </time>
    </Tooltip>
  );
}
