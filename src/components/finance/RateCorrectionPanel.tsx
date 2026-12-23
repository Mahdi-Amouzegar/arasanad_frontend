'use client';

/**
 * فاز ۱۲٫۶۶ بستهٔ ۶ / زیرفاز ۱۵ — کارت «اصلاح نرخ» و تاریخچهٔ آن.
 *
 * ⚠️ قرارداد مصوب (`docs/77` بند «ز»): فقط مدیر اصلاح می‌کند، دلیل اجباری است،
 *    و تغییر نرخ هیچ پرداختی را تأیید یا رد نمی‌کند. این کامپوننت هیچ محاسبهٔ
 *    مالی انجام نمی‌دهد؛ مبلغ تازه، مانده و اثر را سرور تعیین می‌کند.
 * ⚠️ مشتری همان مسیر را می‌خواند ولی پاسخ سرور فقط «قبل/بعد و زمان» را دارد؛
 *    دلیل داخلی و هویت عامل هرگز در فرانت مشتری ساخته نمی‌شود.
 * ⚠️ هیچ‌گاه عبارت «تأیید» یا «رد» به‌صورت نتیجهٔ این عملیات نمایش داده نمی‌شود.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField, Input, Select, Textarea } from '@/components/ui/Field';
import { JalaliDate } from '@/components/ui/JalaliDate';
import { formatCountFa } from '@/lib/number-format.mjs';
import { Money } from '@/components/ui/Money';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/lib/account';
import { createFinanceApi } from '@/lib/finance/api';
import type {
  RateCorrectionEntry,
  RateCorrectionInput,
  RateCorrectionScope,
} from '@/lib/finance/api';
import { createNonce } from '@/lib/chat/core.mjs';

export interface RateCorrectionPanelProps {
  projectId: string;
  /** فقط مدیر فرم ثبت می‌بیند؛ تصمیم نهایی همیشه با سرور است. */
  canCorrect: boolean;
  /** پس از اصلاح موفق، والد می‌تواند خلاصهٔ مالی را دوباره بخواند. */
  onChanged?: () => void;
}

const SCOPE_LABELS: Array<{ value: RateCorrectionScope; label: string }> = [
  { value: 'deposit', label: 'فقط بیعانه' },
  { value: 'final', label: 'فقط مبلغ نهایی' },
  { value: 'both', label: 'بیعانه و مبلغ نهایی' },
];

/** مبلغ خالی = بدون تغییر؛ فقط عدد صحیح مثبت پذیرفته می‌شود. */
function parseAmount(raw: string): number | null {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return null;
  const value = Number(digits);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

function TargetRow({ label, value }: { label: string; value: number | null }) {
  return (
    <span className="rpt-kpi__hint">
      {label}: {value === null ? '—' : <Money value={value} />}
    </span>
  );
}

export function RateCorrectionPanel({ projectId, canCorrect, onChanged }: RateCorrectionPanelProps) {
  const { authedRequest } = useAuth();
  const api = useMemo(() => createFinanceApi(authedRequest), [authedRequest]);

  const [rows, setRows] = useState<RateCorrectionEntry[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [scope, setScope] = useState<RateCorrectionScope>('deposit');
  const [depositAmount, setDepositAmount] = useState('');
  const [finalAmount, setFinalAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const nonceRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.rateCorrections(projectId);
      setRows(data.corrections);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'تاریخچهٔ نرخ دریافت نشد');
    } finally {
      setLoading(false);
    }
  }, [api, projectId]);

  useEffect(() => { void load(); }, [load]);

  const needsDeposit = scope === 'deposit' || scope === 'both';
  const needsFinal = scope === 'final' || scope === 'both';
  const reasonReady = reason.trim().length >= 3;
  const amountsReady = (!needsDeposit || parseAmount(depositAmount) !== null)
    && (!needsFinal || parseAmount(finalAmount) !== null);
  const canSubmit = canCorrect && reasonReady && amountsReady && !busy;

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    setFormError(null);
    setNotice(null);
    try {
      if (!nonceRef.current) nonceRef.current = createNonce();
      const input: RateCorrectionInput = {
        scope,
        reason: reason.trim(),
        clientNonce: nonceRef.current,
      };
      if (needsDeposit) {
        const value = parseAmount(depositAmount);
        if (value !== null) input.depositAmount = value;
      }
      if (needsFinal) {
        const value = parseAmount(finalAmount);
        if (value !== null) input.finalAmount = value;
      }

      const result = await api.correctRate(projectId, input);
      // زیرفاز ۱۶: سرور تعیین می‌کند که آیا کاهش، مازاد واقعی ایجاد کرده و
      // مبلغ آن را به کیف پول موجود مشتری منتقل کرده است یا خیر. فرانت فقط
      // عدد برگشتی از سرور را نمایش می‌دهد و هیچ محاسبه‌ای نمی‌کند.
      const surplus = Number(
        (result as { surplusToWallet?: unknown } | null)?.surplusToWallet ?? 0,
      );
      // تلاش موفق: کلید بعدی تازه می‌شود تا اصلاح بعدی سند مستقل بگیرد.
      nonceRef.current = null;
      setDepositAmount('');
      setFinalAmount('');
      setReason('');
      setNotice(surplus > 0
        ? `نرخ به‌روزرسانی شد و ${new Intl.NumberFormat('fa-IR').format(surplus)} تومان مازاد واقعی به کیف پول موجود مشتری منتقل شد. مبلغ درخواست‌های در انتظار تغییر نکرد.`
        : 'نرخ به‌روزرسانی شد. مبلغ درخواست‌های در انتظار تغییر نکرد؛ مانده بر مبنای نرخ تازه محاسبه می‌شود.');
      await load();
      onChanged?.();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'اصلاح نرخ ثبت نشد';
      setFormError(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader title="اصلاح نرخ" />
      <CardBody>
        <p className="field__hint">
          تغییر نرخ بیعانه یا مبلغ نهایی پیش از تسویه، با ثبت دلیل و سابقهٔ کامل. تغییر نرخ
          هیچ پرداختی را تأیید یا رد نمی‌کند.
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
              <ul className="stack" style={{ listStyle: 'none', padding: 0 }} aria-label="تاریخچهٔ اصلاح نرخ">
                {rows.map((row) => (
                  <li key={row.id} className="stack" style={{ gap: 4 }}>
                    <span>
                      اصلاح {row.sequence === 1 ? 'اول' : `${formatCountFa(row.sequence)}`} —{' '}
                      <JalaliDate value={row.createdAt} variant="relative" />
                    </span>
                    <span className="rpt-kpi__hint">
                      دامنه: {SCOPE_LABELS.find((item) => item.value === row.scope)?.label ?? row.scope}
                    </span>
                    <TargetRow label="بیعانه قبل" value={row.before.depositTarget} />
                    <TargetRow label="بیعانه بعد" value={row.after.depositTarget} />
                    <TargetRow label="مبلغ نهایی قبل" value={row.before.finalTarget} />
                    <TargetRow label="مبلغ نهایی بعد" value={row.after.finalTarget} />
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
                title="اصلاحی ثبت نشده است"
                description="نرخ فعلی همان نرخی است که مدیر تعیین کرده و تغییری نداشته است."
              />
            )}

            {canCorrect ? (
              <div className="stack" style={{ marginTop: 16 }}>
                <FormField label="دامنهٔ اصلاح" htmlFor="rate-scope">
                  <Select
                    id="rate-scope"
                    value={scope}
                    onChange={(event) => setScope(event.target.value as RateCorrectionScope)}
                  >
                    {SCOPE_LABELS.map((item) => (
                      <option key={item.value} value={item.value}>{item.label}</option>
                    ))}
                  </Select>
                </FormField>

                {needsDeposit ? (
                  <FormField
                    label="مبلغ تازهٔ بیعانه (تومان)"
                    htmlFor="rate-deposit"
                    hint="خالی گذاشتن یعنی بیعانه تغییر نکند."
                  >
                    <Input
                      id="rate-deposit"
                      inputMode="numeric"
                      value={depositAmount}
                      onChange={(event) => setDepositAmount(event.target.value)}
                    />
                  </FormField>
                ) : null}

                {needsFinal ? (
                  <FormField
                    label="مبلغ تازهٔ نهایی (تومان)"
                    htmlFor="rate-final"
                    hint="خالی گذاشتن یعنی مبلغ نهایی تغییر نکند."
                  >
                    <Input
                      id="rate-final"
                      inputMode="numeric"
                      value={finalAmount}
                      onChange={(event) => setFinalAmount(event.target.value)}
                    />
                  </FormField>
                ) : null}

                <FormField
                  label="دلیل اصلاح"
                  htmlFor="rate-reason"
                  required
                  hint="دلیل در سابقهٔ حسابرسی ثبت می‌شود و برای مشتری نمایش داده نمی‌شود."
                  error={formError ?? undefined}
                >
                  <Textarea
                    id="rate-reason"
                    rows={2}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    invalid={Boolean(formError)}
                  />
                </FormField>

                <Button onClick={() => void submit()} loading={busy} disabled={!canSubmit}>
                  ثبت اصلاح نرخ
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
