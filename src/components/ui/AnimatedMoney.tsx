'use client';

/**
 * فاز ۱۲٫۶۵-۱۱ — شمارندهٔ انیمیشنی مبلغ.
 *
 * ⚠️ قواعد:
 *  ۱. عدد از مقدار فعلی به مقدار جدید حرکت می‌کند، با Easing طبیعی (نه خطی).
 *  ۲. مدت انیمیشن متناسب با بزرگی اختلاف است و همیشه کران دارد (۵۰۰–۸۰۰ms).
 *  ۳. اگر مقدار تازه پیش از پایان انیمیشن برسد، انیمیشن قبلی لغو و از مقدار
 *     *فعلی نمایش‌داده‌شده* به مقدار تازه ادامه می‌یابد؛ دو شمارنده روی هم
 *     اجرا نمی‌شوند.
 *  ۴. برای Screen Reader، عنصر بصری `aria-hidden` است و اعلام نهایی جداگانه
 *     انجام می‌شود؛ ده‌ها اعلان میانی خوانده نمی‌شود.
 *  ۵. با `prefers-reduced-motion` عدد بدون انیمیشن به مقدار تازه می‌رسد.
 *  ۶. واحد پول و جداکنندهٔ هزارگان در تمام فریم‌ها از همان مسیر `Money`
 *     می‌آید تا نمایش یکسان بماند.
 */

import { useEffect, useRef, useState } from 'react';
import { formatAmountFa, formatMoneyFa } from '@/lib/datetime';
import { formatDisplayNumber, toDisplayAmount, useCurrency } from '@/lib/currency';

const MIN_MS = 500;
const MAX_MS = 800;

function durationFor(delta: number): number {
  if (delta <= 0) return MIN_MS;
  // فاز ۱۲٫۶۸ — حرکت نرم و قابل مشاهده، بدون کشیدهشدن در اختلافهای بزرگ.
  const scaled = MIN_MS + Math.log10(delta + 1) * 40;
  return Math.round(Math.min(MAX_MS, Math.max(MIN_MS, scaled)));
}

/** Ease-In-Out مکعبی: شروع و پایان نرم، میانهٔ پرجنبوجوشتر. */
function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2;
}

export interface AnimatedMoneyProps {
  value: number;
  withUnit?: boolean;
  className?: string;
  /** فقط در نخستین mount: ظهور ملایم Fade+Rise به‌جای شمارش از صفر. */
  appear?: boolean;
}

export function AnimatedMoney({ value, withUnit = true, className, appear = false }: AnimatedMoneyProps) {
  const currency = useCurrency();
  const unit = currency.display;
  const isBase = !unit || unit.isBase;

  const [display, setDisplay] = useState(value);
  const frameRef = useRef<number | null>(null);
  const shownRef = useRef(value);

  useEffect(() => {
    const reduced = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }

    const from = shownRef.current;
    const to = Number.isFinite(value) ? Math.round(value) : 0;

    if (reduced || from === to) {
      shownRef.current = to;
      setDisplay(to);
      return undefined;
    }

    const duration = durationFor(Math.abs(to - from));
    const startedAt = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration);
      const next = Math.round(from + (to - from) * easeInOutCubic(progress));
      shownRef.current = next;
      setDisplay(next);
      if (progress < 1) {
        frameRef.current = requestAnimationFrame(step);
      } else {
        frameRef.current = null;
        shownRef.current = to;
        setDisplay(to);
      }
    };

    frameRef.current = requestAnimationFrame(step);
    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
  }, [value]);

  let text: string;
  if (isBase) {
    text = withUnit ? formatMoneyFa(display) : formatAmountFa(display);
  } else {
    const shown = formatDisplayNumber(toDisplayAmount(display, unit), unit.decimals);
    text = withUnit ? `${shown} ${unit.symbol ?? unit.name}` : shown;
  }

  return (
    <span className={['tabular', appear ? 'pc-money--appear' : '', className].filter(Boolean).join(' ')} aria-hidden="true">
      {text}
    </span>
  );
}
