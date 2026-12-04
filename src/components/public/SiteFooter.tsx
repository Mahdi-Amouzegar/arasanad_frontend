'use client';

import Link from 'next/link';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useSiteContact } from '@/lib/site-config';
import { ServerClock } from '@/components/ui/ServerClock';

const PAGE_LINKS = [
  { href: '/calculator/', label: 'محاسبه حدودی نرخ' },
  { href: '/services/', label: 'خدمات' },
  { href: '/pricing/', label: 'نرخ‌نامه' },
  { href: '/portfolio/', label: 'نمونه‌کارها' },
  { href: '/faq/', label: 'پرسش‌های متداول' },
  { href: '/about/', label: 'درباره ما' },
  { href: '/contact/', label: 'تماس با ما' },
  { href: '/terms/', label: 'قوانین و مقررات' },
  { href: '/privacy/', label: 'حریم خصوصی' },
];

/** Public footer. All contact data comes from the one DB-backed source. */
export function SiteFooter() {
  const contact = useSiteContact();

  return (
    <footer className="public-footer">
      <div className="public-footer__inner">
        <div className="public-footer__brand">
          <p className="public-footer__logo">
            <span>آرا</span>
            <span className="public-footer__logo-accent">سند</span>
          </p>
          <p className="public-footer__desc">{contact.description}</p>
        </div>

        <nav aria-label="پیوندهای پاورقی">
          <h2 className="public-footer__title">دسترسی سریع</h2>
          <ul className="public-footer__list">
            {PAGE_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href}>{link.label}</Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <h2 className="public-footer__title">ارتباط با ما</h2>
          <ul className="public-footer__list">
            {contact.channels.map((channel) => (
              <li key={channel.key}>
                <a
                  href={channel.href}
                  {...(channel.external
                    ? { target: '_blank', rel: 'noopener noreferrer' }
                    : {})}
                >
                  <Icon name={channel.icon as IconName} size={14} />
                  <span>
                    {/* فاز ۱۲٫۵۴: اگر دادهٔ تنظیمات برچسب و مقدار را یکی کرده
                        باشد، متن دوبار چاپ نمی‌شود. */}
                    {channel.label && channel.label !== channel.value
                      ? `${channel.label}: `
                      : null}
                    <span className="ltr">{channel.value}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="public-footer__bottom">
        <p>
          © {contact.title} — تمامی حقوق محفوظ است. · {contact.hours}
        </p>
        <ServerClock />
      </div>
    </footer>
  );
}
