'use client';

import { PublicLayout } from '@/components/public/PublicLayout';
import { SectionHeading } from '@/components/public/SectionHeading';
import { Icon, type IconName } from '@/components/ui/Icon';
import { asset } from '@/lib/config';
import { useSiteContact } from '@/lib/site-config';

/** Contact page. Every channel comes from the one DB-backed public source. */
export function ContactContent() {
  const contact = useSiteContact();

  return (
    <PublicLayout>
      <section data-reveal>
        <SectionHeading
          eyebrow="ارتباط با ما"
          title="در دسترس هستیم"
          description="برای برآورد قیمت، ارسال فایل یا هر پرسشی، از هر کدام از این راه‌ها که راحت‌تر است پیام بدهید."
        />

        <div className="channels-grid" data-reveal="stagger">
          {contact.channels.map((channel) => {
            const external = channel.external
              ? { target: '_blank', rel: 'noopener noreferrer' }
              : {};
            /* فاز ۱۲٫۶۶-۳: فقط عبارت «ورود به پنل» لینک است. */
            if (channel.linkText) {
              return (
                <div key={channel.key} className="channel-card">
                  <span className="channel-card__icon" aria-hidden="true">
                    <Icon name={channel.icon as IconName} size={18} />
                  </span>
                  <span>
                    <span className="channel-card__label">{channel.label}</span>
                    <a
                      className="channel-card__value channel-card__value--link"
                      href={channel.href}
                      {...external}
                    >
                      {channel.linkText}
                    </a>
                  </span>
                </div>
              );
            }
            return (
              <a
                key={channel.key}
                href={channel.href}
                className="channel-card"
                {...external}
              >
                <span className="channel-card__icon" aria-hidden="true">
                  <Icon name={channel.icon as IconName} size={18} />
                </span>
                <span>
                  <span className="channel-card__label">{channel.label}</span>
                  <span className="channel-card__value">{channel.value}</span>
                </span>
              </a>
            );
          })}
        </div>
        {contact.address ? <p className="channel-card__value">{contact.address}</p> : null}
      </section>

      <section className="section--tight" data-reveal>
        <div className="about-grid" data-reveal="stagger">
          <div>
            <SectionHeading
              eyebrow="ساعات پاسخگویی"
              title={contact.hours}
              description="پیام‌های تلگرام معمولاً سریع‌ترین راه پاسخ هستند. برای سفارش‌های فوری، تماس تلفنی را انتخاب کنید."
            />
            <ul className="benefits" data-reveal="stagger">
              <li className="benefit">
                <span className="benefit__icon" aria-hidden="true">
                  <Icon name="message" size={16} />
                </span>
                <p className="benefit__desc">
                  پس از فعال‌شدن حساب کاربری، امکان گفتگوی مستقیم با مدیر داخل پنل هر سفارش فراهم
                  می‌شود.
                </p>
              </li>
              <li className="benefit">
                <span className="benefit__icon" aria-hidden="true">
                  <Icon name="wallet" size={16} />
                </span>
                <p className="benefit__desc">
                  محتوای همه‌ی اسناد محرمانه است و فقط در حساب خود شما قابل مشاهده خواهد بود.
                </p>
              </li>
            </ul>
          </div>
          <div className="split__media">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={asset('/images/site/faq.avif')}
              alt="ارتباط با تیم آراسند"
              loading="lazy"
              width={800}
              height={600}
            />
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
