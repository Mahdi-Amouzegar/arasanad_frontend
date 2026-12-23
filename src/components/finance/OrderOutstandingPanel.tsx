'use client';

/**
 * فاز ۱۲٫۶۶ بستهٔ ۷ — پرداخت بدهی سفارش نقدی پس از افزایش مبلغ توسط مدیر.
 *
 * ⚠️ این مسیر از تب «تسویه مانده حساب اعتباری» مستقل است؛ مبلغ بدهی از
 *    Backend برای همین سفارش خوانده می‌شود و به سفارش دیگری متصل نمی‌شود.
 *    دکمه فقط وقتی فعال است که بدهی مثبت و درخواست در انتظاری وجود نداشته باشد.
 */

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { formatCountFa } from '@/lib/number-format.mjs';
import { useAuth } from '@/lib/account';
import { useAlert } from '@/components/ui/AlertProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Field';
import { AmountInput } from '@/components/ui/AmountInput';
import { Money } from '@/components/ui/Money';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  FileManagerModal,
  type FileManagerResult,
} from '@/components/files/FileManagerModal';

interface OutstandingInfo {
  projectId: string;
  paymentMode: string;
  status: string;
  outstanding: number;
  canPay: boolean;
  pendingRequest: {
    id: string; declaredAmount: number; paymentReference: string; createdAt: string;
  } | null;
}

export function OrderOutstandingPanel({
  projectId,
  canAct,
}: {
  projectId: string;
  canAct: boolean;
}) {
  const { authedRequest } = useAuth();
  const { showToast } = useAlert();
  const [info, setInfo] = useState<OutstandingInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [fileIds, setFileIds] = useState<string[]>([]);
  const [fmOpen, setFmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const nonceRef = useRef('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await authedRequest<OutstandingInfo>(
        `/projects/${encodeURIComponent(projectId)}/outstanding-balance`,
      );
      setInfo(data);
      setAmount(String(data.outstanding));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'دریافت مانده بدهی سفارش انجام نشد');
    } finally {
      setLoading(false);
    }
  }, [authedRequest, projectId]);

  useEffect(() => { void load(); }, [load]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = Math.max(0, Math.floor(Number(amount) || 0));
    if (value <= 0) {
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
      const nonce = nonceRef.current || (nonceRef.current = `od-${crypto.randomUUID().replace(/-/g, '')}`);
      const result = await authedRequest<{ paymentReference: string }>(
        `/projects/${encodeURIComponent(projectId)}/outstanding-payments`,
        {
          method: 'POST',
          body: {
            amount: value,
            note: note.trim() || undefined,
            fileIds,
            clientNonce: nonce,
          },
        },
      );
      showToast({
        type: 'success',
        title: 'اعلام پرداخت بدهی سفارش ثبت شد',
        message: `شناسه پرداخت: ${result.paymentReference} — پس از تأیید مدیر مانده همین سفارش به‌روز می‌شود.`,
      });
      setFileIds([]);
      setNote('');
      nonceRef.current = '';
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'اعلام پرداخت انجام نشد');
    } finally {
      setBusy(false);
    }
  }

  if (loading && !info) return <Skeleton height={80} />;
  if (!info) return error ? <div className="prj-alert" role="alert">{error}</div> : null;
  if (info.paymentMode === 'credit') return null;
  if (info.outstanding <= 0 && !info.pendingRequest) return null;

  return (
    <Card>
      <CardHeader
        title="بدهی این سفارش پس از اصلاح مبلغ"
        actions={<Badge tone={info.outstanding > 0 ? 'warning' : 'success'}>
          {info.outstanding > 0 ? 'مانده بدهی فعال' : 'تسویه‌شده'}
        </Badge>}
      />
      <CardBody>
        {error ? <div className="prj-alert" role="alert">{error}</div> : null}
        <p className="prj-note">
          این بدهی فقط مربوط به همین سفارش است و با بدهی یا سفارش دیگری ادغام نمی‌شود.
          مبلغ بدهی از دفتر حساب همین سفارش در سرور محاسبه می‌شود.
        </p>
        <div className="fin-stats">
          <div>
            <span>مانده بدهی قابل پرداخت این سفارش</span>
            <strong><Money value={info.outstanding} /></strong>
          </div>
          <div>
            <span>وضعیت</span>
            <strong>
              {info.pendingRequest
                ? 'در انتظار تأیید مدیر'
                : info.outstanding > 0 ? 'قابل پرداخت' : 'تسویه‌شده'}
            </strong>
          </div>
        </div>

        {info.pendingRequest ? (
          <p className="prj-note">
            درخواست پرداخت <code>{info.pendingRequest.paymentReference}</code> به مبلغ{' '}
            <Money value={info.pendingRequest.declaredAmount} /> در انتظار تأیید مدیر است.
          </p>
        ) : null}

        {canAct && info.canPay ? (
          <form className="fin-form" onSubmit={(event) => void submit(event)}>
            <label htmlFor="op-amount">مبلغ پرداخت این سفارش</label>
            <AmountInput id="op-amount" value={amount} onChange={setAmount} />
            <label htmlFor="op-note">توضیح (اختیاری)</label>
            <Input id="op-note" value={note} onChange={(event) => setNote(event.target.value)} />
            <Button type="button" variant="outline" size="sm" onClick={() => setFmOpen(true)}>
              پیوست رسید
            </Button>
            <span>{fileIds.length > 0 ? `${formatCountFa(fileIds.length)} رسید انتخاب شد` : 'رسید الزامی است'}</span>
            <Button type="submit" variant="primary" disabled={busy || fileIds.length === 0}>
              پرداخت بدهی این سفارش
            </Button>
          </form>
        ) : null}
        {!canAct && info.outstanding > 0 ? (
          <p className="prj-note">اعلام پرداخت این بدهی فقط توسط سفارش‌دهندهٔ همین سفارش انجام می‌شود.</p>
        ) : null}
      </CardBody>
      <FileManagerModal
        open={fmOpen}
        onClose={() => setFmOpen(false)}
        config={{ role: 'customer', title: 'پیوست رسید پرداخت بدهی سفارش' }}
        onSelect={(result: FileManagerResult) => {
          setFileIds((prev) => Array.from(new Set([...prev, ...result.files.map((file) => file.id)])).slice(0, 10));
          setFmOpen(false);
        }}
      />
    </Card>
  );
}
