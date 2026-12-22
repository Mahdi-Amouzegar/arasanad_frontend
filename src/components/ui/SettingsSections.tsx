import type { ReactNode } from 'react';
import { Icon } from './Icon';
import { cx } from '@/lib/cx';

/**
 * Batch 12 / B12-04.02 — ابزار مشترک دسته‌بندی تنظیمات.
 *
 * ⚠️ تصمیم معماری: به‌جای Tab/Accordion که بخشهایی از فرم را پنهان می‌کند و
 *    دسترسی به قابلیتها را دشوارتر می‌نماید، از «فهرست پرش + سربرگ گروه +
 *    لنگر پایدار» استفاده می‌شود. تمام کارت‌ها هم‌زمان قابل مشاهدهاند، فرم واحد
 *    و دکمهٔ ذخیره حفظ می‌شود، و `#group-id` به‌عنوان Deep Link پایدار کار می‌کند.
 */

export interface SettingsGroupDef {
  id: string;
  title: string;
  /** تعداد کارت‌های آن گروه — فقط نمایشی، بدون منطق */
  count?: number;
}

/** گروههای رسمی تنظیمات مدیر — ترتیب همان ترتیب نمایش کارتهاست. */
export const SETTINGS_GROUPS: ReadonlyArray<SettingsGroupDef> = [
  { id: 'settings-general', title: 'عمومی، واحد پول و ظاهر', count: 3 },
  { id: 'settings-site', title: 'اطلاعات سایت و تماس', count: 1 },
  { id: 'settings-finance', title: 'مالی و حساب بانکی', count: 1 },
  { id: 'settings-display', title: 'وضعیت سایت، دسترسی و نمایش', count: 4 },
  { id: 'settings-revision', title: 'سیاست تحویل و اصلاح', count: 1 },
];

export function SettingsIndex({
  groups,
  className,
}: {
  groups: ReadonlyArray<SettingsGroupDef>;
  className?: string;
}) {
  return (
    <nav className={cx('settings-index', className)} aria-label="دستههای تنظیمات">
      {groups.map((group) => (
        <a key={group.id} href={`#${group.id}`} className="settings-index__link">
          <Icon semantic="ui.chevronDown" size={14} aria-hidden />
          {group.title}
          {typeof group.count === 'number' ? (
            <span className="settings-index__count">{group.count}</span>
          ) : null}
        </a>
      ))}
    </nav>
  );
}

export function SettingsGroupHead({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="settings-group__head">
      <h2 className="settings-group__title">{title}</h2>
      {description ? <span className="settings-group__desc">{description}</span> : null}
      <span className="settings-group__rule" aria-hidden="true" />
    </div>
  );
}

export function SettingsGroup({
  id,
  title,
  description,
  children,
  className,
}: {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section id={id} className={cx('settings-group', className)} aria-labelledby={`${id}-heading`}>
      <div className="settings-group__head">
        <h2 id={`${id}-heading`} className="settings-group__title">{title}</h2>
        {description ? <span className="settings-group__desc">{description}</span> : null}
        <span className="settings-group__rule" aria-hidden="true" />
      </div>
      {children}
    </section>
  );
}
