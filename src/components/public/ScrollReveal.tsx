'use client';

/**
 * فاز ۱۲٫۶۵-۱۳/۱۵/۱۶ — ورود تدریجی بخش‌های صفحات عمومی.
 *
 * ⚠️ قواعد سخت (از ضمیمهٔ مالک):
 *  ۱. محتوا بدون JavaScript هم دیده می‌شود: حالت مخفی فقط وقتی فعال است که
 *     کلاس `has-reveal` روی `<html>` باشد و آن کلاس تنها با اجرای اسکریپت
 *     افزوده می‌شود. اگر باندل اجرا نشود، اسکریپت اولیه پس از ۲٫۵ ثانیه کلاس
 *     را برمی‌دارد تا هیچ محتوایی برای همیشه پنهان نماند.
 *  ۲. اجرای یک‌باره: هر عنصر پس از نخستین نمایش `data-reveal="in"` می‌گیرد،
 *     از Observer حذف می‌شود و هرگز دوباره مخفی نمی‌شود (حتی با Re-render یا
 *     دادهٔ Realtime).
 *  ۳. ورود مستقیم/Anchor/Scroll Restoration: هر عنصری که در لحظهٔ فعال‌سازی
 *     بالاتر از لبهٔ دید است — یا مقصد Hash است — بدون انیمیشن و بی‌درنگ
 *     نمایش داده می‌شود. منتظر رویداد Scroll نمی‌مانیم.
 *  ۴. `prefers-reduced-motion`: همه‌چیز بی‌درنگ و بدون حرکت.
 */

import { useEffect } from 'react';

declare global {
  interface Window {
    __arasanadRevealReady?: boolean;
  }
}

export function ScrollReveal() {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('has-reveal');
    window.__arasanadRevealReady = true;

    const items = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (items.length === 0) return undefined;

    const reveal = (element: HTMLElement) => {
      if (element.dataset.revealed === 'true') return;
      element.dataset.revealed = 'true';
    };

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      items.forEach(reveal);
      return undefined;
    }

    // عناصر داخل دید یا بالاتر از آن، بدون انیمیشن دیده می‌شوند.
    const pending: HTMLElement[] = [];
    const viewport = window.innerHeight || 0;
    for (const element of items) {
      const rect = element.getBoundingClientRect();
      if (rect.top < viewport * 0.94) reveal(element);
      else pending.push(element);
    }

    let observer: IntersectionObserver | null = null;
    if (pending.length > 0) {
      observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          reveal(entry.target as HTMLElement);
          observer?.unobserve(entry.target);
        }
      }, { rootMargin: '0px 0px -6% 0px', threshold: 0.12 });
      pending.forEach((element) => observer?.observe(element));
    }

    /**
     * مقصد Hash و همهٔ بخش‌های بالاتر از آن باید فوراً دیده شوند؛ چه با
     * ورود مستقیم، چه با Back/Forward، چه با Scroll Restoration مرورگر.
     */
    const revealUpTo = () => {
      const id = window.location.hash.replace('#', '');
      if (!id) return;
      const target = document.getElementById(id);
      if (!target) return;
      const targetTop = target.getBoundingClientRect().top + window.scrollY;
      for (const element of items) {
        const top = element.getBoundingClientRect().top + window.scrollY;
        if (top <= targetTop + 8) reveal(element);
      }
    };

    // مرورگر ممکن است پرش به Anchor را پس از نخستین چیدمان انجام دهد.
    const raf = window.requestAnimationFrame(revealUpTo);
    const timer = window.setTimeout(revealUpTo, 120);
    window.addEventListener('hashchange', revealUpTo);
    window.addEventListener('popstate', revealUpTo);

    return () => {
      observer?.disconnect();
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener('hashchange', revealUpTo);
      window.removeEventListener('popstate', revealUpTo);
    };
  }, []);

  return null;
}

/**
 * اسکریپت پیش از رنگ‌آمیزی: کلاس `has-reveal` را می‌گذارد و اگر باندل اصلی
 * هرگز اجرا نشد، آن را برمی‌دارد تا محتوا برای همیشه پنهان نماند.
 */
export const REVEAL_INIT_SCRIPT = `
(function(){
  var d=document.documentElement;
  d.classList.add('has-reveal');
  var restore=function(){ if(!window.__arasanadRevealReady){ d.classList.remove('has-reveal'); } };
  window.addEventListener('error', restore);
  setTimeout(restore, 2500);
})();
`;
