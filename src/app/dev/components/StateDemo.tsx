'use client';

import { useState } from 'react';
import { StatePanel } from '@/components/ui/StatePanel';
import { Button } from '@/components/ui/Button';
import { BalancedGrid } from '@/components/ui/BalancedGrid';
import { formatCountFa } from '@/lib/number-format.mjs';

/** پیش‌نمایش تعاملی وضعیت‌ها و چیدمان متوازن — Batch 12 / Showcase رسمی DS. */
export function StateDemo() {
  const [tries, setTries] = useState(0);

  return (
    <BalancedGrid minColumnWidth={240} maxColumns={3}>
      <StatePanel variant="loading" title="در حال بارگذاری" description="اسکلتون همشکل محتوا، بدون پرش چیدمان" skeletonLines={3} />
      <StatePanel variant="empty" title="هنوز موردی ثبت نشده" description="متن ویژهٔ همین بخش، همراه اقدام بعدی" action={<Button size="sm" variant="outline">ایجاد مورد تازه</Button>} />
      <StatePanel variant="error" title="دریافت اطلاعات ممکن نشد" description="پیام قابل فهم بدون جزئیات فنی حساس" onRetry={() => setTries((v) => v + 1)} />
      <StatePanel variant="success" title="ذخیره شد" description="نتیجهٔ موفق همراه تأیید بصری" />
      <StatePanel variant="pending" title="در انتظار بررسی" description="عملیات در صف است" />
      <StatePanel variant="disabled" title="غیرفعال" description={`نمونهٔ حالت غیرفعال · تلاش مجدد: ${formatCountFa(tries)}`} />
    </BalancedGrid>
  );
}

/** نمونهٔ ۵ کارت — الگوی مطلوب ۳ + ۲ وسطچین در RTL. */
export function BalancedDemo() {
  const labels = ['پروژه‌های فعال', 'در انتظار پرداخت', 'موجودی کیف پول', 'فایل‌های تازه', 'اعلان‌های خوانده‌نشده'];
  return (
    <BalancedGrid minColumnWidth={180} maxColumns={3}>
      {labels.map((label, index) => (
        <div key={label} className="card" style={{ padding: 'var(--sp-4)' }}>
          <p style={{ fontSize: 'var(--fs-xs)', color: 'var(--c-text-secondary)' }}>{label}</p>
          <p style={{ fontSize: 'var(--fs-section)', fontWeight: 700 }} className="tabular">{formatCountFa(index + 1)}</p>
        </div>
      ))}
    </BalancedGrid>
  );
}
