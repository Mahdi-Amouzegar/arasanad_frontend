'use client';

/**
 * فاز ۱۲٫۶۶ بستهٔ ۷ — مرکز «دفتر حساب و گزارش‌های مالی» مدیر.
 *
 * پنج محدودهٔ گزارش + اسناد مانده افتتاحیه (فقط ثبت/اصلاح، بدون حذف/ویرایش)
 * + خروجی CSV/Excel سرورساز با واحد نمایش مدیر.
 */

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '@/lib/account';
import { useAlert } from '@/components/ui/AlertProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Select } from '@/components/ui/Field';
import { JalaliDate } from '@/components/ui/JalaliDate';
import { Money } from '@/components/ui/Money';
import { Skeleton } from '@/components/ui/Skeleton';
import { downloadAuthorizedReport } from '@/lib/reports/download';
import { AccountLedgerPanel } from './AccountLedgerPanel';
import { SettlementReportPanel } from './SettlementReportPanel';

type Tab = 'balances' | 'ledger' | 'order' | 'payments' | 'openings' | 'settlements';

interface BalanceRow {
  customerId: string;
  displayName: string;
  username: string;
  receivables: number;
  creditBalance: number;
  netDebt: number;
  walletAvailable: number;
  walletReserved: number;
  lastSettlementAt: string | null;
}

interface PaymentRow {
  requestId: string;
  paymentReference: string;
  customerName: string | null;
  projectCode: string | null;
  purpose: string;
  provider: string;
  status: string;
  declaredAmount: number;
  approvedAmount: number | null;
  cashAmount: number;
  walletAmount: number;
  allocatedTotal: number;
  allocatedEscrow: number;
  allocatedReceivable: number;
  createdAt: string;
}

interface OrderAccountRow {
  at: string;
  kind: string;
  title: string;
  account: string;
  direction: string;
  amount: number;
  arDelta: number;
  runningArBalance: number;
  sequence: number | null;
}

interface OrderAccountReport {
  project: { id: string; code: string; name: string; customerId: string };
  summary: { orderValue: number | null; receivablesOutstanding: number; revenueRecognized: number };
  rows: OrderAccountRow[];
}

interface OpeningEntry {
  id: string;
  customerId: string;
  direction: string;
  amount: number;
  effectiveDate: string;
  description: string;
  documentType: string;
  parentEntryId: string | null;
  creatorUsername: string | null;
  createdAt: string;
}

interface OpeningReportRow {
  kind: string;
  id: string;
  customerName: string | null;
  projectCode: string | null;
  direction: string;
  amount: number;
  effectiveDate: string | null;
  description: string;
  parentId: string | null;
  actor: string | null;
  createdAt: string;
}

function ExportButtons({ path, token, fallback }: { path: string; token: string | null; fallback: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(format: 'csv' | 'xlsx') {
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const joiner = path.includes('?') ? '&' : '?';
      await downloadAuthorizedReport(`${path}${joiner}format=${format}`, token, `${fallback}.${format}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'خروجی دریافت نشد');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => void run('csv')}>خروجی CSV</Button>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => void run('xlsx')}>خروجی Excel</Button>
      {error ? <span className="prj-muted" role="alert">{error}</span> : null}
    </>
  );
}

export function AdminLedgerReportsPanel() {
  const { authedRequest, token } = useAuth();
  const { showToast } = useAlert();
  const [tab, setTab] = useState<Tab>('balances');
  const [balances, setBalances] = useState<BalanceRow[] | null>(null);
  const [payments, setPayments] = useState<PaymentRow[] | null>(null);
  const [orderReport, setOrderReport] = useState<OrderAccountReport | null>(null);
  const [openings, setOpenings] = useState<OpeningEntry[] | null>(null);
  const [openingReport, setOpeningReport] = useState<OpeningReportRow[] | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState('');
  const [orderId, setOrderId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [openingForm, setOpeningForm] = useState({
    customerId: '', direction: 'customer_debt', amount: '', effectiveDate: '', description: '',
  });
  const [correctionTarget, setCorrectionTarget] = useState<OpeningEntry | null>(null);
  const [correctionDescription, setCorrectionDescription] = useState('');

  const loadBalances = useCallback(async () => {
    setLoading(true);
    try {
      const data = await authedRequest<{ customers: BalanceRow[] }>('/admin/reports/balances');
      setBalances(data.customers ?? []);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'دریافت مانده مشتریان انجام نشد');
    } finally {
      setLoading(false);
    }
  }, [authedRequest]);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const data = await authedRequest<{ rows: PaymentRow[] }>('/admin/reports/payments');
      setPayments(data.rows ?? []);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'دریافت گزارش پرداخت‌ها انجام نشد');
    } finally {
      setLoading(false);
    }
  }, [authedRequest]);

  const loadOpenings = useCallback(async () => {
    setLoading(true);
    try {
      const [entries, report] = await Promise.all([
        authedRequest<{ entries: OpeningEntry[] }>('/admin/opening-balances'),
        authedRequest<{ rows: OpeningReportRow[] }>('/admin/reports/opening-balances'),
      ]);
      setOpenings(entries.entries ?? []);
      setOpeningReport(report.rows ?? []);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'دریافت اسناد افتتاحیه انجام نشد');
    } finally {
      setLoading(false);
    }
  }, [authedRequest]);

  const loadOrder = useCallback(async () => {
    if (!orderId.trim()) {
      setOrderReport(null);
      return;
    }
    setLoading(true);
    try {
      const data = await authedRequest<OrderAccountReport>(
        `/admin/reports/orders/${encodeURIComponent(orderId.trim())}/account`,
      );
      setOrderReport(data);
      setError(null);
    } catch (caught) {
      setOrderReport(null);
      setError(caught instanceof Error ? caught.message : 'دریافت گردش حساب سفارش انجام نشد');
    } finally {
      setLoading(false);
    }
  }, [authedRequest, orderId]);

  useEffect(() => {
    if (tab === 'balances') void loadBalances();
    if (tab === 'payments') void loadPayments();
    if (tab === 'openings') void loadOpenings();
  }, [tab, loadBalances, loadPayments, loadOpenings]);

  const customerOptions = useMemo(() => balances ?? [], [balances]);

  async function submitOpening(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await authedRequest('/admin/opening-balances', {
        method: 'POST',
        body: {
          customerId: openingForm.customerId,
          direction: openingForm.direction,
          amount: Number(openingForm.amount),
          effectiveDate: openingForm.effectiveDate,
          description: openingForm.description,
          clientNonce: `op-${crypto.randomUUID().replace(/-/g, '')}`,
        },
      });
      showToast({ type: 'success', title: 'سند مانده افتتاحیه ثبت شد' });
      setOpeningForm({ customerId: openingForm.customerId, direction: 'customer_debt', amount: '', effectiveDate: '', description: '' });
      await loadOpenings();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'ثبت سند افتتاحیه انجام نشد');
    } finally {
      setBusy(false);
    }
  }

  async function submitCorrection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!correctionTarget) return;
    setBusy(true);
    setError(null);
    try {
      await authedRequest(`/admin/opening-balances/${encodeURIComponent(correctionTarget.id)}/correct`, {
        method: 'POST',
        body: {
          description: correctionDescription,
          clientNonce: `corr-${crypto.randomUUID().replace(/-/g, '')}`,
        },
      });
      showToast({ type: 'success', title: 'سند اصلاحی مانده افتتاحیه ثبت شد' });
      setCorrectionTarget(null);
      setCorrectionDescription('');
      await loadOpenings();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'ثبت سند اصلاحی انجام نشد');
    } finally {
      setBusy(false);
    }
  }

  const tabs: Array<[Tab, string]> = [
    ['balances', 'مانده مشتریان'],
    ['ledger', 'گردش حساب مشتری'],
    ['order', 'گردش حساب سفارش'],
    ['payments', 'پرداخت و تسویه'],
    ['openings', 'مانده افتتاحیه و اصلاحات'],
    ['settlements', 'از آخرین تسویه'],
  ];

  return (
    <div className="prj-stack">
      {error ? <div className="prj-alert" role="alert">{error}</div> : null}
      <div className="rpt-tabs" role="tablist" aria-label="بخش‌های دفتر حساب و گزارش‌ها">
        {tabs.map(([key, label]) => (
          <button
            key={key} type="button" role="tab" className="rpt-tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'balances' ? (
        <Card>
          <CardHeader
            title="مانده همه مشتریان اعتباری"
            actions={<ExportButtons path="/admin/reports/balances" token={token} fallback="balances" />}
          />
          <CardBody>
            {loading && !balances ? <Skeleton height={140} /> : !balances || balances.length === 0 ? (
              <EmptyState title="مشتری اعتباری یافت نشد" />
            ) : (
              <div className="prj-table-wrap">
                <table className="prj-table">
                  <thead>
                    <tr>
                      <th scope="col">مشتری</th>
                      <th scope="col">مانده بدهی</th>
                      <th scope="col">اعتبار مشتری</th>
                      <th scope="col">خالص حساب</th>
                      <th scope="col">کیف پول آزاد</th>
                      <th scope="col">کیف پول رزرو</th>
                      <th scope="col">آخرین تسویه</th>
                      <th scope="col">گردش حساب</th>
                    </tr>
                  </thead>
                  <tbody>
                    {balances.map((row) => (
                      <tr key={row.customerId}>
                        <td><strong>{row.displayName}</strong><div className="prj-muted">@{row.username}</div></td>
                        <td><Money value={row.receivables} /></td>
                        <td><Money value={row.creditBalance} /></td>
                        <td><Money value={row.netDebt} /></td>
                        <td><Money value={row.walletAvailable} /></td>
                        <td><Money value={row.walletReserved} /></td>
                        <td>{row.lastSettlementAt ? <JalaliDate value={row.lastSettlementAt} variant="date" /> : '—'}</td>
                        <td>
                          <Button size="sm" variant="ghost" onClick={() => { setSelectedCustomer(row.customerId); setTab('ledger'); }}>
                            مشاهده
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      ) : null}

      {tab === 'ledger' ? (
        <div className="prj-stack">
          <Card>
            <CardHeader title="انتخاب مشتری" />
            <CardBody>
              <div className="fin-form">
                <label htmlFor="ar-customer">مشتری</label>
                <Select id="ar-customer" value={selectedCustomer} onChange={(event) => setSelectedCustomer(event.target.value)}>
                  <option value="">انتخاب مشتری</option>
                  {customerOptions.map((row) => (
                    <option key={row.customerId} value={row.customerId}>{row.displayName} (@{row.username})</option>
                  ))}
                </Select>
                {!balances ? <Button size="sm" variant="outline" onClick={() => void loadBalances()}>بارگذاری مشتریان</Button> : null}
              </div>
            </CardBody>
          </Card>
          {selectedCustomer ? <AccountLedgerPanel adminCustomerId={selectedCustomer} /> : <EmptyState title="مشتری را انتخاب کنید" />}
        </div>
      ) : null}

      {tab === 'order' ? (
        <Card>
          <CardHeader
            title="گردش حساب یک سفارش"
            actions={orderReport ? <ExportButtons path={`/admin/reports/orders/${encodeURIComponent(orderReport.project.id)}/account`} token={token} fallback="order-account" /> : null}
          />
          <CardBody>
            <div className="fin-form">
              <label htmlFor="ar-order">شناسه سفارش</label>
              <Input id="ar-order" value={orderId} onChange={(event) => setOrderId(event.target.value)} placeholder="شناسه سفارش" />
              <Button size="sm" variant="outline" onClick={() => void loadOrder()}>مشاهده</Button>
            </div>
            {loading && !orderReport ? <Skeleton height={120} /> : orderReport ? (
              <>
                <div className="fin-stats">
                  <div><span>سفارش</span><strong>{orderReport.project.code}</strong></div>
                  <div><span>ارزش سفارش</span><strong>{orderReport.summary.orderValue === null ? 'نامشخص' : <Money value={orderReport.summary.orderValue} />}</strong></div>
                  <div><span>بدهی باقی‌مانده سفارش</span><strong><Money value={orderReport.summary.receivablesOutstanding} /></strong></div>
                  <div><span>درآمد تحقق‌یافته (دفترکل)</span><strong><Money value={orderReport.summary.revenueRecognized} /></strong></div>
                </div>
                <div className="prj-table-wrap">
                  <table className="prj-table rpt-table">
                    <thead>
                      <tr>
                        <th scope="col">تاریخ</th>
                        <th scope="col">نوع</th>
                        <th scope="col">شرح</th>
                        <th scope="col">حساب</th>
                        <th scope="col">مبلغ</th>
                        <th scope="col">اثر بدهی</th>
                        <th scope="col">مانده بدهی سفارش</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orderReport.rows.map((row, index) => (
                        <tr key={`${row.at}-${index}`}>
                          <td><JalaliDate value={row.at} variant="date" /></td>
                          <td>{row.kind}</td>
                          <td>{row.title}</td>
                          <td>{row.account}</td>
                          <td><Money value={row.amount} /></td>
                          <td><Money value={row.arDelta} /></td>
                          <td><Money value={row.runningArBalance} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : null}
          </CardBody>
        </Card>
      ) : null}

      {tab === 'payments' ? (
        <Card>
          <CardHeader
            title="گزارش پرداخت و تسویه"
            actions={<ExportButtons path="/admin/reports/payments" token={token} fallback="payments" />}
          />
          <CardBody>
            {loading && !payments ? <Skeleton height={140} /> : !payments || payments.length === 0 ? (
              <EmptyState title="پرداختی ثبت نشده است" />
            ) : (
              <div className="prj-table-wrap">
                <table className="prj-table rpt-table">
                  <thead>
                    <tr>
                      <th scope="col">تاریخ</th>
                      <th scope="col">شناسه پرداخت</th>
                      <th scope="col">مشتری</th>
                      <th scope="col">سفارش</th>
                      <th scope="col">نوع</th>
                      <th scope="col">روش</th>
                      <th scope="col">وضعیت</th>
                      <th scope="col">اعلامی</th>
                      <th scope="col">تأیید‌شده</th>
                      <th scope="col">نقدی</th>
                      <th scope="col">کیف پول</th>
                      <th scope="col">تخصیص کل</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((row) => (
                      <tr key={row.requestId}>
                        <td><JalaliDate value={row.createdAt} variant="date" /></td>
                        <td><code>{row.paymentReference}</code></td>
                        <td>{row.customerName ?? '—'}</td>
                        <td>{row.projectCode ?? '—'}</td>
                        <td>{row.purpose}</td>
                        <td>{row.provider}/{row.status === 'approved' ? 'تأیید‌شده' : row.status}</td>
                        <td><Badge tone={row.status === 'approved' ? 'success' : row.status === 'pending' ? 'warning' : 'neutral'}>{row.status}</Badge></td>
                        <td><Money value={row.declaredAmount} /></td>
                        <td>{row.approvedAmount === null ? '—' : <Money value={row.approvedAmount} />}</td>
                        <td><Money value={row.cashAmount} /></td>
                        <td><Money value={row.walletAmount} /></td>
                        <td><Money value={row.allocatedTotal} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      ) : null}

      {tab === 'openings' ? (
        <div className="prj-stack">
          <Card>
            <CardHeader
              title="ثبت سند مانده افتتاحیه (فقط مدیر)"
              actions={<ExportButtons path="/admin/reports/opening-balances" token={token} fallback="opening-balances" />}
            />
            <CardBody>
              <p className="prj-note">
                سند افتتاحیه پس از ثبت قابل ویرایش یا حذف نیست؛ اصلاح اشتباه فقط با سند اصلاحی جدید و قابل ردیابی انجام می‌شود.
                سند فقط از تاریخ مؤثر خود در دوره‌ها اثر دارد.
              </p>
              <form className="fin-form" onSubmit={(event) => void submitOpening(event)}>
                <label htmlFor="ob-customer">مشتری</label>
                <Select
                  id="ob-customer" value={openingForm.customerId} required
                  onChange={(event) => setOpeningForm((prev) => ({ ...prev, customerId: event.target.value }))}
                >
                  <option value="">انتخاب مشتری</option>
                  {customerOptions.map((row) => (
                    <option key={row.customerId} value={row.customerId}>{row.displayName} (@{row.username})</option>
                  ))}
                </Select>
                <label htmlFor="ob-direction">جهت مانده</label>
                <Select
                  id="ob-direction" value={openingForm.direction}
                  onChange={(event) => setOpeningForm((prev) => ({ ...prev, direction: event.target.value }))}
                >
                  <option value="customer_debt">بدهکار (مشتری به آراسند بدهکار است)</option>
                  <option value="company_debt">بستانکار (آراسند به مشتری بدهکار است)</option>
                </Select>
                <label htmlFor="ob-amount">مبلغ (واحد پایه)</label>
                <Input
                  id="ob-amount" inputMode="numeric" value={openingForm.amount} required
                  onChange={(event) => setOpeningForm((prev) => ({ ...prev, amount: event.target.value }))}
                />
                <label htmlFor="ob-date">تاریخ مؤثر (میلادی YYYY-MM-DD؛ نمایش شمسی در گزارش‌ها)</label>
                <Input
                  id="ob-date" type="date" value={openingForm.effectiveDate} required
                  onChange={(event) => setOpeningForm((prev) => ({ ...prev, effectiveDate: event.target.value }))}
                />
                <label htmlFor="ob-desc">توضیح</label>
                <Input
                  id="ob-desc" value={openingForm.description} required minLength={3}
                  onChange={(event) => setOpeningForm((prev) => ({ ...prev, description: event.target.value }))}
                />
                <Button size="sm" variant="primary" type="submit" disabled={busy}>ثبت سند افتتاحیه</Button>
              </form>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="اسناد مانده افتتاحیه ثبت‌شده" />
            <CardBody>
              {loading && !openings ? <Skeleton height={120} /> : !openings || openings.length === 0 ? (
                <EmptyState title="سند افتتاحیه ثبت نشده است" />
              ) : (
                <div className="prj-table-wrap">
                  <table className="prj-table">
                    <thead>
                      <tr>
                        <th scope="col">تاریخ مؤثر</th>
                        <th scope="col">نوع سند</th>
                        <th scope="col">جهت</th>
                        <th scope="col">مبلغ</th>
                        <th scope="col">توضیح</th>
                        <th scope="col">سند مرجع</th>
                        <th scope="col">ثبت‌کننده</th>
                        <th scope="col">اصلاح</th>
                      </tr>
                    </thead>
                    <tbody>
                      {openings.map((row) => (
                        <tr key={row.id}>
                          <td>{row.effectiveDate}</td>
                          <td>{row.documentType === 'correction' ? 'سند اصلاحی' : 'مانده افتتاحیه'}</td>
                          <td>{row.direction === 'customer_debt' ? 'بدهکار' : 'بستانکار'}</td>
                          <td><Money value={row.amount} /></td>
                          <td>{row.description}</td>
                          <td>{row.parentEntryId ? <code>{row.parentEntryId.slice(0, 8)}</code> : '—'}</td>
                          <td>{row.creatorUsername ? `@${row.creatorUsername}` : '—'}</td>
                          <td>
                            <Button size="sm" variant="outline" onClick={() => setCorrectionTarget(row)}>ثبت سند اصلاحی</Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {correctionTarget ? (
                <form className="fin-form" onSubmit={(event) => void submitCorrection(event)}>
                  <p className="prj-note">
                    سند اصلاحی جدید برای سند <code>{correctionTarget.id.slice(0, 8)}</code> (به‌صورت پیش‌فرض معکوس کامل سند اصلی).
                    سند اصلی حفظ می‌شود و قابل حذف/ویرایش نیست.
                  </p>
                  <label htmlFor="ob-corr-desc">توضیح اصلاح</label>
                  <Input
                    id="ob-corr-desc" value={correctionDescription} required minLength={3}
                    onChange={(event) => setCorrectionDescription(event.target.value)}
                  />
                  <Button size="sm" variant="primary" type="submit" disabled={busy}>ثبت اصلاح</Button>
                  <Button size="sm" variant="ghost" type="button" onClick={() => { setCorrectionTarget(null); setCorrectionDescription(''); }}>
                    انصراف
                  </Button>
                </form>
              ) : null}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="گزارش مانده‌های افتتاحیه و اصلاحات (همه انواع)" />
            <CardBody>
              {openingReport && openingReport.length > 0 ? (
                <div className="prj-table-wrap">
                  <table className="prj-table rpt-table">
                    <thead>
                      <tr>
                        <th scope="col">تاریخ</th>
                        <th scope="col">نوع</th>
                        <th scope="col">مشتری</th>
                        <th scope="col">سفارش</th>
                        <th scope="col">جهت</th>
                        <th scope="col">مبلغ</th>
                        <th scope="col">تاریخ مؤثر</th>
                        <th scope="col">شرح</th>
                        <th scope="col">سند مرجع</th>
                      </tr>
                    </thead>
                    <tbody>
                      {openingReport.map((row) => (
                        <tr key={`${row.kind}-${row.id}`}>
                          <td><JalaliDate value={row.createdAt} variant="date" /></td>
                          <td>{row.kind}</td>
                          <td>{row.customerName ?? '—'}</td>
                          <td>{row.projectCode ?? '—'}</td>
                          <td>{row.direction}</td>
                          <td><Money value={row.amount} /></td>
                          <td>{row.effectiveDate ?? '—'}</td>
                          <td>{row.description}</td>
                          <td>{row.parentId ? <code>{row.parentId.slice(0, 8)}</code> : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <EmptyState title="سندی یافت نشد" />}
            </CardBody>
          </Card>
        </div>
      ) : null}

      {tab === 'settlements' ? (
        <div className="prj-stack">
          <Card>
            <CardHeader title="انتخاب مشتری برای گزارش از آخرین تسویه" />
            <CardBody>
              <div className="fin-form">
                <label htmlFor="ar-settle-customer">مشتری</label>
                <Select id="ar-settle-customer" value={selectedCustomer} onChange={(event) => setSelectedCustomer(event.target.value)}>
                  <option value="">انتخاب مشتری</option>
                  {customerOptions.map((row) => (
                    <option key={row.customerId} value={row.customerId}>{row.displayName} (@{row.username})</option>
                  ))}
                </Select>
                {!balances ? <Button size="sm" variant="outline" onClick={() => void loadBalances()}>بارگذاری مشتریان</Button> : null}
              </div>
            </CardBody>
          </Card>
          {selectedCustomer ? <SettlementReportPanel adminCustomerId={selectedCustomer} /> : <EmptyState title="مشتری را انتخاب کنید" />}
        </div>
      ) : null}
    </div>
  );
}
