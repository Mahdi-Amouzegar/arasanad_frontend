'use client';

/**
 * فاز ۱۲٫۶۵-۲ (کنترل دسترسی) — نگهبان صفحات مدیریت.
 *
 * ⚠️ یافتهٔ بازبینی: صفحات `/admin/*` هیچ گارد سطح‌صفحه نداشتند. API داده را
 *    با ۴۰۳ محافظت می‌کرد، ولی خود صفحه (پوسته، عنوان‌ها و برچسب‌ها) برای
 *    نشست مشتری هم رندر می‌شد. این نقص، سطح حمله و سردرگمی کاربر را زیاد
 *    می‌کرد؛ «امنیت فقط در API» برای یک پنل مدیریت کافی نیست.
 *
 * رفتار:
 *  - در حال بارگذاری هویت: اسکلت، بدون فلش محتوا.
 *  - بدون نشست: انتقال به `/login/`.
 *  - نقش غیرمدیر: پیام روشن «دسترسی ندارید» + پیوند به پنل خودش؛ هیچ محتوای
 *    مدیریتی رندر نمی‌شود.
 */

import { useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/account';
import { Skeleton } from '@/components/ui/Skeleton';
import { Icon } from '@/components/ui/Icon';

export function AdminGuard({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace('/login/');
  }, [loading, user, router]);

  if (loading) {
    return (
      <div className="prj-stack" aria-busy="true">
        <Skeleton height={56} />
        <Skeleton height={220} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="prj-stack">
        <p className="prj-note">برای ورود به پنل مدیریت باید وارد حساب شوید…</p>
      </div>
    );
  }

  if (user.role !== 'admin') {
    return (
      <div className="prj-stack">
        <div className="prj-alert" role="alert">
          <Icon name="shield" size={18} />
          <span>این بخش فقط برای مدیر سامانه است.</span>
        </div>
        <p className="prj-note">
          شما با حساب <strong>{user.displayName || `@${user.username}`}</strong> وارد شده‌اید.
        </p>
        <div>
          <Link href="/panel/" className="btn btn--primary">بازگشت به پنل من</Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
