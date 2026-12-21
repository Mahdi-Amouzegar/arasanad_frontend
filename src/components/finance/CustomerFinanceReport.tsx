'use client';

/**
 * فاز ۱۲٫۵۳ زیرفاز ۱۰ — گزارش مالی شخصی مشتری.
 *
 * ⚠️ همهٔ اعداد از `/api/v1/reports/me` و `/api/v1/reports/projects/:id/ledger`
 *    می‌آیند و سرور مالکیت را بررسی می‌کند. این کامپوننت هیچ محاسبهٔ مالی و
 *    هیچ درخواست مستقیمی به دادهٔ سایر کاربران ندارد.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { JalaliDate } from '@/components/ui/JalaliDate';
import { Money } from '@/components/ui/Money';
import { Skeleton } from '@/components/ui/Skeleton';
import { compactProjectStatusLabel } from '@/lib/status';
import { useAuth } from '@/lib/account';
import { createFinanceApi } from '@/lib/finance/api';
import type {
  AnalyticsResult,
  ReportCustomerSummary,
  ReportLedger,
  ReportOrderSummary,
} from '@/lib/finance/api';
import { csvDate, downloadCsv, toCsv } from '@/lib/csv';
import { AccountLedgerPanel } from './AccountLedgerPanel';
import { SettlementReportPanel } from './SettlementReportPanel';

const LEDGER_KIND_LABEL: Record<string, string> = {
  declared: 'اعلام واریز',
  approved: 'تأیید پرداخت',
  rejected: 'رد اعلام',
  wallet_payment: 'پرداخت از کیف پول',
  wallet_return: 'برگشت به کیف پول',
  settlement: 'تسویهٔ نهایی',
};

const QUALITY_LABEL: Record<string, string> = {
  verified: 'تأیید‌شده',
  legacy: 'دادهٔ تاریخی',
  inconsistent: 'ناسازگار',
};

function statusLabel(status: string): string {
  return compactProjectStatusLabel(status);
}

function Kpi({ label, value, hint, accent }: { label: string; value: number | null; hint?: string; accent?: boolean }) {
  return (
    <div className={accent ? 'rpt-kpi rpt-kpi--accent' : 'rpt-kpi'}>
      <span className="rpt-kpi__label">{label}</span>
      <span className="rpt-kpi__value">{value === null ? 'نامشخص' : <Money value={value} />}</span>
      {hint ? <span className="rpt-kpi__hint">{hint}</span> : null}
    </div>
  );
}

export function CustomerFinanceReport() {
  const { authedRequest } = useAuth();
  const api = useMemo(() => createFinanceApi(authedRequest), [authedRequest]);

  const [summary, setSummary] = useState<ReportCustomerSummary | null>(null);
  const [orders, setOrders] = useState<ReportOrderSummary[] | null>(null);
  const [escrowHeld, setEscrowHeld] = useState(0);
  const [analytics, setAnalytics] = useState<AnalyticsResult | null>(null);
  const [ledger, setLedger] = useState<ReportLedger | null>(null);
  const [ledgerId, setLedgerId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.reportMine();
      setSummary(data.summary);
      setOrders(data.orders);
      setEscrowHeld(data.escrowHeld);
      setAnalytics(data.analytics);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'دریافت گزارش انجام نشد');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => { void load(); }, [load]);

  const openLedger = useCallback(async (projectId: string) => {
    setLedgerId(projectId);
    setLedger(null);
    try {
      setLedger(await api.reportMyLedger(projectId));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'دریافت گردش مالی انجام نشد');
    }
  }, [api]);

  const exportOrders = () => {
    if (!orders) return;
    downloadCsv('my-orders-finance.csv', toCsv(orders, [
      { header: 'code', value: (row) => row.code },
      { header: 'name', value: (row) => row.name },
      { header: 'status', value: (row) => row.status },
      { header: 'created_at', value: (row) => csvDate(row.createdAt) },
      { header: 'order_value_toman', value: (row) => row.orderValue ?? '' },
      { header: 'effective_paid_toman', value: (row) => row.effectivePaid },
      { header: 'open_balance_toman', value: (row) => row.openBalance ?? '' },
      { header: 'pending_total_toman', value: (row) => row.pendingTotal },
    ]));
  };

  if (ledgerId) {
    return (
      <div className="prj-stack">
        <Card>
          <CardHeader
            title="گردش مالی سفارش"
            actions={<Button variant="ghost" size="sm" onClick={() => { setLedgerId(null); setLedger(null); }}>بازگشت</Button>}
          />
          <CardBody>
            {error ? <p className="rpt-note" role="alert">{error}</p> : null}
            {!ledger ? (loading || !error ? <Skeleton height={120} /> : null) : (
              <div className="prj-stack">
                <div className="rpt-kpis">
                  <Kpi label="ارزش سفارش" value={ledger.summary.orderValue} />
                  <Kpi label="پرداخت مؤثر" value={ledger.summary.effectivePaid} accent />
                  <Kpi label="مانده" value={ledger.summary.openBalance} />
                  <Kpi label="در انتظار تأیید" value={ledger.summary.pendingTotal} />
                </div>
                {ledger.summary.dataQuality !== 'verified' ? (
                  <p className="rpt-note" role="status">
                    این سفارش دادهٔ مالی کامل ندارد ({QUALITY_LABEL[ledger.summary.dataQuality]}); ماندهٔ ردیفی
                    با «—» نمایش داده می‌شود.
                  </p>
                ) : null}
                {ledger.rows.length === 0 ? (
                  <EmptyState title="هنوز رخداد مالی ثبت نشده است" />
                ) : (
                  <div className="prj-table-wrap">
                    <table className="prj-table rpt-table">
                      <thead>
                        <tr>
                          <th scope="col">تاریخ</th>
                          <th scope="col">رخداد</th>
                          <th scope="col">اعلام‌شده (تومان)</th>
                          <th scope="col">تأیید‌شده (تومان)</th>
                          <th scope="col">تخصیص به سفارش (تومان)</th>
                          <th scope="col">برگشت به کیف پول (تومان)</th>
                          <th scope="col">مانده پس از رخداد (تومان)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ledger.rows.map((row, index) => (
                          <tr key={`${row.at}-${index}`}>
                            <td data-label="تاریخ"><JalaliDate value={row.at} variant="date" /></td>
                            <td data-label="رخداد">{LEDGER_KIND_LABEL[row.kind] ?? row.kind}</td>
                            <td className="rpt-num" data-label="اعلام‌شده"><Money value={row.declared} withUnit={false} /></td>
                            <td className="rpt-num" data-label="تأیید‌شده"><Money value={row.approved} withUnit={false} /></td>
                            <td className="rpt-num" data-label="تخصیص به سفارش"><Money value={row.escrowAllocated} withUnit={false} /></td>
                            <td className="rpt-num" data-label="برگشت به کیف پول"><Money value={row.walletReturned} withUnit={false} /></td>
                            <td className="rpt-num" data-label="مانده پس از رخداد">
                              {row.remainingAfter === null || row.remainingAfter < 0 ? '—' : <Money value={row.remainingAfter} withUnit={false} />}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    );
  }

  return (
    <div className="prj-stack">
      <Card>
        <CardHeader
          title="خلاصهٔ مالی من"
          actions={orders && orders.length > 0
            ? <Button variant="outline" size="sm" onClick={exportOrders}>خروجی CSV</Button>
            : null}
        />
        <CardBody>
          {error ? (
            <div className="rpt-note" role="alert">
              {error}
              <div style={{ marginTop: 'var(--sp-2)' }}>
                <Button size="sm" variant="outline" onClick={() => { void load(); }}>تلاش دوباره</Button>
              </div>
            </div>
          ) : null}

          {!orders ? (loading || !error ? <Skeleton height={120} /> : null) : (
            <div className="prj-stack">
              {summary ? (
                <div className="rpt-kpis">
                  <Kpi label="ارزش سفارش‌ها" value={summary.orderValue} hint="جمع مبلغ سفارش‌های شما" />
                  <Kpi label="پرداخت مؤثر" value={summary.effectivePaid} hint="تأیید‌شده منهای برگشت به کیف پول" accent />
                  <Kpi label="ماندهٔ قابل پرداخت" value={summary.openBalance} hint="مبلغ باقی‌ماندهٔ سفارش‌ها" />
                  <Kpi label="در انتظار تأیید" value={summary.pendingDeclared} hint="اعلام‌شدهٔ تأییدنشده (پرداخت نیست)" />
                  <Kpi label="کیف پول آزاد" value={summary.walletAvailable} hint="قابل استفاده در پرداخت‌ها" />
                  <Kpi label="کیف پول رزرو" value={summary.walletReserved} hint="رزرو‌شده برای اعلام‌های در انتظار" />
                  <Kpi label="امانی نزد آراسند" value={escrowHeld} hint="مبلغ تأیید‌شدهٔ سفارش‌های باز شما" />
                </div>
              ) : null}

              {orders.length === 0 ? (
                <EmptyState
                  title="هنوز سفارشی ثبت نکرده‌اید"
                  description="پس از ثبت اولین سفارش، خلاصهٔ مالی و گردش پرداخت‌ها این‌جا نمایش داده می‌شود."
                />
              ) : (
                <div className="prj-table-wrap">
                  <table className="prj-table rpt-table">
                    <thead>
                      <tr>
                        <th scope="col">سفارش</th>
                        <th scope="col">وضعیت</th>
                        <th scope="col">ارزش (تومان)</th>
                        <th scope="col">پرداخت مؤثر (تومان)</th>
                        <th scope="col">مانده (تومان)</th>
                        <th scope="col">در انتظار (تومان)</th>
                        <th scope="col">گردش مالی</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map((order) => (
                        <tr key={order.projectId}>
                          <td className="rpt-cell-name" data-label="سفارش">
                            <span className="prj-code">{order.code}</span> — {order.name}
                          </td>
                          <td data-label="وضعیت">{statusLabel(order.status)}</td>
                          <td className="rpt-num" data-label="ارزش">{order.orderValue === null ? 'نامشخص' : <Money value={order.orderValue} withUnit={false} />}</td>
                          <td className="rpt-num" data-label="پرداخت مؤثر"><Money value={order.effectivePaid} withUnit={false} /></td>
                          <td className="rpt-num" data-label="مانده">{order.openBalance === null ? 'نامشخص' : <Money value={order.openBalance} withUnit={false} />}</td>
                          <td className="rpt-num" data-label="در انتظار"><Money value={order.pendingTotal} withUnit={false} /></td>
                          <td>
                            <Button size="sm" variant="ghost" onClick={() => { void openLedger(order.projectId); }}>
                              مشاهده
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {analytics && analytics.total > 0 ? (
                <div className="rpt-analytics">
                  <p className="rpt-kpi__label">روند پرداخت قطعی در ماه‌های شمسی</p>
                  <div className="rpt-chart-bars" role="img" aria-label="روند ماهانهٔ پرداخت قطعی">
                    {analytics.months.map((bucket) => {
                      const max = Math.max(1, ...analytics.months.map((item) => item.value));
                      const height = Math.round((bucket.value / max) * 100);
                      return (
                        <div
                          key={bucket.month}
                          className="rpt-chart-bars__col"
                          title={`${bucket.label}: ${bucket.value}`}
                        >
                          <span className="rpt-chart-bars__track">
                            <span
                              className="rpt-chart-bars__fill"
                              style={{ height: `${Math.max(bucket.value > 0 ? 4 : 0, height)}%` }}
                            />
                          </span>
                          <span className="rpt-chart-bars__label">{bucket.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <p className="rpt-note">
                این گزارش فقط دادهٔ سفارش‌های خود شما را نشان می‌دهد. «پرداخت مؤثر» پولی است که تأیید شده؛
                مبلغ در انتظار تأیید و موجودی کیف پول در آن جمع نمی‌شود.
              </p>
              {summary ? (
                <div className="rpt-quality">
                  <Badge tone="neutral">
                    سفارش‌های در جریان: {summary.activeOrders.toLocaleString('fa-IR')}
                  </Badge>
                  <Badge tone="success">
                    تکمیل‌شده: {summary.completedOrders.toLocaleString('fa-IR')}
                  </Badge>
                  <Badge tone="warning">
                    لغوشده: {summary.cancelledOrders.toLocaleString('fa-IR')}
                  </Badge>
                </div>
              ) : null}
            </div>
          )}
        </CardBody>
      </Card>
      <AccountLedgerPanel />
      <SettlementReportPanel />
    </div>
  );
}
