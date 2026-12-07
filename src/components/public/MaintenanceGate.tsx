'use client';

/**
 * فاز ۱۲٫۶۵-۵٫۴ — نمایش حالت نگهداری برای بازدیدکننده.
 *
 * ⚠️ منبع وضعیت، **API زندهٔ** `GET /site/config` است، نه فایل استاتیک
 *    `site-config.json`. فایل استاتیک در زمان Build ساخته می‌شود و وضعیت نگهداری
 *    را نمی‌تواند منعکس کند؛ در آزمون Production همین باعث شد صفحهٔ نگهداری
 *    با وجود فعال بودن تنظیمات نمایش داده نشود.
 *
 * ⚠️ مسدودسازی واقعی در Backend انجام می‌شود (میان‌افزار نگهداری روی Worker)؛
 *    این لایه فقط تجربهٔ کاربری است.
 */

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/account';
import { API_BASE } from '@/lib/api';
import { Icon } from '@/components/ui/Icon';

interface MaintenanceState {
  enabled: boolean;
  message: string | null;
}

const POLL_MS = 30_000;

export function MaintenanceGate({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const [state, setState] = useState<MaintenanceState>({ enabled: false, message: null });

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`${API_BASE}/site/config`, {
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return;
        const json = await res.json();
        const maintenance = json?.data?.maintenance;
        if (!alive || !maintenance) return;
        setState({
          enabled: maintenance.enabled === true,
          message: typeof maintenance.message === 'string' && maintenance.message.trim()
            ? maintenance.message.trim()
            : null,
        });
      } catch {
        // در قطع شبکه، وضعیت قبلی حفظ می‌شود.
      }
    };
    void load();
    const timer = window.setInterval(() => { void load(); }, POLL_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  if (!state.enabled) return <>{children}</>;

  if (!loading && user?.role === 'admin') {
    return (
      <>
        <div className="maintenance-banner" role="status">
          <Icon name="shield" size={18} />
          <span>
            سایت در حالت نگهداری است؛ بازدیدکنندگان صفحهٔ نگهداری را می‌بینند.
          </span>
          <Link href="/admin/settings/" className="btn btn--outline btn--sm">خاموش کردن</Link>
        </div>
        {children}
      </>
    );
  }

  return (
    <div className="maintenance-screen" role="alert" dir="rtl">
      <div className="maintenance-card">
        <span className="maintenance-icon" aria-hidden="true">
          <Icon name="settings" size={30} />
        </span>
        <h1 className="maintenance-title">سایت موقتاً در حال به‌روزرسانی است</h1>
        <p className="maintenance-text">
          {state.message
            ?? 'برای بهبود سرویس، دسترسی موقتاً محدود شده است. لطفاً کمی بعد دوباره تلاش کنید.'}
        </p>
        <p className="maintenance-note">
          سفارش‌های ثبت‌شده و فایل‌های شما در امان‌اند و پس از بازگشت سرویس در دسترس خواهند بود.
        </p>
        <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
          تلاش دوباره
        </button>
      </div>
    </div>
  );
}
