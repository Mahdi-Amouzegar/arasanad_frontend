'use client';

import { useEffect, useState } from 'react';
import { Logo } from './Logo';
import { SiteSidebar } from './SiteSidebar';
import { NotificationCenter } from '@/components/chat/NotificationCenter';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { registerBackDismiss } from '@/lib/android-back';

/**
 * نوار بالای صفحات عمومی — فقط در موبایل دیده می‌شود.
 * ⚠️ روی دسکتاپ، ستون کنار راست همه‌ی ناوبری را پوشش می‌دهد و نوار بالا
 *    تکراری می‌شد، پس پنهان است.
 */
export function SiteHeader() {
  const [open, setOpen] = useState(false);
  /**
   * فاز ۱۲٫۶۲: برای انیمیشن خروج، دراور کمی پس از بسته‌شدن هم رندر می‌ماند
   * (`data-state="closed"`). بدون این، عنصر همان لحظه از DOM حذف می‌شد و
   * کاربر فقط «پرش» می‌دید.
   */
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (open) {
      setVisible(true);
      return undefined;
    }
    const timer = setTimeout(() => setVisible(false), 240);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;

    // فاز ۱۳: کلید بازگشت اندروید نخست دراور را می‌بندد.
    const unregister = registerBackDismiss(() => {
      setOpen(false);
      return true;
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);

    return () => {
      unregister();
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <>
      <header className="public-topbar">
        <Logo />
        <div className="public-topbar__actions">
          <NotificationCenter />
          <ThemeToggle variant="compact" />
          {/* فاز ۱۲٫۶۲: سه خط به ضربدر تبدیل می‌شود؛ حرکت با CSS و بدون آیکن دوم. */}
          <button
            type="button"
            className="hamburger"
            data-open={open || undefined}
            aria-label={open ? 'بستن منو' : 'باز کردن منو'}
            aria-expanded={open}
            aria-controls="public-drawer"
            onClick={() => setOpen((value) => !value)}
          >
            <span className="hamburger__line" />
            <span className="hamburger__line" />
            <span className="hamburger__line" />
          </button>
        </div>
      </header>

      {visible ? (
        <>
          <button
            type="button"
            className="sidebar-backdrop"
            data-state={open ? 'open' : 'closed'}
            aria-label="بستن منو"
            tabIndex={-1}
            onClick={() => setOpen(false)}
          />
          <div
            className="public-drawer"
            id="public-drawer"
            role="dialog"
            aria-label="منوی اصلی"
            aria-hidden={open ? undefined : true}
            data-state={open ? 'open' : 'closed'}
          >
            <SiteSidebar onNavigate={() => setOpen(false)} />
          </div>
        </>
      ) : null}
    </>
  );
}
