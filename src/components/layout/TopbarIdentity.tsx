'use client';

import { useAuth } from '@/lib/account';
import { AccountMenu } from '@/components/public/AccountMenu';

/**
 * فاز ۱۲٫۱۵-د: هویت کاربر فعال در نوار بالای تمام صفحات شخصی.
 * آواتار و نام به‌صورت عمودی روی هم و در سمت راست نوار قرار می‌گیرند.
 */
/**
 * فاز ۱۲٫۵۶: هویت کاربر در نوار بالای پنل اکنون یک منوی بازشو است (همان
 * `AccountMenu` سایت عمومی) تا «خروج از حساب کاربری» از داخل پنل هم در دسترس
 * باشد. پیش‌تر فقط یک پیوند به داشبورد بود و خروجی در کار نبود.
 */
export function TopbarIdentity() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <div className="topbar__identity">
      <AccountMenu withName />
    </div>
  );
}
