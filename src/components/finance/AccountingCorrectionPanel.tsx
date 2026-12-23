'use client';

/**
 * فاز ۱۲٫۶۶ بستهٔ ۶ / زیرفاز ۱۶ — کارت «اصلاح حسابداری پس از تسویه» و تاریخچهٔ آن.
 *
 * ⚠️ قرارداد مصوب (C1 تا C6، `docs/106`):
 *    - فقط مدیر اصلاح می‌کند، دلیل اجباری است و هر اصلاح سند مستقل و تغییرناپذیر است.
 *    - افزایش → بدهی همان سفارش؛ کاهش → ابتدا کاهش بدهی همان سفارش و مازادِ واقعاً
 *      دریافت‌شده به کیف پول موجود مشتری. هیچ مبلغی به حسابی به نام `customer_credit`
 *      نمی‌رود و هیچ بازپرداخت بانکی جعلی ساخته نمی‌شود.
 *    - این کامپوننت هیچ محاسبهٔ مالی انجام نمی‌دهد؛ جهت، مبلغ، بدهی و اثر کیف پول را
 *      سرور تعیین می‌کند. فرانت فقط ورودی «مبلغ نهایی تازه» و «دلیل» را می‌فرستد.
 *    - مشتری همان مسیر را می‌خواند ولی پاسخ سرور فقط خلاصهٔ بدون دلیل و بدون هویت
 *      عامل را دارد؛ این کامپوننت هیچ‌گاه این دو را برای مشتری نمی‌سازد.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField, Input, Textarea } from '@/components/ui/Field';
import { JalaliDate } from '@/components/ui/JalaliDate';
import { formatCountFa } from '@/lib/number-format.mjs';
import { Money } from '@/components/ui/Money';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/lib/account';
import { createFinanceApi } from '@/lib/finance/api';
import type {
  AccountingCorrectionDirection,
  AccountingCorrectionEntry,
  AccountingCorrectionInput,
} from '@/lib/finance/api';
import { createNonce } from '@/lib/chat/core.mjs';

export interface AccountingCorrectionPanelProps {
  projectId: string;
  /** فقط مدیر فرم ثبت می‌بیند؛ تصمیم نهایی همیشه با سرور است. */
  canCorrect: boolean;
  /** پس از اصلاح موفق، والد می‌تواند خلاصهٔ مالی را دوباره بخواند. */
  onChanged?: () => void;
}

const DIRECTION_LABELS: Record<AccountingCorrectionDirection, string> = {
  increase: 'افزایش مبلغ نهایی',
  decrease: 'کاهش مبلغ نهایی',
};

/** مبلغ خالی یا نامعتبر = null؛ فقط عدد صحیح مثبت پذیرفته می‌شود. */
function parseAmount(raw: string): number | null {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return null;
  const value = Number(digits);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

function AmountRow({ label, value }: { label: string; value: number | null | undefined }) {
  return (
    <span className="rpt-kpi__hint">
      {label}: {value === null || value === undefined ? '—' : <Money value={value} />}
    </span>
  );
}

export function AccountingCorrectionPanel({
  projectId,
  canCorrect,
  onChanged,
}: AccountingCorrectionPanelProps) {
  const { authedRequest } = useAuth();
  const api = useMemo(() => createFinanceApi(authedRequest), [authedRequest]);

  const [rows, setRows] = useState<AccountingCorrectionEntry[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [afterAmount, setAfterAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const nonceRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.accountingCorrections(projectId);
      setRows(data.corrections);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'تاریخچهٔ اصلاح حسابداری دریافت نشد');
    } finally {
      setLoading(false);
    }
  }, [api, projectId]);

  useEffect(() => { void load(); }, [load]);

  const amountValue = parseAmount(afterAmount);
  const reasonReady = reason.trim().length >= 3;
  const canSubmit = canCorrect && amountValue !== null && reasonReady && !busy;

  const submit = async () => {
    if (!canSubmit || amountValue === null) return;
    setBusy(true);
    setFormError(null);
    setNotice(null);
    try {
      // کلید یکتای تلاش: در خطا حفظ می‌شود تا تلاش دوباره همان سند را برگرداند،
      // و پس از موفقیت پاک می‌شود تا اصلاح بعدی سند مستقل بگیرد.
      if (!nonceRef.current) nonceRef.current = createNonce();
      const input: AccountingCorrectionInput = {
        afterAmount: amountValue,
        reason: reason.trim(),
        clientNonce: nonceRef.current,
      };

      const result = await api.correctAccounting(projectId, input);
      nonceRef.current = null;
      setAfterAmount('');
      setReason('');
      const duplicate = result && typeof result === 'object' && (result as { duplicate?: unknown }).duplicate === true;
      setNotice(
        duplicate
          ? 'این اصلاح پیش‌تر ثبت شده بود؛ همان سند قبلی برگردانده شد و سند تازه‌ای ساخته نشد.'
          : 'اصلاح حسابداری به‌صورت سند مستقل ثبت شد. جهت، مبلغ و اثر آن بر بدهی سفارش و کیف پول بر اساس پاسخ سرور نمایش داده می‌شود.',
      );
      await load();
      onChanged?.();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'اصلاح حسابداری ثبت نشد';
      setFormError(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader title="اصلاح حسابداری پس از تسویه" />
      <CardBody>
        <p className="field__hint">
          اصلاح مبلغ نهایی پس از تسویه با ثبت دلیل و سند مستقل و تغییرناپذیر. افزایش، بدهی همان
          سفارش را ثبت می‌کند؛ کاهش، ابتدا بدهی همان سفارش را کم و مازادِ واقعاً دریافت‌شده را به
          کیف پول موجود مشتری منتقل می‌کند. هر اصلاح سند تازه‌ای است و سندهای قبلی بازنویسی
          نمی‌شوند.
        </p>
        {loading ? (
          <div className="stack">
            <Skeleton height={18} />
            <Skeleton height={18} />
            <Skeleton height={18} />
          </div>
        ) : error ? (
          <p className="field__error" role="alert">{error}</p>
        ) : (
          <>
            {rows && rows.length > 0 ? (
              <ul
                className="stack"
                style={{ listStyle: 'none', padding: 0 }}
                aria-label="تاریخچهٔ اصلاح حسابداری"
              >
                {rows.map((row) => (
                  <li key={row.id} className="stack" style={{ gap: 4 }}>
                    <span>
                      اصلاح {row.sequence === 1 ? 'اول' : `${formatCountFa(row.sequence)}`} —{' '}
                      {DIRECTION_LABELS[row.direction] ?? row.direction} —{' '}
                      <JalaliDate value={row.createdAt} variant="relative" />
                    </span>
                    <AmountRow label="مبلغ اصلاح" value={row.amount} />
                    <AmountRow label="مبلغ نهایی قبل" value={row.beforeTarget} />
                    <AmountRow label="مبلغ نهایی بعد" value={row.afterTarget} />
                    {row.arDelta !== undefined ? (
                      <AmountRow label="اثر بر بدهی سفارش" value={row.arDelta} />
                    ) : null}
                    {row.walletDelta !== undefined ? (
                      <AmountRow label="اثر بر کیف پول" value={row.walletDelta} />
                    ) : null}
                    {row.parentCorrectionId ? (
                      <span className="rpt-kpi__hint">
                        سند قبلی در زنجیره: {row.parentCorrectionId}
                      </span>
                    ) : null}
                    {row.reason ? <span className="rpt-kpi__hint">دلیل: {row.reason}</span> : null}
                    {row.actor ? (
                      <span className="rpt-kpi__hint">
                        ثبت‌کننده: {row.actor.displayName?.trim() || row.actor.username || '—'}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                title="اصلاح حسابداری ثبت نشده است"
                description="مبلغ نهایی این سفارش پس از تسویه تغییری نداشته است."
              />
            )}

            {canCorrect ? (
              <div className="stack" style={{ marginTop: 16 }}>
                <FormField
                  label="مبلغ نهایی تازه (تومان)"
                  htmlFor="acct-amount"
                  required
                  hint="جهت اصلاح (افزایش یا کاهش) و مبلغ اختلاف را سرور بر اساس مبلغ مؤثر فعلی تعیین می‌کند."
                >
                  <Input
                    id="acct-amount"
                    inputMode="numeric"
                    value={afterAmount}
                    onChange={(event) => setAfterAmount(event.target.value)}
                  />
                </FormField>

                <FormField
                  label="دلیل اصلاح حسابداری"
                  htmlFor="acct-reason"
                  required
                  hint="دلیل در سند حسابرسی ثبت می‌شود و برای مشتری نمایش داده نمی‌شود."
                  error={formError ?? undefined}
                >
                  <Textarea
                    id="acct-reason"
                    rows={2}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    invalid={Boolean(formError)}
                  />
                </FormField>

                <Button onClick={() => void submit()} loading={busy} disabled={!canSubmit}>
                  ثبت اصلاح حسابداری
                </Button>
              </div>
            ) : null}

            {notice ? <p className="field__hint" role="status">{notice}</p> : null}
          </>
        )}
      </CardBody>
    </Card>
  );
}
