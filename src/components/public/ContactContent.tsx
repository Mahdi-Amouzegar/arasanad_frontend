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
      <section>
        <SectionHeading
          eyebrow="ارتباط با ما"
          title="در دسترس هستیم"
          description="برای برآورد قیمت، ارسال فایل یا هر پرسشی، از هر کدام از این راه\u200cها که راحت\u200cتر است پیام بدهید."
        />

        <div className="channels-grid">
          {contact.channels.map((channel) => (
            <a
              key={channel.key}
              href={channel.href}
              className="channel-card"
              {...(channel.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            >
              <span className="channel-card__icon" aria-hidden="true">
                <Icon name={channel.icon as IconName} size={18} />
              </span>
              <span>
                <span className="channel-card__label">{channel.label}</span>
                <span className="channel-card__value">{channel.value}</span>
              </span>
            </a>
          ))}
        </div>
        {contact.address ? <p className="channel-card__value">{contact.address}</p> : null}
      </section>

      <section className="section--tight">
        <div className="about-grid">
          <div>
            <SectionHeading
              eyebrow="ساعات پاسخگویی"
              title={contact.hours}
              description="پیام\u200cهای تلگرام معمولاً سریع\u200cترین راه پاسخ هستند. برای سفارش\u200cهای فوری، تماس تلفنی را انتخاب کنید."
            />
            <ul className="benefits">
              <li className="benefit">
                <span className="benefit__icon" aria-hidden="true">
                  <Icon name="message" size={16} />
                </span>
                <p className="benefit__desc">
                  پس از فعال\u200cشدن حساب کاربری، امکان گفتگوی مستقیم با مدیر داخل پنل هر سفارش فراهم
                  می\u200cشود.
                </p>
              </li>
              <li className="benefit">
                <span className="benefit__icon" aria-hidden="true">
                  <Icon name="wallet" size={16} />
                </span>
                <p className="benefit__desc">
                  محتوای همه\u200cی اسناد محرمانه است و فقط در حساب خود شما قابل مشاهده خواهد بود.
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
