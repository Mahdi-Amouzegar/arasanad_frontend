'use client';

import { formatAmountFa, formatMoneyFa } from '@/lib/datetime';
import { formatDisplayNumber, toDisplayAmount, useCurrency } from '@/lib/currency';

export interface MoneyProps {
  /** مبلغ به تومان — همیشه عدد صحیح */
  value: number;
  /** نمایش واحد «تومان» (پیش‌فرض: بله) */
  withUnit?: boolean;
  className?: string;
}

/**
 * نمایش یکپارچه‌ی مبلغ.
 * ⚠️ همه‌ی مبالغ سایت باید از این کامپوننت عبور کنند تا واحد و جداکننده یکسان بماند.
 *
 * فاز ۱۲٫۵۴: اگر مدیر واحد نمایش دیگری انتخاب کرده باشد، مبلغ **فقط برای
 * نمایش** تبدیل می‌شود. مقدار ذخیره‌شده و همهٔ محاسبات در واحد پایه می‌مانند؛
 * با واحد پایه (پیش‌فرض) مسیر قبلی بدون هیچ تغییری اجرا می‌شود.
 */
export function Money({ value, withUnit = true, className }: MoneyProps) {
  const currency = useCurrency();
  const unit = currency.display;
  const isBase = !unit || unit.isBase;

  let text: string;
  if (isBase) {
    text = withUnit ? formatMoneyFa(value) : formatAmountFa(value);
  } else {
    const shown = formatDisplayNumber(toDisplayAmount(value, unit), unit.decimals);
    text = withUnit ? `${shown} ${unit.symbol ?? unit.name}` : shown;
  }

  return (
    <span className={['tabular', className].filter(Boolean).join(' ')}>{text}</span>
  );
}
