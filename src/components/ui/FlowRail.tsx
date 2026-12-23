'use client';

import { useEffect, useState } from 'react';
import { Icon } from './Icon';
import { formatCountFa } from '@/lib/number-format.mjs';
import { cx } from '@/lib/cx';

/**
 * Batch 13 / B13-07.01 — ناوبری جریان (Stepper غیرپنهانکننده).
 *
 * ⚠️ تصمیم ساختاری: برای فرمهای طولانی و صفحات چندبخشی، به‌جای Tab/مراحلی که
 *    بخش‌ها را پنهان می‌کنند (و دسترسی به قابلیتها را دشوارتر می‌نمایند)، از یک
 *    «ریل جریان» چسبان استفاده می‌شود: نمایش ترتیب، پرش سریع و تعیین بخش جاری
 *    بر اساس مشاهدهٔ واقعی scroll. تمام بخش‌ها هم‌زمان در DOM و قابل دسترس‌اند.
 * ⚠️ SSR پایدار است (active فقط در useEffect)، RTL ایمن، و `prefers-reduced-motion`
 *    رفتار اسکرول نرم را خاموش می‌کند.
 */

export interface FlowStep {
  /** شناسهٔ بخش هدف در همان صفحه */
  id: string;
  label: string;
  hint?: string;
}

export function FlowRail({ steps, className }: { steps: ReadonlyArray<FlowStep>; className?: string }) {
  const [active, setActive] = useState<string | null>(null);
  /* کلید پایدار: از ساختهشدن دوبارهٔ Observer با آرایهٔ درون‌خطی جلوگیری می‌کند. */
  const stepKey = steps.map((step) => step.id).join('|');

  useEffect(() => {
    const ids = stepKey.split('|');
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (elements.length === 0) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) setActive(visible[0].target.id);
      },
      { rootMargin: '-10% 0px -70% 0px', threshold: 0 },
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [stepKey]);

  const go = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    setActive(id);
    if (typeof el.focus === 'function') el.focus({ preventScroll: true });
  };

  return (
    <nav className={cx('flow-rail', className)} aria-label="مراحل و بخش‌های صفحه">
      <ol className="flow-rail__list">
        {steps.map((step, index) => {
          const current = active === step.id || (!active && index === 0);
          return (
            <li key={step.id} className="flow-rail__item">
              <button
                type="button"
                className="flow-rail__step"
                data-active={current ? 'true' : 'false'}
                aria-current={current ? 'step' : undefined}
                onClick={() => go(step.id)}
              >
                <span className="flow-rail__num" aria-hidden="true">{formatCountFa(index + 1)}</span>
                <span className="flow-rail__text">
                  <span className="flow-rail__label">{step.label}</span>
                  {step.hint ? <span className="flow-rail__hint">{step.hint}</span> : null}
                </span>
                <Icon semantic="ui.chevronLeft" size={14} aria-hidden />
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
