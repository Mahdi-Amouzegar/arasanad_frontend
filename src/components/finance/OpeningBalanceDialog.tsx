'use client';

/**
 * فاز ۱۲٫۳۳ — فرم مستقل «مانده افتتاحیه / انتقال مانده حساب قبلی».
 *
 * ⚠️ تنها هنگام تغییر وضعیت مشتری به «اعتباری» نمایش داده می‌شود. تا زمانی
 *    که کاربر فرم را تأیید نکند، هیچ تغییری در وضعیت اعتبار ایجاد نمی‌شود.
 * ⚠️ تاریخ مؤثر با انتخابگر شمسی مرکزی وارد می‌شود؛ مقدار ارسالی همان رشتهٔ
 *    `YYYY-MM-DD` میلادی پیشین است و قرارداد API تغییری نکرده است.
 * ⚠️ تبدیل تقویمی فقط از مسیر `@/lib/datetime` + `@/lib/jalali-input.mjs` است؛
 *    محاسبهٔ دستی سال شمسی ممنوع است.
 */

import { useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '@/lib/account';
import { Button } from '@/components/ui/Button';
import { FormField, Input, Select, Textarea } from '@/components/ui/Field';
import { JalaliDatePicker } from '@/components/ui/JalaliDatePicker';
import { toJalaliDisplay } from '@/lib/datetime';
import { isoDateFromJalali } from '@/lib/jalali-input.mjs';
import { uploadFile } from '@/lib/files/api';

export interface OpeningBalancePayload {
  noOpeningBalance: boolean;
  amount: number;
  direction: 'customer_debt' | 'company_debt';
  effectiveDate: string;
  description: string | null;
  fileIds: string[];
}

interface Props {
  open: boolean;
  customerLabel: string;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (payload: OpeningBalancePayload) => void | Promise<void>;
}

/** امروزِ شمسی به قرارداد YYYY-MM-DD — فقط برای مقدار پیش‌فرض فرم. */
function todayIso(): string {
  const parts = toJalaliDisplay(new Date());
  return (parts && isoDateFromJalali(parts)) || new Date().toISOString().slice(0, 10);
}

export function OpeningBalanceDialog({ open, customerLabel, busy, onCancel, onSubmit }: Props) {
  const { token } = useAuth();
  const initial = useMemo(todayIso, [open]);
  const [none, setNone] = useState(false);
  const [amount, setAmount] = useState('');
  const [direction, setDirection] = useState<'customer_debt' | 'company_debt'>('customer_debt');
  const [effectiveDate, setEffectiveDate] = useState(initial);
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (none) {
      await onSubmit({
        noOpeningBalance: true, amount: 0, direction: 'customer_debt',
        effectiveDate: new Date().toISOString().slice(0, 10),
        description: null, fileIds: [],
      });
      return;
    }
    const numeric = Number(amount);
    if (!Number.isSafeInteger(numeric) || numeric <= 0) {
      setError('مبلغ مانده افتتاحیه باید عددی صحیح و مثبت به تومان باشد');
      return;
    }
    if (!effectiveDate) {
      setError('تاریخ مؤثر مانده حساب را کاملاً وارد کنید');
      return;
    }
    const fileIds: string[] = [];
    for (const file of files) {
      try {
        const uploaded = await uploadFile(token ?? '', file).done;
        fileIds.push(uploaded.id);
      } catch {
        setError('بارگذاری برخی از فایل‌های ضمیمه انجام نشد');
        return;
      }
    }
    await onSubmit({
      noOpeningBalance: false,
      amount: numeric,
      direction,
      effectiveDate,
      description: description.trim() || null,
      fileIds,
    });
  }

  return (
    <dialog open className="adm-dialog" aria-labelledby="opening-balance-title">
      <form onSubmit={(event) => void submit(event)} className="adm-dialog__body">
        <h3 id="opening-balance-title">ثبت مانده افتتاحیه مشتری</h3>
        <p className="prj-note">
          مشتری: <strong>{customerLabel}</strong> — این سند جدا از فاکتورها و پرداخت‌های سامانه ثبت می‌شود.
        </p>

        <label className="adm-check">
          <input
            type="checkbox"
            checked={none}
            onChange={(event) => setNone(event.target.checked)}
          />
          بدون مانده حساب قبلی
        </label>

        {!none ? (
          <>
            <FormField label="مبلغ مانده اولیه (تومان)" htmlFor="ob-amount" required>
              <Input
                id="ob-amount"
                inputMode="numeric"
                value={amount}
                onChange={(event) => setAmount(event.target.value.replace(/[^\d]/g, ''))}
                placeholder="مثال: 2000000"
              />
            </FormField>

            <FormField label="نوع مانده حساب" htmlFor="ob-direction" required>
              <Select
                id="ob-direction"
                value={direction}
                onChange={(event) => setDirection(event.target.value as typeof direction)}
              >
                <option value="customer_debt">مشتری به ما بدهکار است (مطالبات از مشتری)</option>
                <option value="company_debt">ما به مشتری بدهکار هستیم (بدهی به مشتری)</option>
              </Select>
            </FormField>

            <JalaliDatePicker
              id="ob-effective-date"
              label="تاریخ مؤثر (شمسی)"
              value={effectiveDate}
              onChange={(next) => setEffectiveDate(next ?? '')}
              clearable={false}
              disabled={busy}
            />

            <FormField label="توضیحات منشأ مانده" htmlFor="ob-description">
              <Textarea
                id="ob-description"
                rows={3}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="مانده حساب همکاری خارج از سامانه تا تاریخ انتقال به آراسند"
              />
            </FormField>

            <FormField label="فایل‌های ضمیمه (اسناد و فاکتورهای قبلی)" htmlFor="ob-files">
              <input
                id="ob-files"
                type="file"
                multiple
                onChange={(event) => setFiles(Array.from(event.target.files ?? []))}
              />
            </FormField>
          </>
        ) : null}

        {error ? <p className="field__error" role="alert">{error}</p> : null}

        <div className="adm-dialog__footer">
          <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>لغو</Button>
          <Button type="submit" disabled={busy}>
            {busy ? 'در حال ثبت…' : none ? 'تأیید و فعال‌سازی اعتبار' : 'ثبت مانده و فعال‌سازی اعتبار'}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
