'use client';

/**
 * فاز ۱۲٫۱۵: پنجرهٔ اقدام سفارش (نرخ، بیعانه، تسویه، برگشت وجه).
 *
 * فاز ۱۲٫۴۹:
 *  - چیدمان از پوستهٔ مشترک `FinancialDialog` می‌آید؛ سربرگ ثابت، بدنهٔ
 *    اسکرول‌شو و دکمه‌های ثابت پایین.
 *  - مرحلهٔ بیعانه هم مثل تسویه از کیف پول و پرداخت ترکیبی پشتیبانی می‌کند؛
 *    هر دو مرحله از همان قانون خالص `paymentDeclaration` و همان هستهٔ سرور
 *    استفاده می‌کنند و فقط «مانده» و متن‌ها تفاوت دارند.
 */

import { useMemo, useRef, useState, type FormEvent } from 'react';
import { formatCountFa } from '@/lib/number-format.mjs';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/account';
import { useAlert } from '@/components/ui/AlertProvider';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Money } from '@/components/ui/Money';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { AmountInput } from '@/components/ui/AmountInput';
import {
  FileManagerModal,
  type FileManagerResult,
} from '@/components/files/FileManagerModal';
import { FinancialDialog, DialogDetails } from './FinancialDialog';
import type { ProjectAction, Project } from '@/lib/projects/api';
import {
  maxWalletSpend,
  paymentDeclaration,
  validateAmount,
} from '@/lib/finance/core.mjs';
import { createProjectsApi } from '@/lib/projects/api';
import { createNonce } from '@/lib/chat/core.mjs';
import { operationsHref } from '@/lib/activities/core.mjs';
import { ApprovePaymentDialog } from './ApprovePaymentDialog';

export interface ProjectActionDialogProps {
  action: ProjectAction;
  project: Project;
  role: 'admin' | 'customer';
  onClose: () => void;
  /** بازخوانی نما پس از اقدام موفق (همان سلول متن وضعیت شود). */
  onDone: () => void | Promise<void>;
}

const TITLES: Record<string, string> = {
  set_quote: 'تعیین نرخ و بیعانه',
  set_final_amount: 'ثبت مبلغ نهایی',
  declare_payment: 'اعلام واریز',
  approve_payment: 'تأیید واریز',
  request_refund: 'درخواست برگشت وجه',
  pay_from_wallet: 'واریز از کیف پول',
  pay_online: 'پرداخت آنلاین',
};

/** اقدام‌هایی که توضیح متنی می‌گیرند. */
function needsNote(intent: string): boolean {
  return intent === 'declare_payment' || intent === 'request_refund';
}

/** اقدام‌هایی که پیوست رسید می‌گیرند. */
function needsReceipt(intent: string): boolean {
  return intent === 'declare_payment' || intent === 'request_refund';
}

export function ProjectActionDialog({
  action,
  project,
  role,
  onClose,
  onDone,
}: ProjectActionDialogProps) {
  const router = useRouter();
  const { authedRequest } = useAuth();
  const { showToast } = useAlert();
  const intent = action.intent ?? '';
  const projectsApi = useMemo(() => createProjectsApi(authedRequest), [authedRequest]);
  const [pricingMode, setPricingMode] = useState<'total' | 'per_page'>(
    project.quoteMode ?? 'per_page',
  );
  const [pages, setPages] = useState(String(project.finalPages ?? 1));

  // فاز ۱۲٫۴۹: مرحلهٔ پرداخت از وضعیت سفارش خوانده می‌شود؛ بیعانه و تسویه
  // هر دو از یک قانون و یک رابط کاربری استفاده می‌کنند.
  const paymentStage: 'deposit' | 'final' | null = intent === 'declare_payment'
    ? project.status === 'awaiting_deposit'
      ? 'deposit'
      : project.status === 'awaiting_settlement' || project.status === 'awaiting_final_payment'
        ? 'final'
        : null
    : null;
  const isWalletStage = paymentStage !== null;

  const orderTotal = Number(
    paymentStage === 'deposit'
      ? (project.finance?.depositTarget ?? project.depositAmount ?? 0)
      : (project.finance?.finalTarget ?? 0),
  );
  // در مرحلهٔ بیعانه هیچ پرداخت نهایی وجود ندارد، پس `approvedTotal` همان
  // جمع تأیید‌شدهٔ بیعانه است و یک عدد برای هر دو مرحله کافی است.
  const orderPaid = Number(project.finance?.approvedTotal ?? 0);
  const stageRemaining = Math.max(0, orderTotal - orderPaid);
  const walletAvailable = Math.max(0, Number(project.walletAvailable ?? 0));

  const [amount, setAmount] = useState(
    intent === 'set_quote'
      ? String(
          (project.quoteMode === 'total'
            ? (project.quoteTotal ?? project.estimateAmount)
            : (project.quotedPricePerPage ?? project.basePricePerPage)) ?? '',
        )
      : intent === 'set_final_amount'
        ? String(
            project.quoteMode === 'total'
              ? (project.quoteTotal ?? action.amount ?? '')
              : (project.finalPricePerPage ??
                  project.quotedPricePerPage ??
                  action.amount ??
                  ''),
          )
        : isWalletStage
          ? String(action.amount ?? stageRemaining ?? '')
          : String(action.amount ?? ''),
  );
  const [depositAmount, setDepositAmount] = useState(
    String(
      action.amount ?? project.finance?.depositTarget ?? project.depositAmount ?? '',
    ),
  );
  const [note, setNote] = useState('');
  // سهم کیف پول یک انتخاب صریح است، پیش‌فرض صفر؛ هیچ مبلغی صرفاً به‌دلیل
  // کافی‌بودن موجودی به‌طور خودکار کسر نمی‌شود.
  const [walletAmount, setWalletAmount] = useState('0');
  const [fileIds, setFileIds] = useState<string[]>([]);
  const [fmOpen, setFmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // فاز ۱۲٫۵۱ (تکمیلی): یک کلید idempotency برای هر تلاشِ همین پنجره. اگر
  // پاسخ شبکه گم شود و کاربر دوباره بزند، همان کلید می‌رود و سرور همان
  // پرداخت قبلی را برمی‌گرداند؛ پرداخت دوم ساخته نمی‌شود.
  const submitNonce = useRef<string | null>(null);

  const title = useMemo(
    () =>
      intent === 'approve_payment'
        ? project.status === 'awaiting_settlement_confirmation'
          ? 'تأیید واریز تسویه'
          : project.status === 'awaiting_final_payment'
            ? 'تأیید واریز نهایی'
            : 'تأیید واریز بیعانه'
        : intent === 'declare_payment'
          ? paymentStage === 'deposit'
            ? 'اعلام واریز بیعانه'
            : 'اعلام تسویه'
          : (action.label ?? TITLES[intent] ?? 'اقدام مالی'),
    [intent, action.label, project.status, paymentStage],
  );
  const isFinalAmount = intent === 'set_final_amount';
  // سقف انتخاب کیف پول = کمینهٔ موجودی آزاد و ماندهٔ همان مرحله.
  const walletCap = maxWalletSpend(walletAvailable, stageRemaining);
  // همان قانون خالص سرور، در فرانت‌اند فقط برای نمایش/اعتبارسنجی: مبلغ نقدی
  // ورودی مستقل است و کیف پول فقط با انتخاب صریح برداشت می‌شود.
  const declaration = paymentDeclaration({
    remaining: stageRemaining,
    walletAvailable,
    requestedWallet: walletAmount.trim() === '' ? 0 : Number(walletAmount),
    declaredCash: amount.trim() === '' ? null : Number(amount),
  });
  const cashAmount = declaration.ok ? declaration.cashAmount : 0;
  const walletShare = declaration.ok ? declaration.walletSpend : 0;

  // فاز ۱۲٫۱۵-ج: تأیید مبلغ از هر محل همان پنجره‌ی مشترک را باز می‌کند.
  if (intent === 'approve_payment') {
    return (
      <ApprovePaymentDialog
        paymentRequestId={action.paymentRequestId ?? ''}
        defaultAmount={Number(action.amount ?? 0)}
        projectId={project.id}
        role={role}
        title={title}
        context={project.finance?.pendingPayment ?? null}
        onClose={onClose}
        onDone={onDone}
      />
    );
  }

  function onFilesSelected(result: FileManagerResult) {
    const ids = result.files.map((file) => file.id).filter(Boolean);
    setFileIds((prev) => Array.from(new Set([...prev, ...ids])).slice(0, 10));
    setFmOpen(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // فاز ۱۲٫۱۳-هـ: بیعانه مستقیماً در همان دیالوگ با توضیح، مبلغ و پیوست ثبت می‌شود.
    if (intent === 'set_quote') {
      const checkedRate = validateAmount(amount);
      if (!checkedRate.ok || !Number.isInteger(checkedRate.value)) {
        setError('نرخ هر صفحه باید عددی صحیح و مثبت باشد');
        return;
      }
      // فاز ۱۲٫۱۵-ب: توضیح نرخ کاملاً اختیاری است.
      const checkedDeposit = validateAmount(depositAmount);
      if (!checkedDeposit.ok || !Number.isInteger(checkedDeposit.value)) {
        setError('مبلغ بیعانه باید عددی صحیح و مثبت باشد');
        return;
      }
      if (pricingMode === 'total' && checkedDeposit.value >= checkedRate.value) {
        setError('مبلغ بیعانه باید کمتر از مبلغ کل سفارش باشد');
        return;
      }
      setBusy(true);
      setError(null);
      try {
        await projectsApi.submitQuote(
          project.id,
          checkedRate.value,
          note.trim(),
          checkedDeposit.value,
          pricingMode,
        );
        showToast({
          type: 'success',
          title,
          message: 'نرخ و مبلغ بیعانه ثبت شد؛ سفارش در انتظار پرداخت بیعانه است.',
        });
        onClose();
        await onDone();
        router.push(
          `/${role === 'admin' ? 'admin' : 'panel'}/projects/detail/?id=${encodeURIComponent(project.id)}`,
        );
      } catch (caught) {
        const message = caught instanceof Error ? caught.message : 'ثبت نرخ انجام نشد';
        setError(message);
        showToast({ type: 'error', title: 'ثبت نرخ انجام نشد', message });
      } finally {
        setBusy(false);
      }
      return;
    }
    // پرداخت آنلاین وارد مرکز پرداخت واحد می‌شود؛ مبلغ و مرجع توسط سرور محاسبه می‌گردد.
    if (intent === 'pay_online') {
      const stage = project.status === 'awaiting_final_payment' ? 'final' : 'deposit';
      const query = new URLSearchParams({
        purpose: 'order',
        projectId: project.id,
        stage,
      });
      onClose();
      router.push(`/panel/pay/?${query.toString()}`);
      return;
    }
    // در هر دو مرحله، مبلغ نقدی «مانده منهای سهم کیف پول» است و صفر بودنش
    // (پوشش کامل با کیف پول) خطا نیست؛ فقط سهم کیف پول در محدودهٔ مجاز
    // بررسی می‌گردد. فیلد نقدی خالی نباید بی‌صدا به «کل مانده» تبدیل شود.
    const checked = isWalletStage
      ? (amount.trim() === ''
          ? { ok: false as const, value: 0, reason: 'مبلغ پرداخت نقدی را وارد کنید' }
          : declaration.ok
            ? { ok: true as const, value: cashAmount, reason: null as string | null }
            : { ok: false as const, value: 0, reason: declaration.reason })
      : validateAmount(amount);
    if (!checked.ok) {
      setError(checked.reason);
      return;
    }
    // الزام پیوست فایل فقط سرور تصمیم می‌گیرد (ممکن است سفارش‌دهنده پیش‌تر
    // رسید الصاق کرده باشد)؛ فرانت‌اند در این باره قانونی تکرار نمی‌کند.
    setBusy(true);
    setError(null);
    try {
      let path = '';
      if (!submitNonce.current) submitNonce.current = createNonce();
      const clientNonce = submitNonce.current;
      let body: Record<string, unknown> = { amount: checked.value, clientNonce };
      if (intent === 'declare_payment') {
        path = `/projects/${encodeURIComponent(project.id)}/payment-requests`;
        body = {
          amount: checked.value,
          note,
          fileIds,
          clientNonce,
          // سهم کیف پول همیشه صریح فرستاده می‌شود (حتی صفر) تا سرور آن را
          // «انتخاب مشتری» بداند و دوباره محاسبه/اعتبارسنجی کند.
          ...(isWalletStage ? { walletAmount: walletShare } : {}),
        };
      } else if (intent === 'approve_payment') {
        if (!action.paymentRequestId) throw new Error('شناسه درخواست پرداخت یافت نشد');
        path = `/payment-requests/${encodeURIComponent(action.paymentRequestId)}/approve`;
        body = { amount: checked.value, fileIds };
      } else if (intent === 'pay_from_wallet') {
        path = `/projects/${encodeURIComponent(project.id)}/pay-from-wallet`;
      } else if (intent === 'set_final_amount') {
        path = `/projects/${encodeURIComponent(project.id)}/final-amount`;
        if (project.quoteMode !== 'total') {
          body = { pages: Number(pages), pricePerPage: checked.value };
        }
      } else if (intent === 'request_refund') {
        path = `/projects/${encodeURIComponent(project.id)}/refunds`;
        body = { amount: checked.value, kind: 'bank' };
      } else if (intent === 'pay_online') {
        throw new Error(
          'پرداخت آنلاین تا اتصال درگاه غیرفعال است؛ از ریل دستی یا کیف پول استفاده کنید.',
        );
      } else {
        throw new Error('اقدام ناشناخته است');
      }
      await authedRequest(path, { method: 'POST', body });
      // تلاش موفق پایان یافت؛ تلاش بعدی (پنجرهٔ تازه) کلید تازه می‌گیرد.
      submitNonce.current = null;
      showToast({
        type: 'success',
        title,
        message: 'اقدام ثبت شد و کارت آن در سابقه عملیات سفارش قرار گرفت.',
      });
      onClose();
      await onDone();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : `${title} انجام نشد`;
      setError(message);
      showToast({ type: 'error', title: `${title} انجام نشد`, message });
    } finally {
      setBusy(false);
    }
  }

  const footer = (
    <div className="pad-dialog__actions">
      <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={busy}>
        انصراف
      </Button>
      {/* صفر بودن مبلغ نقدی هنگام پوشش کامل با کیف پول مانع ثبت نیست؛ فقط
          مبلغ نامعتبر یا سهم کیف پول خارج از سقف. */}
      <Button
        type="submit"
        form="project-action-form"
        variant="primary"
        size="sm"
        disabled={busy || (isWalletStage ? !declaration.ok : !amount)}
      >
        {busy ? 'در حال ثبت…' : 'ثبت اقدام'}
      </Button>
    </div>
  );

  return (
    <>
      <FinancialDialog
        title={title}
        subtitle={`${project.code} — ${project.name}`}
        onClose={onClose}
        dismissible={!fmOpen}
        footer={footer}
        footerLink={(
          <Link className="fin-dialog__link" href={operationsHref(role, project.id)}>
            مشاهده سفارش‌گردانی
          </Link>
        )}
      >
        <form id="project-action-form" onSubmit={(event) => void submit(event)}>
          {intent === 'set_quote' ? (
            <>
              <label className="pad-dialog__label" htmlFor="pad-mode">
                نوع نرخ‌گذاری
              </label>
              <Select
                id="pad-mode"
                value={pricingMode}
                onChange={(event) => {
                  const next = event.target.value === 'total' ? 'total' : 'per_page';
                  setPricingMode(next);
                  setAmount(
                    String(
                      next === 'total'
                        ? (project.quoteTotal ?? project.estimateAmount ?? '')
                        : (project.quotedPricePerPage ?? project.basePricePerPage ?? ''),
                    ),
                  );
                }}
                disabled={busy}
              >
                <option value="per_page">قیمت هر صفحه</option>
                <option value="total">قیمت کلی</option>
              </Select>
            </>
          ) : null}
          {isWalletStage ? (
            <>
              <div className="pad-dialog__breakdown">
                <div className="pad-dialog__breakdown-row pad-dialog__breakdown-row--total">
                  <span>
                    {paymentStage === 'deposit' ? 'ماندهٔ بیعانه' : 'ماندهٔ قابل تسویه'}
                  </span>
                  <strong>
                    <Money value={stageRemaining} />
                  </strong>
                </div>
                <div className="pad-dialog__breakdown-row">
                  <span>موجودی آزاد کیف پول</span>
                  <strong>
                    <Money value={walletAvailable} />
                  </strong>
                </div>
              </div>

              <label className="pad-dialog__label" htmlFor="pad-cash">
                مبلغ پرداخت نقدی (تومان)
              </label>
              <AmountInput
                id="pad-cash"
                value={amount}
                onChange={setAmount}
                disabled={busy}
              />
              <p className="pad-dialog__field-hint">
                پیش‌فرض برابر ماندهٔ همین مرحله است؛ اگر مبلغ دیگری واریز کرده‌اید همان را وارد کنید.
              </p>

              <label className="pad-dialog__label" htmlFor="pad-wallet">
                برداشت از کیف پول (تومان) — اختیاری
              </label>
              <AmountInput
                id="pad-wallet"
                value={walletAmount}
                onChange={setWalletAmount}
                disabled={busy}
              />
              <button
                type="button"
                className="pad-dialog__wallet-fill"
                onClick={() => {
                  if (walletCap <= 0) return;
                  setWalletAmount(String(walletCap));
                  setAmount(String(Math.max(0, stageRemaining - walletCap)));
                }}
                disabled={busy || walletCap <= 0}
              >
                <Icon name="wallet" size={16} />
                <span>پرداخت کل مانده از کیف پول</span>
              </button>
              {walletCap > 0 && walletCap < stageRemaining ? (
                <p className="pad-dialog__field-hint">
                  موجودی کیف پول برای پوشش کل مانده کافی نیست؛ باقی‌مانده به‌صورت نقدی می‌ماند.
                </p>
              ) : null}

              <div className="pad-dialog__breakdown">
                <div className="pad-dialog__breakdown-row">
                  <span>سقف قابل انتخاب از کیف پول</span>
                  <strong>
                    <Money value={walletCap} />
                  </strong>
                </div>
                <div className="pad-dialog__breakdown-row">
                  <span>جمع اعلام‌شده (نقد + کیف پول)</span>
                  <strong>
                    <Money value={declaration.ok ? declaration.total : 0} />
                  </strong>
                </div>
                {declaration.ok && declaration.surplus > 0 ? (
                  <p className="pad-dialog__field-hint">
                    این مبلغ از ماندهٔ سفارش بیشتر است؛ مازاد آن پس از تأیید مدیر به کیف پول شما برمی‌گردد.
                  </p>
                ) : null}
                {declaration.ok && declaration.shortfall > 0 ? (
                  <p className="pad-dialog__field-hint">
                    این مبلغ کمتر از مانده است؛ پس از تأیید مدیر، اعلام پرداخت باقی‌مانده لازم می‌شود.
                  </p>
                ) : null}
              </div>
              {!declaration.ok ? (
                <p className="pad-dialog__error" role="alert">
                  {declaration.reason}
                </p>
              ) : null}

              <DialogDetails summary="جزئیات مالی سفارش">
                <div className="pad-dialog__breakdown">
                  <div className="pad-dialog__breakdown-row">
                    <span>
                      {paymentStage === 'deposit' ? 'مبلغ موردنیاز بیعانه' : 'مبلغ کل سفارش'}
                    </span>
                    <strong>
                      <Money value={orderTotal} />
                    </strong>
                  </div>
                  <div className="pad-dialog__breakdown-row">
                    <span>جمع پرداختی‌های پیشین این سفارش</span>
                    <strong>
                      <Money value={orderPaid} />
                    </strong>
                  </div>
                  <div className="pad-dialog__breakdown-row">
                    <span>ماندهٔ قابل پرداخت</span>
                    <strong>
                      <Money value={stageRemaining} />
                    </strong>
                  </div>
                  <div className="pad-dialog__breakdown-row">
                    <span>سهم کیف پول در این اعلام</span>
                    <strong>
                      <Money value={walletShare} />
                    </strong>
                  </div>
                  <div className="pad-dialog__breakdown-row">
                    <span>مبلغ نقدی در این اعلام</span>
                    <strong>
                      <Money value={cashAmount} />
                    </strong>
                  </div>
                </div>
              </DialogDetails>
            </>
          ) : (
            <>
              <label className="pad-dialog__label" htmlFor="pad-amount">
                {intent === 'set_quote'
                  ? pricingMode === 'total'
                    ? 'مبلغ کل (تومان)'
                    : 'قیمت هر صفحه (تومان)'
                  : isFinalAmount
                    ? project.quoteMode === 'total'
                      ? 'مبلغ کل (تومان)'
                      : 'قیمت هر صفحه (تومان)'
                    : 'مبلغ (تومان)'}
              </label>
              {isFinalAmount && project.quoteMode !== 'total' ? (
                <>
                  <label className="pad-dialog__label" htmlFor="pad-pages">
                    تعداد صفحات فایل نهایی
                  </label>
                  <Input
                    id="pad-pages"
                    type="number"
                    min={1}
                    step={1}
                    inputMode="numeric"
                    value={pages}
                    onChange={(event) => setPages(event.target.value)}
                    disabled={busy}
                    required
                  />
                </>
              ) : null}
              <AmountInput
                id="pad-amount"
                value={amount}
                onChange={setAmount}
                disabled={busy}
                required
              />
            </>
          )}
          {intent === 'set_quote' ? (
            <>
              <label className="pad-dialog__label" htmlFor="pad-deposit">
                مبلغ بیعانه (تومان) — مستقل از نوع نرخ‌گذاری
              </label>
              <AmountInput
                id="pad-deposit"
                value={depositAmount}
                onChange={setDepositAmount}
                disabled={busy}
                required
              />
            </>
          ) : null}
          {needsNote(intent) ? (
            <>
              <label className="pad-dialog__label" htmlFor="pad-note">
                توضیح
              </label>
              <Textarea
                id="pad-note"
                rows={3}
                maxLength={2000}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                disabled={busy}
              />
            </>
          ) : null}
          {needsReceipt(intent) ? (
            <div className="pad-dialog__receipts">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setFmOpen(true)}
                disabled={busy}
              >
                <Icon name="paperclip" size={16} />
                پیوست فایل
              </Button>
              <span>
                {fileIds.length > 0
                  ? `${formatCountFa(fileIds.length)} رسید انتخاب شد`
                  : 'بدون رسید تازه'}
              </span>
            </div>
          ) : null}
          {error ? (
            <p className="pad-dialog__error" role="alert">
              {error}
            </p>
          ) : null}
        </form>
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
