'use client';

/**
 * فاز ۱۲٫۶۵-۵٫۴ — نمایش حالت نگهداری برای بازدیدکننده.
 *
 * ⚠️ منبع وضعیت `GET /site/config` است که در حالت نگهداری هم خواندنی می‌ماند.
 *    مدیر (بر اساس نقش واقعی از سرور) صفحه را با یک نوار هشدار می‌بیند تا
 *    بتواند وضعیت را بررسی و خاموش کند؛ بقیهٔ کاربران صفحهٔ نگهداری را
 *    می‌بینند.
 *
 * ⚠️ این لایه فقط تجربهٔ کاربری است؛ مسدودسازی واقعی در Backend انجام می‌شود
 *    (میان‌افزار نگهداری روی Worker) و به این کامپوننت وابسته نیست.
 */

import type { ReactNode } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/account';
import { useSiteConfig } from '@/lib/site-config';
import { Icon } from '@/components/ui/Icon';

export function MaintenanceGate({ children }: { children: ReactNode }) {
  const { maintenance } = useSiteConfig('');
  const { user, loading } = useAuth();

  if (!maintenance.enabled) return <>{children}</>;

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
          {maintenance.message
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
