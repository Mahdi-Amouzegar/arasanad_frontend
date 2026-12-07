import type { ReactNode } from 'react';
import { SiteSidebar } from './SiteSidebar';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';
import { PublicBottomNav } from './PublicBottomNav';
import { ScrollReveal } from './ScrollReveal';
import { MaintenanceGate } from './MaintenanceGate';

/**
 * پوسته‌ی صفحات عمومی.
 *
 * ساختار:
 *   ستون کنار راست (دسکتاپ) + محتوا + پاورقی
 *   در موبایل: نوار بالا + Drawer + نوار ناوبری پایین
 *
 * ⚠️ در دسکتاپ نوار بالایی نمایش داده نمی‌شود، چون ستون کنار همه‌ی
 *    ناوبری را دارد و تکرار آن باعث شلوغی می‌شد.
 *
 * فاز ۱۲٫۶۵: `ScrollReveal` فقط رفتار ورود بخش‌ها را مدیریت می‌کند و هیچ
 * عنصری در DOM اضافه نمی‌کند. حالت مخفی CSS تا لحظهٔ مسلح‌سازی توسط همان
 * کامپوننت اعمال نمی‌شود؛ پس بدون JavaScript هیچ محتوایی پنهان نیست.
 */
export function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="public-shell">
      <ScrollReveal />
      <aside className="public-side">
        <SiteSidebar />
      </aside>

      <div className="public-main">
        <SiteHeader />
        <main id="main"><MaintenanceGate>{children}</MaintenanceGate></main>
        <SiteFooter />
      </div>

      <PublicBottomNav />
    </div>
  );
}
