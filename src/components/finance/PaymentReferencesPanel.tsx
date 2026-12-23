'use client';

/**
 * فاز ۱۲٫۶۶-۱۴ — شناسه‌های پرداخت آراسند: فهرست مشتری و پیگیری مدیر.
 *
 * ⚠️ هیچ محاسبهٔ مالی در این کامپوننت نیست: مبلغ، وضعیت، مانده و مهلت همه از
 *    سرور می‌آیند و فرانت فقط نمایش می‌دهد. فیلتر و صفحه‌بندی هم سمت سرور است.
 * ⚠️ فهرست مشتری فقط دادهٔ خودش را می‌بیند؛ مالکیت در سرور با شناسهٔ نشست
 *    اعمال می‌شود، نه با پارامتر ارسالی مرورگر.
 */

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { Select } from '@/components/ui/Field';
import { AmountInput } from '@/components/ui/AmountInput';
import { JalaliDate } from '@/components/ui/JalaliDate';
import { formatUserNumber } from '@/lib/number-format.mjs';
import { JalaliDatePicker } from '@/components/ui/JalaliDatePicker';
import { Money } from '@/components/ui/Money';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/lib/account';
import { openFileFromServer } from '@/lib/files/file-open';
import { useAlert } from '@/components/ui/AlertProvider';
import {
  createFinanceApi,
  type PaymentReferenceDetail,
  type PaymentReferencePage,
  type PaymentReferenceQuery,
  type PaymentReferenceState,
} from '@/lib/finance/api';
import {
  REFERENCE_STATE_FILTERS,
  customerReferenceStateLabel,
  referencePurposeLabel,
  referenceStateLabel,
  referenceStateTone,
  referenceValidityLabel,
} from '@/lib/finance/reference-status.mjs';

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'دریافت مراجع پرداخت انجام نشد';
}

function useFinanceApi() {
  const { authedRequest } = useAuth();
  return useMemo(() => createFinanceApi(authedRequest), [authedRequest]);
}

function StateBadge({
  state,
  rail,
  audience = 'admin',
}: {
  state: PaymentReferenceState;
  rail?: string | null;
  audience?: 'customer' | 'admin';
}) {
  const label = audience === 'customer'
    ? customerReferenceStateLabel(state, rail)
    : referenceStateLabel(state);
  return (
    <Badge tone={referenceStateTone(state) as 'neutral' | 'warning' | 'success' | 'danger'} dot>
      {label}
    </Badge>
  );
}

function ErrorBar({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="prj-alert" role="alert">
      <Icon name="alert" size={18} />
      <span>{message}</span>
      <Button variant="ghost" size="sm" onClick={retry}>تلاش دوباره</Button>
    </div>
  );
}

/* ─────────────────── فهرست مراجع برای خود سفارش‌دهنده ─────────────────── */

export function MyPaymentReferences() {
  const api = useFinanceApi();
  const [state, setState] = useState<'all' | PaymentReferenceState>('all');
  const [data, setData] = useState<PaymentReferencePage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    void api.myPaymentReferences({ state, limit: 20 })
      .then((page) => {
        if (!alive) return;
        setData(page);
        setError(null);
      })
      .catch((caught) => { if (alive) setError(errorText(caught)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [api, state, reloadKey]);

  return (
    <Card>
      <CardHeader
        title="مراجع پرداخت من"
        actions={
          <div className="prj-action-cell">
            <Select
              aria-label="فیلتر وضعیت درخواست پرداخت"
              value={state}
              onChange={(event) => setState(event.target.value as typeof state)}
            >
              {REFERENCE_STATE_FILTERS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </Select>
            <Button
              variant="ghost" size="sm" aria-label="بازخوانی"
              onClick={() => setReloadKey((value) => value + 1)}
            >
              <Icon name="refresh" size={16} />
            </Button>
          </div>
        }
      />
      <CardBody>
        {error ? <ErrorBar message={error} retry={() => setReloadKey((value) => value + 1)} /> : null}
        {loading ? <Skeleton height={96} /> : !data || data.references.length === 0 ? (
          <EmptyState
            icon={<Icon name="receipt" size={26} />}
            title="مرجعی ثبت نشده است"
            description="پس از اعلام واریز یا ساخت درخواست پرداخت، مرجع همان پرداخت این‌جا دیده می‌شود."
          />
        ) : (
          <div className="prj-table-wrap">
            <table className="prj-table">
              <thead>
                <tr>
                  <th scope="col">شناسه پرداخت آراسند</th>
                  <th scope="col">سفارش</th>
                  <th scope="col">مقصد</th>
                  <th scope="col">مبلغ</th>
                  <th scope="col">وضعیت</th>
                  <th scope="col">اعتبار</th>
                  <th scope="col">ثبت</th>
                </tr>
              </thead>
              <tbody>
                {data.references.map((row) => (
                  <tr key={row.id}>
                    <td><code className="ltr">{row.paymentReference}</code></td>
                    <td className="prj-muted">{row.code ?? '—'}</td>
                    <td>{referencePurposeLabel(row.purpose)}</td>
                    <td><Money value={Number(row.approvedAmount ?? row.declaredAmount ?? 0)} /></td>
                    <td><StateBadge state={row.referenceState} rail={row.rail} audience="customer" /></td>
                    <td className="prj-muted">
                      {row.referenceExpiresAt ? (
                        <JalaliDate value={row.referenceExpiresAt} variant="short" />
                      ) : referenceValidityLabel(row.referenceState, false)}
                    </td>
                    <td className="prj-muted">
                      {row.createdAt ? <JalaliDate value={row.createdAt} variant="relative" /> : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="prj-note">
          شناسه پرداخت آراسند، شناسهٔ همان درخواست پرداخت است؛ نه مرجع بانکی و نه کد سفارش. انقضای مهلت هیچ سابقه‌ای را
          حذف نمی‌کند و نتیجهٔ بررسی مدیر همیشه در همین فهرست می‌ماند.
        </p>
        <p className="prj-note">مهلت نمایشی فقط یک برچسب است؛ در واریز دستی مانع ثبت رسید یا بررسی پرداخت نمی‌شود. تاریخ و سابقهٔ انقضا حفظ می‌شود و فیلتر مدیریتی بدون تغییر باقی است.</p>
      </CardBody>
    </Card>
  );
}

/* ─────────────────── پیگیری مراجع توسط مدیر ─────────────────── */

const PAGE_SIZE = 20;

export function AdminPaymentReferencesPanel() {
  const api = useFinanceApi();
  const { token } = useAuth();
  const { showToast } = useAlert();

  const [draft, setDraft] = useState<{
    q: string;
    state: 'all' | PaymentReferenceState;
    purpose: 'all' | 'wallet_topup' | 'order_deposit' | 'order_final';
    from: string;
    to: string;
    minAmount: string;
    maxAmount: string;
  }>({
    q: '', state: 'all', purpose: 'all',
    from: '', to: '', minAmount: '', maxAmount: '',
  });
  const [applied, setApplied] = useState<PaymentReferenceQuery>({ limit: PAGE_SIZE, offset: 0 });
  const [data, setData] = useState<PaymentReferencePage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<PaymentReferenceDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [openingFile, setOpeningFile] = useState<string | null>(null);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);

  /**
   * اعتبارسنجی بازهٔ تاریخ در همان قرارداد `YYYY-MM-DD`؛ مقایسهٔ رشته‌ای
   * برای این قالب دقیقاً معادل مقایسهٔ زمانی است. انتخابگر با min/max
   * مانع ساخت بازهٔ نامعتبر می‌شود و این پیام فقط تور ایمنی است.
   */
  const rangeInvalid = Boolean(draft.from && draft.to && draft.from > draft.to);
  const rangeError = rangeInvalid
    ? 'تاریخ شروع بعد از تاریخ پایان است؛ بازه را اصلاح کنید.'
    : null;

  useEffect(() => {
    let alive = true;
    setLoading(true);
    void api.adminPaymentReferences(applied)
      .then((page) => {
        if (!alive) return;
        setData(page);
        setError(null);
      })
      .catch((caught) => { if (alive) setError(errorText(caught)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [api, applied, reloadKey]);

  useEffect(() => {
    if (!selected) { setDetail(null); return undefined; }
    let alive = true;
    setDetailLoading(true);
    void api.adminPaymentReference(selected)
      .then((result) => { if (alive) setDetail(result); })
      .catch((caught) => { if (alive) setError(errorText(caught)); })
      .finally(() => { if (alive) setDetailLoading(false); });
    return () => { alive = false; };
  }, [api, selected]);

  function applyFilters(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    // بازهٔ نامعتبر به سرور فرستاده نمی‌شود؛ همان قاعده‌ای که Backend هم دارد.
    if (rangeInvalid) return;
    setApplied({
      q: draft.q.trim() || undefined,
      state: draft.state,
      purpose: draft.purpose,
      from: draft.from || undefined,
      to: draft.to || undefined,
      minAmount: draft.minAmount || undefined,
      maxAmount: draft.maxAmount || undefined,
      limit: PAGE_SIZE,
      offset: 0,
    });
    setSelected(null);
  }

  function resetFilters() {
    setDraft({ q: '', state: 'all', purpose: 'all', from: '', to: '', minAmount: '', maxAmount: '' });
    setApplied({ limit: PAGE_SIZE, offset: 0 });
    setSelected(null);
  }

  function changePage(direction: -1 | 1) {
    const current = data?.page.offset ?? 0;
    const next = Math.max(0, current + direction * PAGE_SIZE);
    setApplied((prev) => ({ ...prev, offset: next }));
  }

  async function openReceipt(fileId: string, fileName: string, mimeType: string | null) {
    if (!token) return;
    setOpeningFile(fileId);
    try {
      await openFileFromServer({ fileId, token, fileName, mimeType, mode: 'preview' });
    } catch (caught) {
      showToast({ type: 'error', title: 'بازکردن رسید انجام نشد', message: errorText(caught) });
    } finally {
      setOpeningFile(null);
    }
  }

  const summary = data?.summary;
  const offset = data?.page.offset ?? 0;
  const total = data?.page.total ?? 0;

  return (
    <div className="prj-stack">
      {error ? <ErrorBar message={error} retry={reload} /> : null}

      <Card>
        <CardHeader
          title="پیگیری شناسه‌های پرداخت آراسند"
          actions={
            <Button variant="ghost" size="sm" aria-label="بازخوانی" onClick={reload}>
              <Icon name="refresh" size={16} />
            </Button>
          }
        />
        <CardBody>
          <form className="rpt-filters" onSubmit={applyFilters}>
            <label>
              جستجو (شناسه پرداخت آراسند، کد سفارش، کاربر)
              <input
                type="search"
                value={draft.q}
                onChange={(event) => setDraft((prev) => ({ ...prev, q: event.target.value }))}
                placeholder="مثلاً AR-26-… یا نام کاربری"
              />
            </label>
            <label>
              وضعیت درخواست پرداخت
              <select
                value={draft.state}
                onChange={(event) => setDraft((prev) => ({ ...prev, state: event.target.value as typeof prev.state }))}
              >
                {REFERENCE_STATE_FILTERS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <label>
              مقصد پرداخت
              <select
                value={draft.purpose}
                onChange={(event) => setDraft((prev) => ({
                  ...prev,
                  purpose: event.target.value as typeof prev.purpose,
                }))}
              >
                <option value="all">همه مقصدها</option>
                <option value="order_deposit">بیعانه</option>
                <option value="order_final">تسویه نهایی</option>
                <option value="wallet_topup">شارژ کیف پول</option>
              </select>
            </label>
            <JalaliDatePicker
              label="از تاریخ"
              value={draft.from || null}
              onChange={(next) => setDraft((prev) => ({ ...prev, from: next ?? '' }))}
              max={draft.to || null}
            />
            <JalaliDatePicker
              label="تا تاریخ"
              value={draft.to || null}
              onChange={(next) => setDraft((prev) => ({ ...prev, to: next ?? '' }))}
              min={draft.from || null}
              error={rangeError}
            />
            <label>
              از مبلغ
              <AmountInput value={draft.minAmount} onChange={(digits) => setDraft((prev) => ({ ...prev, minAmount: digits }))} />
            </label>
            <label>
              تا مبلغ
              <AmountInput value={draft.maxAmount} onChange={(digits) => setDraft((prev) => ({ ...prev, maxAmount: digits }))} />
            </label>
            <div className="rpt-actions">
              <Button type="submit" size="sm" variant="primary" disabled={loading || rangeInvalid}>اعمال فیلتر</Button>
              <Button type="button" size="sm" variant="ghost" onClick={resetFilters}>پاک‌سازی</Button>
            </div>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="نتیجه" />
        <CardBody>
          {summary ? (
            <div className="fin-stats">
              <div><span>کل مراجع</span><strong>{formatUserNumber(summary.total)}</strong></div>
              <div><span>در انتظار</span><strong>{summary.open}</strong></div>
              <div><span>منقضی</span><strong>{summary.expired}</strong></div>
              <div><span>تأیید‌شده</span><strong>{summary.approved}</strong></div>
              <div><span>ردشده</span><strong>{summary.rejected}</strong></div>
              <div><span>جمع اعلامی</span><strong><Money value={summary.declaredTotal} /></strong></div>
              <div><span>جمع تأیید‌شده (ناخالص)</span><strong><Money value={summary.approvedTotal} /></strong></div>
            </div>
          ) : null}

          {loading ? <Skeleton height={140} /> : !data || data.references.length === 0 ? (
            <EmptyState
              icon={<Icon name="receipt" size={26} />}
              title="مرجعی با این فیلترها پیدا نشد"
              description="فیلترها را تغییر دهید یا بازهٔ تاریخ را گسترده‌تر کنید."
            />
          ) : (
            <div className="prj-table-wrap">
              <table className="prj-table">
                <thead>
                  <tr>
                    <th scope="col">شناسه پرداخت آراسند</th>
                    <th scope="col">سفارش</th>
                    <th scope="col">کاربر</th>
                    <th scope="col">مقصد</th>
                    <th scope="col">مبلغ اعلامی</th>
                    <th scope="col">مبلغ تأییدی</th>
                    <th scope="col">وضعیت</th>
                    <th scope="col">مهلت</th>
                    <th scope="col">جزئیات</th>
                  </tr>
                </thead>
                <tbody>
                  {data.references.map((row) => (
                    <tr key={row.id}>
                      <td><code className="ltr">{row.paymentReference}</code></td>
                      <td className="prj-muted">{row.code ?? '—'}</td>
                      <td className="prj-muted">
                        {row.customer?.displayName || row.customer?.username || '—'}
                      </td>
                      <td>{referencePurposeLabel(row.purpose)}</td>
                      <td><Money value={Number(row.declaredAmount ?? 0)} /></td>
                      <td>
                        {row.approvedAmount === null || row.approvedAmount === undefined
                          ? '—'
                          : <Money value={Number(row.approvedAmount)} />}
                      </td>
                      <td><StateBadge state={row.referenceState} /></td>
                      <td className="prj-muted">
                        {row.referenceExpiresAt
                          ? <JalaliDate value={row.referenceExpiresAt} variant="short" />
                          : referenceValidityLabel(row.referenceState, false)}
                      </td>
                      <td>
                        <Button
                          size="sm" variant="outline"
                          aria-label={`جزئیات شناسه پرداخت آراسند ${row.paymentReference}`}
                          onClick={() => setSelected(row.id)}
                        >
                          مشاهده
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="rpt-actions">
            <Button
              size="sm" variant="ghost"
              disabled={offset === 0}
              onClick={() => changePage(-1)}
            >
              صفحهٔ قبل
            </Button>
            <span className="prj-note">
              {total === 0 ? 'بدون نتیجه' : `${formatUserNumber(offset + 1)} تا ${formatUserNumber(Math.min(offset + PAGE_SIZE, total))} از ${formatUserNumber(total)}`}
            </span>
            <Button
              size="sm" variant="ghost"
              disabled={!data?.page.hasMore}
              onClick={() => changePage(1)}
            >
              صفحهٔ بعد
            </Button>
          </div>
        </CardBody>
      </Card>

      {selected ? (
        <Card>
          <CardHeader
            title="جزئیات شناسه پرداخت آراسند"
            actions={
              <Button variant="ghost" size="sm" onClick={() => setSelected(null)}>بستن</Button>
            }
          />
          <CardBody>
            {detailLoading || !detail ? <Skeleton height={160} /> : (
              <div className="prj-stack">
                <div className="fin-stats">
                  <div><span>شناسه پرداخت آراسند</span><strong className="ltr">{detail.reference.paymentReference}</strong></div>
                  <div><span>وضعیت</span><strong><StateBadge state={detail.reference.referenceState} /></strong></div>
                  <div><span>مبلغ اعلامی</span><strong><Money value={Number(detail.reference.declaredAmount ?? 0)} /></strong></div>
                  <div><span>مبلغ تأییدی</span><strong>
                    {detail.reference.approvedAmount === null || detail.reference.approvedAmount === undefined
                      ? '—'
                      : <Money value={Number(detail.reference.approvedAmount)} />}
                  </strong></div>
                  <div><span>سفارش</span><strong>{detail.project?.code ?? '—'}</strong></div>
                  <div><span>کاربر</span><strong>
                    {detail.reference.customer?.displayName || detail.reference.customer?.username || '—'}
                  </strong></div>
                  <div><span>مهلت درخواست پرداخت</span><strong>
                    {detail.reference.referenceExpiresAt
                      ? <JalaliDate value={detail.reference.referenceExpiresAt} variant="full" />
                      : 'بدون مهلت ثبت‌شده'}
                  </strong></div>
                  <div><span>ثبت</span><strong>
                    {detail.reference.createdAt
                      ? <JalaliDate value={detail.reference.createdAt} variant="relative" />
                      : '—'}
                  </strong></div>
                </div>
                <p className="prj-note">
                  این شناسه توسط آراسند برای شناسایی درخواست پرداخت ایجاد شده و با شماره مرجع بانکی متفاوت است. نیازی به درج آن در توضیحات واریز بانکی نیست.
                </p>

                <section>
                  <h3 className="pay-ref__title">رسید‌های پیوست</h3>
                  {detail.receipts.length === 0 ? (
                    <p className="prj-note">رسیدی به این شناسه پرداخت آراسند پیوست نشده است.</p>
                  ) : (
                    <ul className="pay-ref__list">
                      {detail.receipts.map((file) => (
                        <li key={file.fileId} className="prj-action-cell">
                          <span>{file.originalName ?? file.fileId}</span>
                          <span className="prj-muted">
                            {file.sizeBytes ? `${formatUserNumber(Math.round(file.sizeBytes / 1024))} کیلوبایت` : '—'}
                          </span>
                          <Button
                            size="sm" variant="ghost"
                            disabled={openingFile === file.fileId}
                            onClick={() => void openReceipt(file.fileId, file.originalName ?? 'receipt', file.mimeType)}
                          >
                            بازکردن رسید
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section>
                  <h3 className="pay-ref__title">تخصیص وجه</h3>
                  {detail.allocations.length === 0 ? (
                    <p className="prj-note">هنوز تخصیصی ثبت نشده است (پرداخت تأیید نشده).</p>
                  ) : (
                    <div className="prj-table-wrap">
                      <table className="prj-table">
                        <thead>
                          <tr><th scope="col">مقصد</th><th scope="col">مبلغ</th><th scope="col">تاریخ</th></tr>
                        </thead>
                        <tbody>
                          {detail.allocations.map((item) => (
                            <tr key={item.id}>
                              <td>{item.target === 'escrow' ? 'امانی سفارش' : item.target === 'wallet' ? 'کیف پول' : item.target}</td>
                              <td><Money value={item.amount} /></td>
                              <td className="prj-muted"><JalaliDate value={item.createdAt} variant="relative" /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <section>
                  <h3 className="pay-ref__title">سطر‌های دفترکل</h3>
                  {detail.ledger.length === 0 ? (
                    <p className="prj-note">سطر دفترکلی به این شناسه پرداخت آراسند متصل نیست.</p>
                  ) : (
                    <div className="prj-table-wrap">
                      <table className="prj-table">
                        <thead>
                          <tr><th scope="col">حساب</th><th scope="col">جهت</th><th scope="col">مبلغ</th><th scope="col">تاریخ</th></tr>
                        </thead>
                        <tbody>
                          {detail.ledger.map((entry) => (
                            <tr key={entry.id}>
                              <td>{entry.account}</td>
                              <td>{entry.direction === 'debit' ? 'بدهکار' : 'بستانکار'}</td>
                              <td><Money value={entry.amount} /></td>
                              <td className="prj-muted"><JalaliDate value={entry.createdAt} variant="relative" /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <section>
                  <h3 className="pay-ref__title">عملیات مرتبط</h3>
                  {detail.activities.length === 0 ? (
                    <p className="prj-note">عملیاتی به این شناسه پرداخت آراسند متصل نیست.</p>
                  ) : (
                    <ul className="pay-ref__list">
                      {detail.activities.map((item) => (
                        <li key={item.id} className="prj-action-cell">
                          <span>{item.title}</span>
                          <span className="prj-muted">
                            <JalaliDate value={item.createdAt} variant="relative" />
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            )}
          </CardBody>
        </Card>
      ) : null}

      <p className="prj-note">
        مبالغ و وضعیت‌ها فقط از سرور خوانده می‌شوند؛ این صفحه هیچ ردیف مالی را تغییر
        نمی‌دهد. تصمیم تأیید یا رد همچنان در «بررسی پرداخت‌ها» و با رعایت تفکیک وظایف
        انجام می‌شود.
      </p>
    </div>
  );
}
