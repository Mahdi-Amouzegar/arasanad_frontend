'use client';

/**
 * فاز ۱۲٫۶۶ بستهٔ ۷ — تب «تسویه مانده حساب» برای مشتری اعتباری.
 *
 * ⚠️ بدهی و موجودی کیف پول جدا نمایش داده می‌شوند و تا ثبت پرداخت واقعی و
 *    تأیید مدیر، بدهی کاهش نمی‌یابد. مبلغ پرداخت دلخواه است (کمتر/مساوی/بیشتر
 *    از بدهی) و محدودیت UI آن را به پرداخت کامل تبدیل نمی‌کند. هیچ انتخاب
 *    سفارشی برای پرداخت وجود ندارد؛ تخصیص FIFO در Backend انجام می‌شود.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { formatCountFa } from '@/lib/number-format.mjs';
import { useAuth } from '@/lib/account';
import { useAlert } from '@/components/ui/AlertProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Field';
import { AmountInput } from '@/components/ui/AmountInput';
import { JalaliDate } from '@/components/ui/JalaliDate';
import { Money } from '@/components/ui/Money';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  FileManagerModal,
  type FileManagerResult,
} from '@/components/files/FileManagerModal';
import { SettlementReportPanel } from './SettlementReportPanel';

interface SettlementInfo {
  summary: {
    customerId: string;
    displayName: string;
    creditEnabled: boolean;
    receivables: number;
    creditBalance: number;
    netDebt: number;
    walletAvailable: number;
    walletReserved: number;
    openInvoiceCount: number;
    lastSettlement: { at: string; amount: number; requestId: string | null; reference: string | null } | null;
  };
  lastSettlement: SettlementInfo['summary']['lastSettlement'];
  currentPeriod: {
    index: number;
    isCurrent: boolean;
    openingBalance: number;
    closingBalance: number;
    settlement: { at: string; amount: number } | null;
  } | null;
  periodCount: number;
  canPay: boolean;
  pendingPayments: Array<{
    id: string; declaredAmount: number; cashAmount: number; walletReserved: number;
    paymentReference: string; note: string | null; createdAt: string;
  }>;
  recentPayments: Array<{
    id: string; declared_amount: number; approved_amount: number | null;
    payment_reference: string; status: string; created_at: string; decided_at: string | null;
  }>;
  unitLabel?: string;
}

const STATUS_LABEL: Record<string, string> = {
  pending: 'در انتظار تأیید',
  approved: 'تأیید‌شده',
  rejected: 'ردشده',
  failed: 'ناموفق',
};

function statusTone(status: string): 'warning' | 'success' | 'danger' | 'neutral' {
  if (status === 'pending') return 'warning';
  if (status === 'approved') return 'success';
  if (status === 'rejected' || status === 'failed') return 'danger';
  return 'neutral';
}

export function CreditSettlementPanel() {
  const { user, authedRequest } = useAuth();
  const { showToast } = useAlert();
  const [info, setInfo] = useState<SettlementInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [walletAmount, setWalletAmount] = useState('0');
  const [note, setNote] = useState('');
  const [fileIds, setFileIds] = useState<string[]>([]);
  const [fmOpen, setFmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const nonceRef = useRef('');

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const data = await authedRequest<SettlementInfo>('/credit/me/settlement');
      setInfo(data);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'دریافت مانده حساب انجام نشد');
    } finally {
      setLoading(false);
    }
  }, [user, authedRequest]);

  useEffect(() => { void load(); }, [load]);

  const debt = info?.summary.receivables ?? 0;
  const walletAvailable = info?.summary.walletAvailable ?? 0;
  const unitLabel = info?.unitLabel ?? 'تومان';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cash = Math.max(0, Math.floor(Number(amount) || 0));
    const wallet = Math.max(0, Math.floor(Number(walletAmount) || 0));
    if (cash + wallet <= 0) {
      setError('مبلغ پرداخت باید بیشتر از صفر باشد');
      return;
    }
    if (fileIds.length === 0) {
      setError('پیوست رسید الزامی است');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const nonce = nonceRef.current || (nonceRef.current = `cs-${crypto.randomUUID().replace(/-/g, '')}`);
      const result = await authedRequest<{ paymentReference: string; status: string }>(
        '/credit/me/settlement/payments',
        {
          method: 'POST',
          body: {
            amount: cash,
            walletAmount: wallet,
            note: note.trim() || undefined,
            fileIds,
            clientNonce: nonce,
          },
        },
      );
      showToast({
        type: 'success',
        title: 'اعلام پرداخت تسویه ثبت شد',
        message: `شناسه پرداخت: ${result.paymentReference} — پس از تأیید مدیر بدهی به‌روز می‌شود.`,
      });
      setAmount('');
      setWalletAmount('0');
      setNote('');
      setFileIds([]);
      nonceRef.current = '';
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'اعلام پرداخت انجام نشد');
    } finally {
      setBusy(false);
    }
  }

  const message = useMemo(() => (
    <>
      بدهی شما <Money value={debt} /> است. موجودی کیف پول شما <Money value={walletAvailable} /> است
      و می‌توانید در صورت تمایل از آن برای پرداخت بدهی استفاده کنید.
      موجودی کیف پول تا زمانی که پرداخت واقعی از آن ثبت و به بدهی تخصیص نیابد، از بدهی کم نمی‌شود.
    </>
  ), [debt, walletAvailable]);

  if (loading && !info) return <Skeleton height={180} />;
  if (error && !info) {
    return (
      <div className="prj-alert" role="alert">
        <span>{error}</span>
        <Button size="sm" variant="ghost" onClick={() => { void load(); }}>تلاش دوباره</Button>
      </div>
    );
  }
  if (!info) return null;

  return (
    <div className="prj-stack">
      <Card>
        <CardHeader
          title="تسویه مانده حساب"
          actions={<Badge tone={debt > 0 ? 'warning' : 'success'}>{debt > 0 ? 'بدهی فعال' : 'تسویه'}</Badge>}
        />
        <CardBody>
          {error ? <div className="prj-alert" role="alert">{error}</div> : null}
          <div className="fin-stats">
            <div><span>مانده کل بدهی اعتباری</span><strong><Money value={debt} /></strong></div>
            <div><span>موجودی کیف پول (جدا از بدهی)</span><strong><Money value={walletAvailable} /></strong></div>
            <div><span>اعتبار داخلی مشتری</span><strong><Money value={info.summary.creditBalance} /></strong></div>
            <div>
              <span>تاریخ آخرین تسویه</span>
              <strong>
                {info.lastSettlement?.at
                  ? <JalaliDate value={info.lastSettlement.at} variant="date" />
                  : 'بدون تسویه'}
              </strong>
            </div>
          </div>
          <p className="prj-note">{message}</p>

          {info.currentPeriod ? (
            <div className="fin-stats">
              <div><span>دورهٔ جاری تسویه</span><strong>{(info.currentPeriod.index + 1).toLocaleString('fa-IR')}</strong></div>
              <div><span>مانده پایان دورهٔ جاری</span><strong><Money value={info.currentPeriod.closingBalance} /></strong></div>
              {info.currentPeriod.settlement ? (
                <div>
                  <span>آخرین تسویه در این دوره</span>
                  <strong><Money value={info.currentPeriod.settlement.amount} /></strong>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="prj-action-cell">
            <Button variant="outline" size="sm" onClick={() => setShowReport((value) => !value)}>
              {showReport ? 'بستن گزارش دوره‌ای' : 'مشاهدهٔ گزارش کامل و دوره‌های قبلی'}
            </Button>
          </div>

          {debt <= 0 ? (
            <p className="prj-note">در حال حاضر مانده بدهی قابل پرداختی ندارید.</p>
          ) : (
            <form className="fin-form" onSubmit={(event) => void submit(event)}>
              <h3>اعلام پرداخت مانده کل حساب</h3>
              <p className="prj-note">
                مبلغ دلخواه را وارد کنید؛ می‌تواند کمتر، مساوی یا بیشتر از بدهی باشد.
                پرداخت بیشتر از بدهی پس از تأیید مدیر، ابتدا بدهی را تسویه و مازاد را به کیف پول شما منتقل می‌کند.
                پرداخت بر مبنای مانده کل حساب است، نه انتخاب چند سفارش.
              </p>
              <label htmlFor="cs-cash">مبلغ پرداخت نقدی ({unitLabel} — واحد پایه)</label>
              <AmountInput id="cs-cash" value={amount} onChange={setAmount} />
              <label htmlFor="cs-wallet">استفاده از کیف پول ({unitLabel}) — اختیاری و با انتخاب صریح شما</label>
              <AmountInput id="cs-wallet" value={walletAmount} onChange={setWalletAmount} />
              <p className="prj-note">
                پیش‌فرض سهم کیف پول صفر است؛ کسر خودکار از کیف پول انجام نمی‌شود.
                موجودی آزاد کیف پول: <Money value={walletAvailable} />
              </p>
              <label htmlFor="cs-note">توضیح (اختیاری)</label>
              <Input id="cs-note" value={note} onChange={(event) => setNote(event.target.value)} />
              <Button type="button" variant="outline" size="sm" onClick={() => setFmOpen(true)}>
                پیوست رسید
              </Button>
              <span>{fileIds.length > 0 ? `${formatCountFa(fileIds.length)} رسید انتخاب شد` : 'رسید الزامی است'}</span>
              <Button type="submit" variant="primary" disabled={busy || fileIds.length === 0}>
                اعلام پرداخت تسویه
              </Button>
            </form>
          )}

          {info.pendingPayments.length > 0 ? (
            <div className="prj-note">
              <strong>در انتظار تأیید مدیر</strong>
              <ul>
                {info.pendingPayments.map((row) => (
                  <li key={row.id}>
                    شناسه {row.paymentReference} — مبلغ <Money value={row.declaredAmount} />
                    {row.walletReserved > 0 ? <> (شامل <Money value={row.walletReserved} /> از کیف پول)</> : null}
                    {' — '}<Badge tone="warning">در انتظار تأیید</Badge>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {info.recentPayments.length > 0 ? (
            <div className="prj-table-wrap">
              <table className="prj-table">
                <thead>
                  <tr>
                    <th scope="col">شناسه پرداخت</th>
                    <th scope="col">مبلغ اعلامی</th>
                    <th scope="col">مبلغ تأیید‌شده</th>
                    <th scope="col">وضعیت</th>
                    <th scope="col">تاریخ</th>
                  </tr>
                </thead>
                <tbody>
                  {info.recentPayments.map((row) => (
                    <tr key={row.id}>
                      <td>{row.payment_reference}</td>
                      <td><Money value={Number(row.declared_amount)} /></td>
                      <td>{row.approved_amount === null ? '—' : <Money value={Number(row.approved_amount)} />}</td>
                      <td><Badge tone={statusTone(row.status)}>{STATUS_LABEL[row.status] ?? row.status}</Badge></td>
                      <td><JalaliDate value={row.decided_at ?? row.created_at} variant="date" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </CardBody>
      </Card>

      {showReport ? <SettlementReportPanel onClose={() => setShowReport(false)} /> : null}

      <FileManagerModal
        open={fmOpen}
        onClose={() => setFmOpen(false)}
        config={{ role: 'customer', title: 'پیوست رسید تسویه' }}
        onSelect={(result: FileManagerResult) => {
          setFileIds((prev) => Array.from(new Set([...prev, ...result.files.map((file) => file.id)])).slice(0, 10));
          setFmOpen(false);
        }}
      />
    </div>
  );
}
