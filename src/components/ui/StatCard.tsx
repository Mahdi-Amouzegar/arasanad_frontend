import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';
import type { IconTone } from '@/lib/icons';

export interface StatCardProps {
  label: string;
  value: ReactNode;
  hint?: string;
  /** آیکن معنایی کارت — در صورت ارائه، نشان رنگی کنار مقدار نمایش می‌یابد */
  icon?: ReactNode;
  tone?: IconTone;
  className?: string;
}

/** کارت آماری — برای ردیف KPI داشبورد (الگوی مرجع ۱ و ۲). */
export function StatCard({ label, value, hint, icon, tone = 'primary', className }: StatCardProps) {
  return (
    <div className={cx('stat', icon ? 'stat--icon' : undefined, icon ? `stat--${tone}` : undefined, className)}>
      {icon ? (
        <span className="stat__icon" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span className="stat__label">{label}</span>
      <span className="stat__value">{value}</span>
      {hint ? <span className="stat__hint">{hint}</span> : null}
    </div>
  );
}
