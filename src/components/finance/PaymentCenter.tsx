'use client';

/**
 * فاز ۱۰٫۵ — مرکز پرداخت واحد: دو مقصد × دو ریل.
 *
 * مبلغ، شناسه پرداخت آراسند و بانک مقصد همیشه از سرور می‌آیند. ریل آنلاین تا فعال شدن
 * پرچم سرور دکمه‌ی بی‌اثر ندارد و پیام روشن نشان می‌دهد.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { formatCountFa } from '@/lib/number-format.mjs';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/account';
import { useAlert } from '@/components/ui/AlertProvider';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Input, Select } from '@/components/ui/Field';
import { AmountInput } from '@/components/ui/AmountInput';
import { Money } from '@/components/ui/Money';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  FileManagerModal,
  type FileManagerResult,
} from '@/components/files/FileManagerModal';
import { MyPaymentReferences } from '@/components/finance/PaymentReferencesPanel';
import { CreditSettlementPanel } from '@/components/finance/CreditSettlementPanel';
import {
  createFinanceApi,
  type PaymentConfig,
  type PaymentIntent,
  type PaymentPurpose,
  type SavedPaymentReference,
} from '@/lib/finance/api';
import {
  parsePaymentQuery,
  PURPOSE_LABELS,
  railEnabled,
  referenceNotice,
  RAIL_LABELS,
  resultStateFromStatus,
  RESULT_LABELS,
} from '@/lib/finance/payment-center.mjs';
import type { Project } from '@/lib/projects/api';
import { createProjectsApi } from '@/lib/projects/api';

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'عملیات پرداخت انجام نشد';
}

/** خروجی استاتیک نمی‌تواند searchParams را روی سرور بخواند؛ پارامترها پس از mount خوانده می‌شوند. */
function useClientSearch(): string {
  const [search, setSearch] = useState('');
  useEffect(() => {
    setSearch(window.location.search);
  }, []);
  return search;
}

export function PaymentCenter() {
  const router = useRouter();
  const { authedRequest } = useAuth();
  const { showToast } = useAlert();
  const api = useMemo(() => createFinanceApi(authedRequest), [authedRequest]);
  const projectsApi = useMemo(() => createProjectsApi(authedRequest), [authedRequest]);
  const clientSearch = useClientSearch();
  const initial = useMemo(() => parsePaymentQuery(clientSearch), [clientSearch]);

  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [saved, setSaved] = useState<SavedPaymentReference[]>([]);
  const [purpose, setPurpose] = useState<PaymentPurpose>(initial.purpose ?? 'wallet_topup');
  const [projectId, setProjectId] = useState(initial.projectId ?? '');
  const [stage, setStage] = useState<'deposit' | 'final'>(initial.stage ?? 'deposit');
  const [topupAmount, setTopupAmount] = useState('100000');
  // فاز ۱۲٫۵۶: مبلغ نقدی و کیف پول در تب «پرداخت سفارش جاری» قابل ویرایش‌اند.
  const [cashAmount, setCashAmount] = useState('');
  const [walletShare, setWalletShare] = useState('0');
  const [payable, setPayable] = useState<{
    stage: 'deposit' | 'final' | null;
    remaining: number;
    wallet: { available: number; reserved: number };
  } | null>(null);
  const [intent, setIntent] = useState<PaymentIntent | null>(null);
  const [fileIds, setFileIds] = useState<string[]>([]);
  const [selectedReference, setSelectedReference] = useState<string | null>(null);
  const [refLabel, setRefLabel] = useState('');
  const [refValue, setRefValue] = useState('');
  const [fmOpen, setFmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const nonceRef = useRef<string>('');
  const [error, setError] = useState<string | null>(null);
  // فاز ۱۲٫۶۶ بستهٔ ۷: تب سوم «تسویه مانده حساب» فقط برای مشتری اعتباری/دارای بدهی.
  const [tab, setTab] = useState<'pay' | 'settlement'>('pay');
  const [settlementAvailable, setSettlementAvailable] = useState(false);

  useEffect(() => {
    if (!settlementAvailable) return;
    if (new URLSearchParams(clientSearch).get('tab') === 'settlement') setTab('settlement');
  }, [settlementAvailable, clientSearch]);

  useEffect(() => {
    let alive = true;
    void authedRequest<{
      summary: { creditEnabled: boolean; receivables: number };
      periodCount: number;
    }>('/credit/me/settlement')
      .then((data) => {
        if (!alive) return;
        setSettlementAvailable(
          Boolean(data.summary?.creditEnabled || (data.summary?.receivables ?? 0) > 0 || (data.periodCount ?? 0) > 0),
        );
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [authedRequest]);

  useEffect(() => {
    if (!clientSearch) return;
    if (initial.purpose) setPurpose(initial.purpose);
    if (initial.projectId) setProjectId(initial.projectId);
    if (initial.stage) setStage(initial.stage);
    setIntent(null);
    setError(null);
  }, [clientSearch, initial.purpose, initial.projectId, initial.stage]);

  const loadSaved = useCallback(() => {
    void api.listPaymentReferences()
      .then((data) => setSaved(data.references))
      .catch(() => undefined);
  }, [api]);

  useEffect(() => {
    let alive = true;
    void api.paymentConfig()
      .then((data) => { if (alive) setConfig(data); })
      .catch((caught) => { if (alive) setError(errorText(caught)); });
    void projectsApi.listProjects({ limit: 100 })
      .then((data) => { if (alive) setProjects(data); })
      .catch(() => undefined);
    loadSaved();
    return () => { alive = false; };
  }, [api, projectsApi, loadSaved]);

  const payableProjects = projects.filter((project) =>
    project.status === 'awaiting_deposit'
    || project.status === 'awaiting_final_payment'
    || project.status === 'awaiting_settlement',
  );

  /**
   * فاز ۱۲٫۵۶ (اصلاح بازبینی بصری): اگر کاربر فقط یک سفارش قابل پرداخت دارد،
   * همان به‌صورت پیش‌فرض انتخاب می‌شود تا تب «پرداخت سفارش جاری» بدون یک کلیک
   * اضافی، مبلغ نقدی و سهم کیف پول را نشان دهد. انتخاب صریح کاربر هرگز
   * بازنویسی نمی‌شود و این اثر تنها یک‌بار اجرا می‌شود.
   */
  const autoSelected = useRef(false);
  useEffect(() => {
    if (autoSelected.current || projectId) return;
    if (payableProjects.length !== 1) return;
    const only = payableProjects[0];
    if (!only) return;
    autoSelected.current = true;
    setProjectId(only.id);
    setStage(
      only.status === 'awaiting_final_payment' || only.status === 'awaiting_settlement'
        ? 'final'
        : 'deposit',
    );
  }, [payableProjects, projectId]);

  function selectPurpose(next: PaymentPurpose) {
    setPurpose(next);
    setIntent(null);
    setError(null);
  }

  /** مبلغ پیش‌فرض از سرور می‌آید؛ کاربر می‌تواند آن را کم یا زیاد کند. */
  useEffect(() => {
    if (purpose === 'wallet_topup' || !projectId) {
      setPayable(null);
      return undefined;
    }
    let alive = true;
    void api.getPayable(projectId)
      .then((data) => {
        if (!alive) return;
        setPayable(data);
        setCashAmount(String(data.remaining));
        setWalletShare('0');
        if (data.stage) setStage(data.stage);
      })
      .catch(() => {
        if (alive) setPayable(null);
      });
    return () => { alive = false; };
  }, [api, purpose, projectId]);

  async function start(rail: 'manual' | 'online') {
    if (purpose !== 'wallet_topup' && !projectId) {
      setError('برای پرداخت سفارش، ابتدا سفارش را انتخاب کنید');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      // ⚠️ فاز ۱۲٫۵۶: برای واریز دستیِ سفارش، همان مسیر پنجره‌های صفحهٔ سفارش
      // استفاده می‌شود تا منطق کیف پول، رزرو، مازاد و اعتبارسنجی یکی باشد.
      if (purpose !== 'wallet_topup' && rail === 'manual') {
        const cash = Math.max(0, Math.floor(Number(cashAmount) || 0));
        const wallet = Math.max(0, Math.floor(Number(walletShare) || 0));
        const declared = await api.declarePayment(projectId, {
          amount: cash,
          walletAmount: wallet,
          note: 'اعلام از صفحهٔ پرداخت',
          fileIds,
          clientNonce: nonceRef.current || (nonceRef.current = `pay-${Date.now().toString(36)}`),
        });
        setIntent(null);
        showToast({
          type: 'success',
          title: 'اعلام پرداخت ثبت شد',
          message: `شناسه پرداخت آراسند: ${declared.paymentReference}`,
        });
        setCashAmount(String(payable?.remaining ?? ''));
        setWalletShare('0');
        setFileIds([]);
        nonceRef.current = '';
        return;
      }
      const created = await api.createPaymentIntent({
        purpose,
        rail,
        projectId: purpose === 'wallet_topup' ? null : projectId,
        stage: purpose === 'wallet_topup' ? undefined : stage,
        amount: purpose === 'wallet_topup' ? Number(topupAmount) : undefined,
      });
      setIntent(created);
      setFileIds([]);
      if (rail === 'online') {
        if (created.redirectUrl) {
          window.location.assign(created.redirectUrl);
          return;
        }
        router.push(`/panel/pay/result/?id=${encodeURIComponent(created.intentId)}&status=pending`);
      }
    } catch (caught) {
      setError(errorText(caught));
      showToast({ type: 'error', title: 'آغاز پرداخت انجام نشد', message: errorText(caught) });
    } finally {
      setBusy(false);
    }
  }

  async function finishManual(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!intent) return;
    if (fileIds.length === 0) {
      setError('پیوست رسید الزامی است');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.attachPaymentReceipt(intent.intentId, fileIds, selectedReference ?? undefined);
      showToast({
        type: 'success', title: 'اعلام واریز ثبت شد',
        message: 'پس از بررسی رسید توسط مدیر، نتیجه در همین صفحه دیده می‌شود.',
      });
      router.push(`/panel/pay/result/?id=${encodeURIComponent(intent.intentId)}&status=pending`);
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  async function saveReference(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await api.savePaymentReference({
        label: refLabel, reference: refValue, bankName: config?.bankName,
      });
      setRefLabel('');
      setRefValue('');
      showToast({
        type: 'success', title: 'مرجع بانکی ذخیره شد',
        message: `فقط ${result.referenceMask} نگهداری شد و مقدار کامل ذخیره نشد.`,
      });
      loadSaved();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  const onlineEnabled = Boolean(config?.onlineEnabled);
  // A4-1: فقط `rail` ذخیره‌شدهٔ زمان ساخت intent مبنای پیام است؛ پرچم فعلی درگاه
  // نباید با سابقهٔ یک intent قدیمی مخلوط شود.
  const notice = intent ? referenceNotice(intent.rail, intent.expiresAt) : null;

  return (
    <div className="prj-stack">
      {error ? <div className="prj-alert" role="alert"><Icon name="alert" size={18} /><span>{error}</span></div> : null}

      <Card>
        <CardHeader title="پرداخت و شارژ" actions={<Icon name="card" size={20} />} />
        <CardBody>
          <p className="prj-note">
            مقصد پرداخت را انتخاب کنید؛ مبلغ و شناسه پرداخت آراسند توسط سرور تعیین می‌شود.
            تعیین نرخ و مبلغ نهایی همیشه توسط مدیر انجام می‌شود و پرداخت آنلاین
            فقط تأیید واریز را خودکار می‌کند.
          </p>
          <div className="pay-cards">
            <button
              type="button"
              className={`pay-card${tab === 'pay' && purpose === 'wallet_topup' ? ' pay-card--active' : ''}`}
              onClick={() => { setTab('pay'); selectPurpose('wallet_topup'); }}
            >
              <Icon name="wallet" size={24} />
              <strong>شارژ کیف پول مجازی</strong>
              <span>اعتبار مستقیم کیف پول، بدون سفارش</span>
            </button>
            <button
              type="button"
              className={`pay-card${tab === 'pay' && purpose !== 'wallet_topup' ? ' pay-card--active' : ''}`}
              onClick={() => { setTab('pay'); selectPurpose('order_deposit'); }}
            >
              <Icon name="file" size={24} />
              <strong>پرداخت سفارش جاری</strong>
              <span>بیعانه یا تسویه نهایی همان سفارش</span>
            </button>
            {settlementAvailable ? (
              <button
                type="button"
                className={`pay-card${tab === 'settlement' ? ' pay-card--active' : ''}`}
                onClick={() => { setTab('settlement'); setIntent(null); setError(null); }}
              >
                <Icon name="receipt" size={24} />
                <strong>تسویه مانده حساب</strong>
                <span>پرداخت مانده کل بدهی اعتباری با مبلغ دلخواه</span>
              </button>
            ) : null}
          </div>
        </CardBody>
      </Card>

      {tab === 'settlement' ? <CreditSettlementPanel /> : null}

      {tab === 'pay' ? (<>
      <Card>
        <CardHeader title={PURPOSE_LABELS[purpose]} />
        <CardBody>
          {purpose === 'wallet_topup' ? (
            <div className="fin-form">
              <label htmlFor="pay-amount">مبلغ شارژ (تومان)</label>
              <AmountInput
                id="pay-amount"
                value={topupAmount}
                onChange={setTopupAmount}
              />
            </div>
          ) : (
            <div className="fin-form">
              {!config ? <Skeleton height={44} /> : (
                <>
                  <label htmlFor="pay-project">سفارش</label>
                  <Select
                    id="pay-project" value={projectId}
                    onChange={(event) => {
                      const next = payableProjects.find((item) => item.id === event.target.value);
                      setProjectId(event.target.value);
                      setStage(
                        next?.status === 'awaiting_final_payment' || next?.status === 'awaiting_settlement'
                          ? 'final'
                          : 'deposit',
                      );
                    }}
                  >
                    <option value="">انتخاب سفارش</option>
                    {payableProjects.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.code} — {project.name}
                      </option>
                    ))}
                  </Select>
                  <label htmlFor="pay-stage">مرحله</label>
                  <Select
                    id="pay-stage" value={stage}
                    onChange={(event) => setStage(event.target.value === 'final' ? 'final' : 'deposit')}
                  >
                    <option value="deposit">بیعانه</option>
                    <option value="final">تسویه نهایی</option>
                  </Select>

                  {/* فاز ۱۲٫۵۶: مبلغ نقدی و سهم کیف پول، هر دو قابل ویرایش. */}
                  {payable ? (
                    <>
                      <p className="prj-note">
                        ماندهٔ قابل پرداخت این مرحله: <Money value={payable.remaining} />
                        {' · '}
                        کیف پول آزاد: <Money value={payable.wallet.available} />
                      </p>
                      <label htmlFor="pay-cash">مبلغ نقدی (تومان)</label>
                      <AmountInput id="pay-cash" value={cashAmount} onChange={setCashAmount} />
                      <label htmlFor="pay-wallet">پرداخت از کیف پول (تومان)</label>
                      <AmountInput id="pay-wallet" value={walletShare} onChange={setWalletShare} />
                      <p className="prj-note">
                        پیش‌فرض کیف پول صفر است؛ فقط با انتخاب صریح شما استفاده می‌شود.
                        سرور مبلغ و مازاد را نهایی اعتبارسنجی می‌کند.
                      </p>
                    </>
                  ) : null}
                </>
              )}
            </div>
          )}

          <div className="pay-rails">
            <Button variant="primary" disabled={busy} onClick={() => void start('manual')}>
              <Icon name="bank" size={16} /> {RAIL_LABELS.manual}
            </Button>
            <Button
              variant="outline" disabled={busy || !railEnabled('online', onlineEnabled)}
              onClick={() => void start('online')}
              title={onlineEnabled ? '' : 'در انتظار اتصال درگاه'}
            >
              <Icon name="card" size={16} /> {RAIL_LABELS.online}
            </Button>
          </div>
          {!onlineEnabled ? (
            <p className="prj-note">پرداخت آنلاین در انتظار اتصال درگاه است؛ از واریز دستی استفاده کنید.</p>
          ) : null}
        </CardBody>
      </Card>

      {intent ? (
        <Card>
          <CardHeader title="شناسه پرداخت آراسند" actions={<Icon name="receipt" size={20} />} />
          <CardBody>
            <div className="fin-stats">
              <div><span>مبلغ</span><strong><Money value={intent.amount} /></strong></div>
              <div><span>بانک مقصد</span><strong>{intent.bankName}</strong></div>
            </div>
            <div className="pay-reference">
              <code>{intent.paymentReference}</code>
              <Button
                size="sm" variant="ghost"
                onClick={() => void navigator.clipboard.writeText(intent.paymentReference)}
              >
                <Icon name="copy" size={16} /> کپی شناسه پرداخت
              </Button>
            </div>
            <p className="prj-note">
              این شناسه توسط آراسند برای شناسایی درخواست پرداخت ایجاد شده و با شماره مرجع بانکی متفاوت است. نیازی به درج آن در توضیحات واریز بانکی نیست.
            </p>
            {notice?.kind === 'manual' ? (
              <p className="prj-note">{notice.text}</p>
            ) : null}
            {notice?.kind === 'expiry' && notice.expiresAt ? (
              <p className="prj-note">اعتبار تا {new Date(notice.expiresAt).toLocaleString('fa-IR')} معتبر است.</p>
            ) : null}

            {saved.length > 0 ? (
              <fieldset className="pay-saved">
                <legend>استفاده از مرجع بانکی ذخیره‌شده</legend>
                {saved.map((row) => (
                  <label key={row.id}>
                    <input
                      type="checkbox" checked={selectedReference === row.id}
                      onChange={() => setSelectedReference(selectedReference === row.id ? null : row.id)}
                    />
                    {row.label} — {row.referenceMask} {row.bankName ? `(${row.bankName})` : ''}
                  </label>
                ))}
              </fieldset>
            ) : null}

            <form className="fin-form" onSubmit={(event) => void finishManual(event)}>
              <Button type="button" variant="outline" size="sm" onClick={() => setFmOpen(true)}>
                <Icon name="paperclip" size={16} /> پیوست رسید
              </Button>
              <span>{fileIds.length > 0 ? `${formatCountFa(fileIds.length)} رسید انتخاب شد` : 'رسید الزامی است'}</span>
              <Button type="submit" variant="primary" size="sm" disabled={busy || fileIds.length === 0}>
                اعلام واریز
              </Button>
            </form>
          </CardBody>
        </Card>
      ) : null}

      <MyPaymentReferences />

      <Card>
        <CardHeader title="مراجع بانکی ذخیره‌شده" />
        <CardBody>
          <form className="fin-form" onSubmit={(event) => void saveReference(event)}>
            <Input aria-label="برچسب مرجع بانکی" placeholder="برچسب" value={refLabel} onChange={(e) => setRefLabel(e.target.value)} required />
            <Input aria-label="مرجع بانکی" placeholder="مرجع بانکی" value={refValue} onChange={(e) => setRefValue(e.target.value)} required />
            <Button type="submit" size="sm" variant="outline" disabled={busy}>ذخیره مرجع بانکی</Button>
          </form>
          <p className="prj-note">تنها آخرین چهار رقم/حرف مرجع بانکی ذخیره می‌شود؛ شماره کارت و CVV هرگز ذخیره نمی‌شوند.</p>
        </CardBody>
      </Card>

      <Link href="/panel/wallet/" className="pad-dialog__link">بازگشت به کیف پول</Link>

      <FileManagerModal
        open={fmOpen}
        onClose={() => setFmOpen(false)}
        config={{ role: 'customer', title: 'پیوست رسید پرداخت' }}
        onSelect={(result: FileManagerResult) => {
          setFileIds((prev) => Array.from(new Set([...prev, ...result.files.map((file) => file.id)])).slice(0, 10));
          setFmOpen(false);
        }}
      />
      </>) : null}
    </div>
  );
}

export function PaymentResult() {
  const search = useClientSearch();
  const params = new URLSearchParams(search);
  const status = params.get('status') ?? 'pending';
  const state = resultStateFromStatus(status);
  const id = params.get('id') ?? '';

  return (
    <Card>
      <CardHeader title={RESULT_LABELS[state]} />
      <CardBody>
        <div className={`pay-result pay-result--${state}`}>
          <Icon name={state === 'success' ? 'checkCircle' : state === 'failed' ? 'alert' : 'clock'} size={34} />
          <p>
            {state === 'success'
              ? 'پرداخت تأیید و مبلغ مطابق مقصد، اعتبار یا امانی سفارش شد.'
              : state === 'failed'
                ? 'پرداخت تأیید نشد. شناسه پرداخت آراسند را بررسی و دوباره اقدام کنید.'
                : 'رسید شما ثبت شد و در انتظار بررسی مدیر است.'}
          </p>
          {id ? <code>{id}</code> : null}
          <div className="prj-action-cell">
            <Link href="/panel/pay/" className="btn btn--outline btn--sm">بازگشت به پرداخت</Link>
            <Link href="/panel/projects/operations/" className="btn btn--ghost btn--sm">مشاهده عملیات</Link>
          </div>
        </div>
      </CardBody>
    </Card>
  );
}
