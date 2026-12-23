'use client';

/**
 * فاز ۱۲٫۱۵-ج: پنجره‌ی مشترک تأیید مبلغ اعلامی واریز.
 * هم از سلول اقدام جزئیات سفارش و هم از کارت مربوطه در صفحه سفارش‌گردانی
 * استفاده می‌شود تا کد و قانون این دو محل یکسان بماند (بند ۱۱ مالک).
 * پیوست فایل اختیاری است و دقیقاً از `FileManagerModal` کتابخانه فایل می‌آید.
 *
 * فاز ۱۲٫۴۷: سه تصمیم مستقل روی یک اعلام واریز:
 *  - «انصراف» هیچ چیزی را تغییر نمی‌دهد.
 *  - «تأیید مبلغ» فقط مبلغ واقعیِ تأیید‌شده را ثبت می‌کند و اگر مجموع
 *    تأیید‌شده‌ها به مبلغ موردنیاز نرسد، سفارش در انتظار اعلام مانده می‌ماند.
 *  - «عدم تأیید» اعلام را رد می‌کند و اختیاراً مبلغ واقعیِ دریافت‌شده را
 *    به‌عنوان یک دریافت جزئی مستقل ثبت می‌کند؛ مبلغ تأییدنشده هرگز اعتبار
 *    نمی‌سازد.
 *
 * فاز ۱۲٫۴۸: تفکیک صریح «مبلغ کل اعلام‌شده» به دو جزء مستقل:
 *  - مبلغ واریز نقدی ادعاشده (`payment_requests.declared_amount`)، همان
 *    مبلغی که مدیر باید در حساب بانکی جست‌وجو کند؛
 *  - سهم کیف پول سفارش‌دهنده (`payment_requests.metadata_json.walletReserved`).
 * هر دو عدد از سرور می‌آیند و کل اعلام از جمع همان دو ساخته می‌شود؛ هیچ
 * محاسبهٔ مالی تازه‌ای در این مسیر ساخته نمی‌شود و فقط قانون خالص
 * `decisionAmount` برای پیش‌اعتبارسنجی و نمایش به کار می‌رود.
 *
 * فاز ۱۲٫۴۹: چیدمان از پوستهٔ مشترک `FinancialDialog` می‌آید؛ دکمه‌های تصمیم
 * در فوتر ثابت می‌مانند و جزئیات محاسباتی در بخش جمع‌شونده قرار می‌گیرد.
 */

import { useState, type FormEvent } from 'react';
import { formatCountFa } from '@/lib/number-format.mjs';
import Link from 'next/link';
import { useAuth } from '@/lib/account';
import { useAlert } from '@/components/ui/AlertProvider';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Money } from '@/components/ui/Money';
import { Textarea } from '@/components/ui/Field';
import { AmountInput } from '@/components/ui/AmountInput';
import {
  FileManagerModal,
  type FileManagerResult,
} from '@/components/files/FileManagerModal';
import { FinancialDialog, DialogDetails } from './FinancialDialog';
import { decisionAmount, validateAmount } from '@/lib/finance/core.mjs';
import { operationsHref } from '@/lib/activities/core.mjs';

/** زمینهٔ نمایشی تصمیم مدیر؛ همهٔ اعداد از سرور می‌آیند و مرجع نهایی‌اند. */
export interface PaymentDecisionContext {
  stage?: string;
  /** مبلغ موردنیاز همان مرحله (بیعانه یا تسویه). */
  requiredAmount?: number;
  /** جمع مبالغ تأیید‌شدهٔ همان مرحله تا این لحظه. */
  approvedSoFar?: number;
  /** سهم کیف پول که هنگام اعلام رزرو شده است. */
  walletShare?: number;
  /** ماندهٔ واقعی قابل پرداخت پیش از این تصمیم. */
  remaining?: number;
}

export interface ApprovePaymentDialogProps {
  paymentRequestId: string;
  /** مبلغ نقدی اعلام‌شده توسط سفارش‌دهنده (`declared_amount`) — پیش‌فرض قابل ویرایش. */
  defaultAmount: number;
  projectId: string;
  role: 'admin' | 'customer';
  title?: string;
  context?: PaymentDecisionContext | null;
  onClose: () => void;
  onDone: () => void | Promise<void>;
}

type Decision = 'approve' | 'reject';

export function ApprovePaymentDialog({
  paymentRequestId,
  defaultAmount,
  projectId,
  role,
  title = 'تأیید واریز بیعانه',
  context = null,
  onClose,
  onDone,
}: ApprovePaymentDialogProps) {
  const { authedRequest } = useAuth();
  const { showToast } = useAlert();
  // `defaultAmount` همان «مبلغ نقدی اعلام‌شده» است (`payment_requests.declared_amount`)؛
  // سهم کیف پول جداگانه در `context.walletShare` می‌آید. کل اعلام = نقد + کیف پول،
  // دقیقاً همان تعریفی که بک‌اند در `settlementDeclaration.total` به کار می‌برد.
  const declaredCash = Math.max(0, Math.floor(Number(defaultAmount ?? 0)));
  const [decision, setDecision] = useState<Decision>('approve');
  const [amount, setAmount] = useState(String(defaultAmount || ''));
  // فاز ۱۲٫۴۷: مبلغی که مدیر واقعاً دریافت کرده، در حالت «عدم تأیید».
  const [received, setReceived] = useState('0');
  // فاز ۱۲٫۲۳-C: توضیح اختیاری تأییدکننده در کنار مبلغ تأیید‌شده ثبت می‌شود.
  const [note, setNote] = useState('');
  const [fileIds, setFileIds] = useState<string[]>([]);
  const [fmOpen, setFmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const required = Math.max(0, Math.floor(Number(context?.requiredAmount ?? 0)));
  const approvedSoFar = Math.max(0, Math.floor(Number(context?.approvedSoFar ?? 0)));
  const walletShare = Math.max(0, Math.floor(Number(context?.walletShare ?? 0)));
  // کل اعلام‌شده از جمع دو مقدار سروری ساخته می‌شود، نه از یک عدد ورودی کاربر.
  const declaredTotal = declaredCash + walletShare;
  const remainingBefore = Math.max(
    0,
    Math.floor(Number(context?.remaining ?? Math.max(0, required - approvedSoFar))),
  );
  const hasContext = Boolean(
    context && (context.requiredAmount !== undefined || context.remaining !== undefined),
  );
  const hasBreakdown = hasContext || declaredCash > 0 || walletShare > 0;

  const approvedNow = amount.trim() === '' ? 0 : Number(amount);
  const coveredNow = (Number.isFinite(approvedNow) ? approvedNow : 0) + walletShare;
  const remainingAfterApprove = Math.max(0, remainingBefore - coveredNow);
  const receiptCheck = decisionAmount({ declared: declaredCash, value: received, allowZero: true });
  const remainingAfterReceipt = receiptCheck.ok
    ? Math.max(0, remainingBefore - receiptCheck.amount)
    : remainingBefore;

  function onFilesSelected(result: FileManagerResult) {
    const ids = result.files.map((file) => file.id).filter(Boolean);
    setFileIds((prev) => Array.from(new Set([...prev, ...ids])).slice(0, 10));
    setFmOpen(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const checked = validateAmount(amount);
    if (!checked.ok) {
      setError(checked.reason);
      return;
    }
    if (!paymentRequestId) {
      setError('شناسه درخواست پرداخت یافت نشد');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await authedRequest(
        `/payment-requests/${encodeURIComponent(paymentRequestId)}/approve`,
        {
          method: 'POST',
          body: { amount: checked.value, fileIds, note: note.trim() },
        },
      );
      showToast({ type: 'success', title, message: 'مبلغ اعلامی تأیید شد' });
      onClose();
      await onDone();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'تأیید مبلغ انجام نشد';
      setError(message);
      showToast({ type: 'error', title: 'تأیید مبلغ انجام نشد', message });
    } finally {
      setBusy(false);
    }
  }

  async function submitReject() {
    if (!receiptCheck.ok) {
      setError(receiptCheck.reason);
      return;
    }
    if (!paymentRequestId) {
      setError('شناسه درخواست پرداخت یافت نشد');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await authedRequest(
        `/payment-requests/${encodeURIComponent(paymentRequestId)}/reject`,
        {
          method: 'POST',
          body: { receivedAmount: receiptCheck.amount, note: note.trim() },
        },
      );
      showToast({
        type: 'success',
        title: 'اعلام واریز تأیید نشد',
        message: receiptCheck.amount > 0
          ? 'مبلغ دریافت‌شده به‌صورت دریافت جزئی ثبت شد'
          : 'سفارش برای اعلام واریز دوباره باز شد',
      });
      onClose();
      await onDone();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'ثبت عدم تأیید انجام نشد';
      setError(message);
      showToast({ type: 'error', title: 'ثبت عدم تأیید انجام نشد', message });
    } finally {
      setBusy(false);
    }
  }

  const walletNote = walletShare > 0
    ? ' سهم کیف پول سفارش‌دهنده آزاد می‌شود و هیچ مبلغی از کیف پول قطعی کسر نمی‌شود.'
    : '';
  const outcome = decision === 'approve'
    ? (hasContext && remainingBefore > 0
        ? (remainingAfterApprove === 0
            ? 'با این تأیید مبلغ موردنیاز مرحله تکمیل می‌شود و سفارش به مرحلهٔ بعد می‌رود.'
            : 'پس از این تأیید، سفارش در انتظار اعلام واریز مانده می‌ماند.')
        : null)
    : (receiptCheck.ok && receiptCheck.amount > 0
        ? `اعلام فعلی رد می‌شود و مبلغ دریافت‌شده به‌عنوان دریافت جزئی مستقل در حساب واسط ثبت می‌شود.${walletNote}`
        : `اعلام فعلی رد می‌شود، هیچ مبلغی ثبت نمی‌شود و سفارش برای اعلام دوباره باز می‌شود.${walletNote}`);

  const breakdown = (
    <>
      {hasContext ? (
        <>
          <div className="pad-dialog__breakdown-row">
            <span>مبلغ موردنیاز این مرحله</span>
            <strong><Money value={required} /></strong>
          </div>
          <div className="pad-dialog__breakdown-row">
            <span>جمع تأیید‌شده تا این لحظه</span>
            <strong><Money value={approvedSoFar} /></strong>
          </div>
        </>
      ) : null}
      <div className="pad-dialog__breakdown-row pad-dialog__breakdown-row--total">
        <span>مبلغ کل اعلام‌شده</span>
        <strong><Money value={declaredTotal} /></strong>
      </div>
      <div className="pad-dialog__breakdown-row">
        <span>سهم کیف پول سفارش‌دهنده</span>
        <strong><Money value={walletShare} /></strong>
      </div>
      <div className="pad-dialog__breakdown-row pad-dialog__breakdown-row--cash">
        <span>مبلغ واریز نقدی ادعاشده</span>
        <strong><Money value={declaredCash} /></strong>
      </div>
      <p className="pad-dialog__field-hint pad-dialog__field-hint--cash">
        در حساب بانکی، مبلغ <Money value={declaredCash} /> را جست‌وجو کنید؛ نه مبلغ کل
        اعلام‌شده (<Money value={declaredTotal} />). سهم کیف پول جداگانه و بدون واریز
        بانکی تسویه می‌شود.
      </p>
      {hasContext ? (
        <div className="pad-dialog__breakdown-row">
          <span>ماندهٔ قابل پرداخت</span>
          <strong><Money value={remainingBefore} /></strong>
        </div>
      ) : null}
    </>
  );

  const footer = decision === 'approve' ? (
    <div className="pad-dialog__actions">
      <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={busy}>
        انصراف
      </Button>
      <Button
        type="button"
        variant="danger"
        size="sm"
        onClick={() => {
          setError(null);
          setDecision('reject');
        }}
        disabled={busy}
      >
        عدم تأیید
      </Button>
      <Button
        type="submit"
        form="approve-payment-form"
        variant="primary"
        size="sm"
        disabled={busy || !amount}
      >
        {busy ? 'در حال ثبت…' : 'تأیید مبلغ'}
      </Button>
    </div>
  ) : (
    <div className="pad-dialog__actions">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => {
          setError(null);
          setDecision('approve');
        }}
        disabled={busy}
      >
        بازگشت
      </Button>
      <Button
        type="button"
        variant="danger"
        size="sm"
        onClick={() => void submitReject()}
        disabled={busy || !receiptCheck.ok}
      >
        {busy ? 'در حال ثبت…' : 'ثبت عدم تأیید'}
      </Button>
    </div>
  );

  return (
    <>
      <FinancialDialog
        title={title}
        subtitle={role === 'admin' ? 'تصمیم مدیر روی اعلام واریز' : 'جزئیات پرداخت سفارش'}
        onClose={onClose}
        dismissible={!fmOpen}
        footer={footer}
        footerLink={(
          <Link className="fin-dialog__link" href={operationsHref(role, projectId)}>
            مشاهده سفارش‌گردانی
          </Link>
        )}
      >
        <p className="pad-dialog__hint">
          {decision === 'approve'
            ? 'فقط مبلغی را تأیید کنید که واقعاً دریافت شده است؛ پیش‌فرض همان مبلغ نقدی اعلام‌شده است و سهم کیف پول جدا از آن تسویه می‌شود.'
            : 'اعلام فعلی تأیید نمی‌شود. اگر بخشی از وجه نقد را واقعاً دریافت کرده‌اید، همان مبلغ را وارد کنید تا به‌عنوان دریافت جزئی مستقل ثبت شود.'}
        </p>

        {hasBreakdown ? (
          <div className="pad-dialog__breakdown">{breakdown}</div>
        ) : null}

        {decision === 'approve' ? (
          <form id="approve-payment-form" onSubmit={(event) => void submit(event)}>
            <label className="pad-dialog__label" htmlFor="approve-amount">
              مبلغ نقدی تأیید‌شده (تومان)
            </label>
            <AmountInput
              id="approve-amount"
              value={amount}
              onChange={setAmount}
              disabled={busy}
              required
            />
            {decision === 'approve' && approvedNow > declaredCash ? (
              <p className="pad-dialog__error" role="alert" data-testid="approve-over-declared-warning">
                هشدار: مبلغ تأیید‌شده (<Money value={approvedNow} />) از مبلغ نقدی اعلام‌شده
                (<Money value={declaredCash} />) بیشتر است. مازاد تأیید‌شده طبق قواعد سرور در
                تسویه/بیعانه به کیف پول مشتری منتقل می‌شود؛ لطفاً فقط در صورت تطبیق با رسید بانکی
                ادامه دهید.
              </p>
            ) : null}
            {declaredCash > 0 ? (
              <p className="pad-dialog__field-hint">
                {approvedNow > declaredCash
                  ? 'این مبلغ از مبلغ نقدی اعلام‌شده بیشتر است؛ مازاد تأیید‌شده در تسویه به کیف پول برمی‌گردد.'
                  : (
                    <>
                      این فیلد فقط وجه نقد است؛ مبلغ نقدی اعلامی <Money value={declaredCash} /> است.
                      اگر رسید بانکی مبلغ بیشتری نشان می‌دهد، همان مبلغ واقعی را ثبت کنید.
                    </>
                  )}
              </p>
            ) : null}
            {hasContext ? (
              <div className="pad-dialog__breakdown">
                <div className="pad-dialog__breakdown-row">
                  <span>مانده پس از این تأیید</span>
                  <strong><Money value={remainingAfterApprove} /></strong>
                </div>
                {outcome ? <p className="pad-dialog__field-hint">{outcome}</p> : null}
              </div>
            ) : null}

            <DialogDetails summary="توضیح و پیوست رسید (اختیاری)">
              <label className="pad-dialog__label" htmlFor="approve-note">
                توضیح (اختیاری)
              </label>
              <Textarea
                id="approve-note"
                rows={3}
                maxLength={2000}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                disabled={busy}
              />
              <div className="pad-dialog__receipts">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setFmOpen(true)}
                  disabled={busy}
                >
                  <Icon name="paperclip" size={16} />
                  پیوست فایل (اختیاری)
                </Button>
                <span>
                  {fileIds.length > 0 ? `${formatCountFa(fileIds.length)} رسید انتخاب شد` : 'بدون رسید تازه'}
                </span>
              </div>
            </DialogDetails>

            {error ? (
              <p className="pad-dialog__error" role="alert">
                {error}
              </p>
            ) : null}
          </form>
        ) : (
          <div className="pad-dialog__decision">
            <label className="pad-dialog__label" htmlFor="reject-received">
              مبلغ واقعی دریافت‌شده (تومان)
            </label>
            <AmountInput
              id="reject-received"
              value={received}
              onChange={setReceived}
              disabled={busy}
            />
            <p className="pad-dialog__field-hint">
              اگر هیچ مبلغی دریافت نشده، صفر را بگذارید. این مبلغ حداکثر تا مبلغ نقدی اعلامی
              (<Money value={declaredCash} />) است و به‌صورت دریافت جزئی مستقل ثبت می‌شود.
            </p>
            {walletShare > 0 ? (
              <p className="pad-dialog__field-hint pad-dialog__field-hint--cash">
                سهم کیف پول سفارش‌دهنده (<Money value={walletShare} />) فقط رزرو شده است؛ با ثبت
                این عدم تأیید آزاد می‌شود و به موجودی قابل‌استفادهٔ کیف پول برمی‌گردد. هیچ مبلغی
                از کیف پول قطعی کسر نمی‌شود.
              </p>
            ) : null}
            {hasContext ? (
              <div className="pad-dialog__breakdown">
                <div className="pad-dialog__breakdown-row">
                  <span>مانده پس از ثبت این دریافت</span>
                  <strong><Money value={remainingAfterReceipt} /></strong>
                </div>
              </div>
            ) : null}
            <label className="pad-dialog__label" htmlFor="reject-note">
              توضیح (اختیاری)
            </label>
            <Textarea
              id="reject-note"
              rows={3}
              maxLength={2000}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              disabled={busy}
            />
            {!receiptCheck.ok ? (
              <p className="pad-dialog__error" role="alert">
                {receiptCheck.reason}
              </p>
            ) : null}
            {error ? (
              <p className="pad-dialog__error" role="alert">
                {error}
              </p>
            ) : null}
            {outcome ? <p className="pad-dialog__field-hint">{outcome}</p> : null}
          </div>
        )}
      </FinancialDialog>
      <FileManagerModal
        open={fmOpen}
        onClose={() => setFmOpen(false)}
        config={{ role, title: 'مدیریت فایل‌ها' }}
        onSelect={onFilesSelected}
      />
    </>
  );
}
