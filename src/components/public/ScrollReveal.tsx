'use client';

/**
 * فاز ۱۲٫۶۵-۱۳/۱۵/۱۶ — ورود تدریجی بخش‌های صفحات عمومی.
 *
 * ⚠️ مدل «مسلح‌سازی» (armed) — جایگزین نگهبان قبلی با تایمر:
 *    حالت مخفی CSS فقط وقتی اعمال می‌شود که `<html>` کلاس `reveal-armed` داشته
 *    باشد، و آن کلاس را همین کامپوننت **در همان لحظه‌ای که Observer آماده است**
 *    اضافه می‌کند. نتیجه:
 *      • بدون JavaScript هیچ کلاسی اضافه نمی‌شود ⇒ هیچ محتوایی پنهان نیست.
 *      • اگر باندل دیر اجرا شود، تا آن لحظه محتوا دیده می‌شود (بدون تایمر و
 *        بدون خطر «پنهان‌ماندن دائمی»).
 *      • عناصری که در لحظهٔ مسلح‌سازی داخل دید هستند، پیش از افزودن کلاس
 *        علامت می‌خورند تا هیچ فریم پنهانی رخ ندهد.
 *
 * ⚠️ قواعد دیگر:
 *  ۱. اجرای یک‌باره: هر عنصر `data-revealed="true"` می‌گیرد، از Observer حذف
 *     می‌شود و هرگز دوباره مخفی نمی‌شود.
 *  ۲. پرش ناگهانی نوار Scroll یا ورود مستقیم به Anchor: هر عنصری که از دید
 *     عبور کرده باشد بی‌درنگ آشکار می‌شود؛ منتظر رویداد ورود نمی‌مانیم.
 *  ۳. `prefers-reduced-motion`: همه‌چیز بی‌درنگ و بدون حرکت.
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
    const items = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (items.length === 0) return undefined;

    const reveal = (element: HTMLElement) => {
      if (element.dataset.revealed === 'true') return;
      element.dataset.revealed = 'true';
    };

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      items.forEach(reveal);
      // در کاهش حرکت، کلاس مسلح‌سازی لازم نیست؛ CSS هم چیزی را پنهان نمی‌کند.
      return undefined;
    }

    const viewport = window.innerHeight || 0;
    const pending: HTMLElement[] = [];
    for (const element of items) {
      const rect = element.getBoundingClientRect();
      // داخل دید یا بالاتر از آن ⇒ بدون انیمیشن و پیش از مسلح‌سازی.
      if (rect.top < viewport * 0.94) reveal(element);
      else pending.push(element);
    }

    // مسلح‌سازی در همان تیک، پس از علامت‌زدن عناصر داخل دید (بدون فریم پنهان).
    root.classList.add('reveal-armed');
    window.__arasanadRevealReady = true;

    const observer = pending.length > 0
      ? new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          reveal(entry.target as HTMLElement);
          observer?.unobserve(entry.target);
        }
      }, { rootMargin: '0px 0px -6% 0px', threshold: 0.12 })
      : null;
    pending.forEach((element) => observer?.observe(element));

    /**
     * نگهبان پرش: با هر Scroll یا تغییر اندازه بررسی می‌کنیم آیا عنصری از دید
     * عبور کرده است. این کار پرش نوار Scroll، Back/Forward و Scroll Restoration
     * را هم پوشش می‌دهد. فقط تا وقتی عنصر معلقی باقی است اجرا می‌شود.
     */
    let frame = 0;
    const detachScroll = () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame !== 0) window.cancelAnimationFrame(frame);
    };
    const sweep = () => {
      frame = 0;
      for (let index = pending.length - 1; index >= 0; index -= 1) {
        const element = pending[index];
        if (!element) continue;
        if (element.dataset.revealed === 'true') { pending.splice(index, 1); continue; }
        const rect = element.getBoundingClientRect();
        if (rect.top < (window.innerHeight || 0) * 0.94) {
          reveal(element);
          observer?.unobserve(element);
          pending.splice(index, 1);
        }
      }
      if (pending.length === 0) detachScroll();
    };
    function onScroll() {
      if (frame !== 0) return;
      frame = window.requestAnimationFrame(sweep);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    /** مقصد Hash و همهٔ بخش‌های بالاتر از آن باید فوراً دیده شوند. */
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
    const raf = window.requestAnimationFrame(revealUpTo);
    const timer = window.setTimeout(revealUpTo, 120);
    window.addEventListener('hashchange', revealUpTo);
    window.addEventListener('popstate', revealUpTo);

    return () => {
      observer?.disconnect();
      detachScroll();
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener('hashchange', revealUpTo);
      window.removeEventListener('popstate', revealUpTo);
    };
  }, []);

  return null;
}
