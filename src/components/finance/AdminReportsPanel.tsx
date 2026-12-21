'use client';

/**
 * فاز ۱۲٫۵۳ — گزارش‌های مالی مدیر.
 *
 * چهار نما با Drill-down واقعی:
 *   داشبورد ← مشتریان ← سفارش‌های مشتری ← گردش مالی سفارش
 *   داشبورد ← سفارش‌ها (فیلترپذیر) ← گردش مالی سفارش
 *
 * ⚠️ هیچ محاسبهٔ مالی در این کامپوننت انجام نمی‌شود؛ همهٔ اعداد از
 * `/api/v1/admin/reports/*` می‌آیند (منبع حقیقت: دفتر تخصیص).
 * ⚠️ فیلتر، مرتب‌سازی و صفحه‌بندی هم در سرور اعمال می‌شوند؛ فرانت فقط
 *    پارامتر می‌فرستد و نتیجه را نمایش می‌دهد.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import type { IconSemanticKey } from '@/lib/icons';
import { JalaliDate } from '@/components/ui/JalaliDate';
import { Money } from '@/components/ui/Money';
import { Skeleton } from '@/components/ui/Skeleton';
import { Tooltip } from '@/components/ui/Tooltip';
import { compactProjectStatusLabel } from '@/lib/status';
import { useAuth } from '@/lib/account';
import { createFinanceApi } from '@/lib/finance/api';
import type {
  ReportCustomerSummary,
  ReportLedger,
  ReportOrderSummary,
  ReportOrdersPage,
  ReportOverview,
} from '@/lib/finance/api';
import { csvDate, downloadCsv, toCsv } from '@/lib/csv';
import { FinanceAnalytics } from './FinanceAnalytics';
import { FinanceGlossary } from './FinanceGlossary';

type OrderSort = 'createdAt' | 'orderValue' | 'effectivePaid' | 'openBalance' | 'pendingTotal';

type Tab = 'dashboard' | 'customers' | 'orders';

type View =
  | { name: 'root' }
  | { name: 'customer'; id: string; title: string }
  | { name: 'ledger'; id: string; code: string; from: Tab };

const QUALITY_LABEL: Record<string, string> = {
  verified: 'تأیید‌شده',
  legacy: 'دادهٔ تاریخی',
  inconsistent: 'ناسازگار',
};

/** برچسب فارسی نوع رخداد دفتر تخصیص (مقدار خام سرور دست‌نخورده می‌ماند). */
const LEDGER_KIND_LABEL: Record<string, string> = {
  declared: 'اعلام واریز',
  approved: 'تأیید پرداخت',
  rejected: 'رد اعلام',
  wallet_payment: 'پرداخت از کیف پول',
  wallet_return: 'برگشت به کیف پول',
  settlement: 'تسویهٔ نهایی',
};

/**
 * فاز ۱۲٫۵۴: هر رخداد مالی آیکن مستقل دارد تا ستون باریک جدول با متن
 * طولانی پر نشود. شکل آیکن خودش معنا دارد و رنگ تنها حامل معنا نیست.
 */
const LEDGER_KIND_ICON: Record<string, { icon: IconSemanticKey; tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral' }> = {
  declared: { icon: 'status.queued', tone: 'warning' },
  approved: { icon: 'status.approved', tone: 'success' },
  rejected: { icon: 'status.rejected', tone: 'danger' },
  wallet_payment: { icon: 'finance.wallet', tone: 'info' },
  wallet_return: { icon: 'actions.refresh', tone: 'info' },
  settlement: { icon: 'finance.settlement', tone: 'success' },
};

const QUALITY_TONE: Record<string, 'success' | 'warning' | 'danger'> = {
  verified: 'success',
  legacy: 'warning',
  inconsistent: 'danger',
};

const RANGE_OPTIONS = [
  { value: 'all', label: 'همهٔ زمان‌ها', days: 0 },
  { value: '7', label: '۷ روز گذشته', days: 7 },
  { value: '30', label: '۳۰ روز گذشته', days: 30 },
  { value: '90', label: '۹۰ روز گذشته', days: 90 },
] as const;

function statusLabel(status: string): string {
  return compactProjectStatusLabel(status);
}

function qualityBadge(quality: string) {
  return (
    <Badge tone={QUALITY_TONE[quality] ?? 'neutral'}>
      {QUALITY_LABEL[quality] ?? quality}
    </Badge>
  );
}

/** بازهٔ ISO برای پارامتر `from` بر اساس گزینهٔ انتخاب‌شده. */
function rangeFrom(value: string): string | undefined {
  const option = RANGE_OPTIONS.find((item) => item.value === value);
  if (!option || option.days === 0) return undefined;
  const date = new Date(Date.now() - option.days * 24 * 60 * 60 * 1000);
  return date.toISOString();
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

/**
 * نوار ترکیب «پرداخت‌شده / ماندهٔ باز». فقط نسبت برای عرض نوار محاسبه
 * می‌شود؛ عدد نمایش‌داده‌شده همان مقدار سرور است.
 */
function CompositionChart({ paid, open }: { paid: number; open: number }) {
  const total = paid + open;
  const paidPercent = total > 0 ? Math.round((paid / total) * 100) : 0;
  const openPercent = total > 0 ? 100 - paidPercent : 0;
  return (
    <div className="rpt-chart">
      <div
        className="rpt-chart__bar"
        role="img"
        aria-label={`پرداخت‌شده ${paidPercent} درصد، ماندهٔ باز ${openPercent} درصد`}
      >
        <span className="rpt-chart__seg rpt-chart__seg--paid" style={{ width: `${paidPercent}%` }} />
        <span className="rpt-chart__seg rpt-chart__seg--open" style={{ width: `${openPercent}%` }} />
      </div>
      <div className="rpt-chart__legend">
        <span>
          <span className="rpt-chart__dot rpt-chart__dot--paid" aria-hidden="true" />
          پرداخت مؤثر <Money value={paid} /> ({paidPercent.toLocaleString('fa-IR')}٪)
        </span>
        <span>
          <span className="rpt-chart__dot rpt-chart__dot--open" aria-hidden="true" />
          ماندهٔ باز <Money value={open} /> ({openPercent.toLocaleString('fa-IR')}٪)
        </span>
      </div>
    </div>
  );
}

export function AdminReportsPanel() {
  const { authedRequest } = useAuth();
  const api = useMemo(() => createFinanceApi(authedRequest), [authedRequest]);

  const [tab, setTab] = useState<Tab>('dashboard');
  const [view, setView] = useState<View>({ name: 'root' });

  const [overview, setOverview] = useState<ReportOverview | null>(null);
  const [customers, setCustomers] = useState<ReportCustomerSummary[] | null>(null);
  const [customer, setCustomer] = useState<{ summary: ReportCustomerSummary; orders: ReportOrderSummary[] } | null>(null);
  const [ledger, setLedger] = useState<ReportLedger | null>(null);
  const [ordersPage, setOrdersPage] = useState<ReportOrdersPage | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // فیلترهای سمت سرور
  const [customerSearch, setCustomerSearch] = useState('');
  const [range, setRange] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState('');
  const [qualityFilter, setQualityFilter] = useState('');
  const [orderSearch, setOrderSearch] = useState('');
  const [sort, setSort] = useState<OrderSort>('createdAt');
  const [dir, setDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const loadRoot = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === 'dashboard') {
        setOverview(await api.reportOverview());
      } else if (tab === 'customers') {
        setCustomers(await api.reportCustomers());
      } else {
        setOrdersPage(await api.reportOrders({
          from: rangeFrom(range),
          status: statusFilter || undefined,
          quality: qualityFilter || undefined,
          search: orderSearch || undefined,
          sort,
          dir,
          page,
          pageSize: 25,
        }));
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'دریافت گزارش انجام نشد');
    } finally {
      setLoading(false);
    }
  }, [api, tab, range, statusFilter, qualityFilter, orderSearch, sort, dir, page]);

  useEffect(() => {
    if (view.name !== 'root') return;
    void loadRoot();
  }, [view.name, loadRoot]);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (view.name === 'customer') {
        setCustomer(await api.reportCustomer(view.id));
      } else if (view.name === 'ledger') {
        setLedger(await api.reportLedger(view.id));
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'دریافت گزارش انجام نشد');
    } finally {
      setLoading(false);
    }
  }, [api, view]);

  useEffect(() => {
    if (view.name === 'root') return;
    setCustomer(null);
    setLedger(null);
    void loadDetail();
  }, [view, loadDetail]);

  const goRoot = (nextTab?: Tab) => {
    if (nextTab) setTab(nextTab);
    setView({ name: 'root' });
  };

  const back = view.name === 'ledger'
    ? () => {
      if (view.from === 'customers') {
        setView({ name: 'customer', id: ledger?.summary.customerId ?? '', title: 'بازگشت به مشتری' });
      } else {
        setView({ name: 'root' });
        setTab('orders');
      }
    }
    : view.name === 'customer'
      ? () => goRoot('customers')
      : null;

  const title = view.name === 'customer'
    ? 'گزارش مشتری'
    : view.name === 'ledger'
      ? 'گردش مالی سفارش'
      : tab === 'dashboard'
        ? 'داشبورد مالی'
        : tab === 'customers'
          ? 'گزارش مالی مشتریان'
          : 'سفارش‌های سامانه';

  /* ── خروجی CSV: فقط ستون‌بندی دادهٔ سرور ───────────────────── */
  const exportCustomers = () => {
    if (!customers) return;
    downloadCsv('customers.csv', toCsv(customers, [
      { header: 'customer', value: (row) => row.displayName },
      { header: 'orders', value: (row) => row.orders },
      { header: 'order_value_toman', value: (row) => row.orderValue ?? '' },
      { header: 'effective_paid_toman', value: (row) => row.effectivePaid },
      { header: 'open_balance_toman', value: (row) => row.openBalance ?? '' },
      { header: 'pending_declared_toman', value: (row) => row.pendingDeclared },
      { header: 'wallet_available_toman', value: (row) => row.walletAvailable },
      { header: 'wallet_reserved_toman', value: (row) => row.walletReserved },
      { header: 'last_activity', value: (row) => csvDate(row.lastActivityAt ?? '') },
    ]));
  };

  const exportOrders = () => {
    if (!ordersPage) return;
    downloadCsv('orders.csv', toCsv(ordersPage.rows, [
      { header: 'code', value: (row) => row.code },
      { header: 'name', value: (row) => row.name },
      { header: 'status', value: (row) => row.status },
      { header: 'created_at', value: (row) => csvDate(row.createdAt) },
      { header: 'order_value_toman', value: (row) => row.orderValue ?? '' },
      { header: 'escrow_in_toman', value: (row) => row.escrowIn },
      { header: 'wallet_returned_toman', value: (row) => row.walletReturned },
      { header: 'revenue_settled_toman', value: (row) => row.revenueSettled },
      { header: 'effective_paid_toman', value: (row) => row.effectivePaid },
      { header: 'open_balance_toman', value: (row) => row.openBalance ?? '' },
      { header: 'pending_total_toman', value: (row) => row.pendingTotal },
      { header: 'data_quality', value: (row) => row.dataQuality },
    ]));
  };

  const exportLedger = () => {
    if (!ledger) return;
    downloadCsv(`ledger-${ledger.summary.code}.csv`, toCsv(ledger.rows, [
      { header: 'at', value: (row) => csvDate(row.at) },
      { header: 'event', value: (row) => LEDGER_KIND_LABEL[row.kind] ?? row.kind },
      { header: 'declared_toman', value: (row) => row.declared },
      { header: 'approved_toman', value: (row) => row.approved },
      { header: 'escrow_allocated_toman', value: (row) => row.escrowAllocated },
      { header: 'wallet_returned_toman', value: (row) => row.walletReturned },
      { header: 'status', value: (row) => row.status },
      { header: 'remaining_after_toman', value: (row) => (row.remainingAfter === null || row.remainingAfter < 0 ? '' : row.remainingAfter) },
    ]));
  };

  const visibleCustomers = useMemo(() => {
    if (!customers) return null;
    const needle = customerSearch.trim().toLowerCase();
    if (!needle) return customers;
    return customers.filter((row) => row.displayName.toLowerCase().includes(needle));
  }, [customers, customerSearch]);

  /* ── خروجی CSV در هدر کارت (نه داخل نوار فیلتر) ───────────── */
  const headerActions = (() => {
    if (view.name === 'ledger' && ledger) {
      return (
        <Button variant="outline" size="sm" onClick={exportLedger} disabled={ledger.rows.length === 0}>
          خروجی CSV
        </Button>
      );
    }
    if (view.name !== 'root') return null;
    if (tab === 'customers' && visibleCustomers) {
      return (
        <Button variant="outline" size="sm" onClick={exportCustomers} disabled={visibleCustomers.length === 0}>
          خروجی CSV
        </Button>
      );
    }
    if (tab === 'orders' && ordersPage) {
      return (
        <Button variant="outline" size="sm" onClick={exportOrders} disabled={ordersPage.rows.length === 0}>
          خروجی CSV
        </Button>
      );
    }
    return null;
  })();

  const busy = loading;
  const showError = error ? (
    <div className="rpt-note" role="alert">
      {error}
      <div style={{ marginTop: 'var(--sp-2)' }}>
        <Button size="sm" variant="outline" onClick={() => { void (view.name === 'root' ? loadRoot() : loadDetail()); }}>
          تلاش دوباره
        </Button>
      </div>
    </div>
  ) : null;

  return (
    <div className="prj-stack">
      {view.name === 'root' ? (
        <div className="rpt-tabs" role="tablist" aria-label="بخش‌های گزارش مالی">
          {([
            ['dashboard', 'داشبورد'],
            ['customers', 'مشتریان'],
            ['orders', 'سفارش‌ها'],
          ] as Array<[Tab, string]>).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              className="rpt-tab"
              aria-selected={tab === key}
              onClick={() => { setTab(key); setPage(1); }}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      <Card>
        <CardHeader
          title={title}
          actions={
            <>
              {headerActions}
              {back ? <Button variant="ghost" size="sm" onClick={back}>بازگشت</Button> : null}
            </>
          }
        />
        <CardBody>
          {showError}

          {/* ── داشبورد مالی ─────────────────────────────────── */}
          {view.name === 'root' && tab === 'dashboard' ? (
            !overview ? (busy || !error ? <Skeleton height={140} /> : null) : (
              <div className="prj-stack">
                <div className="rpt-kpis">
                  <Kpi label="ارزش سفارش‌ها" value={overview.money.orderValue} hint="جمع تعهد سفارش‌های ثبت‌شده" />
                  <Kpi label="پرداخت مؤثر" value={overview.money.effectivePaid} hint="تأیید‌شده منهای برگشت به کیف پول" accent />
                  <Kpi label="ماندهٔ باز" value={overview.money.openBalance} hint="ارزش سفارش منهای پرداخت مؤثر" />
                  <Kpi label="درآمد تحقق‌یافته (دفترکل)" value={overview.money.revenueSettled} hint="شناسایی خودکار درآمد پس از تکمیل خدمت (ledger_entries.account='revenue')" />
                  <Kpi label="امانی نزد ما" value={overview.money.escrowHeld} hint="موجودی واقعی حساب امانی" />
                  <Kpi label="در انتظار تأیید" value={overview.money.pendingDeclared} hint="اعلام‌شدهٔ تأییدنشده (پرداخت نیست)" />
                  <Kpi label="کیف پول آزاد" value={overview.money.walletAvailable} hint="قابل استفادهٔ مشتریان" />
                  <Kpi label="کیف پول رزرو" value={overview.money.walletReserved} hint="رزرو‌شده برای اعلام‌های در انتظار" />
                </div>

                <div className="rpt-note" role="group" aria-label="ترکیب پرداخت و مانده">
                  <CompositionChart paid={overview.money.effectivePaid} open={overview.money.openBalance} />
                </div>

                <div className="fin-stats">
                  <div>
                    <span>کل سفارش‌ها</span>
                    <strong>{overview.orders.total.toLocaleString('fa-IR')}</strong>
                  </div>
                  <div>
                    <span>در جریان</span>
                    <strong>{overview.orders.active.toLocaleString('fa-IR')}</strong>
                  </div>
                  <div>
                    <span>تکمیل‌شده</span>
                    <strong>{overview.orders.completed.toLocaleString('fa-IR')}</strong>
                  </div>
                  <div>
                    <span>لغوشده</span>
                    <strong>{overview.orders.cancelled.toLocaleString('fa-IR')}</strong>
                  </div>
                </div>

                <div className="rpt-quality">
                  <Badge tone="success">دادهٔ تأیید‌شده: {overview.dataQuality.verified.toLocaleString('fa-IR')}</Badge>
                  <Badge tone="warning">دادهٔ تاریخی: {overview.dataQuality.legacy.toLocaleString('fa-IR')}</Badge>
                  <Badge tone="danger">ناسازگار: {overview.dataQuality.inconsistent.toLocaleString('fa-IR')}</Badge>
                </div>

                <p className="rpt-note">
                  «پرداخت مؤثر» پولی است که واقعاً برای سفارش‌ها دریافت و تأیید شده است؛ مبلغ در انتظار تأیید
                  و موجودی کیف پول در آن جمع نمی‌شود. «درآمد تحقق‌یافته» فقط از دفترکل (`account=revenue`)
                  خوانده می‌شود و با دریافت وجه یا تسویهٔ امانی یکی نیست؛ درآمد پس از تکمیل خدمت شناسایی می‌شود.
                </p>

                {/* فاز ۱۲٫۵۴: بخش تحلیل تاریخی، مستقل از شاخص‌های خلاصهٔ بالا. */}
                <FinanceAnalytics />

                {/* فاز ۱۲٫۵۴: راهنمای اصطلاحات مالی در پایین داشبورد. */}
                <FinanceGlossary />
              </div>
            )
          ) : null}

          {/* ── فهرست مشتریان ─────────────────────────────────── */}
          {view.name === 'root' && tab === 'customers' ? (
            !visibleCustomers ? (busy || !error ? <Skeleton height={120} /> : null) : (
              <div className="prj-stack">
                <div className="rpt-filters">
                  <label>
                    جست‌وجوی مشتری
                    <input
                      type="search"
                      value={customerSearch}
                      onChange={(event) => setCustomerSearch(event.target.value)}
                      placeholder="نام مشتری"
                    />
                  </label>
                </div>

                {visibleCustomers.length === 0 ? (
                  <EmptyState
                    title="مشتری‌ای یافت نشد"
                    description={customers && customers.length > 0
                      ? 'عبارت جست‌وجو با هیچ مشتری مطابقت ندارد.'
                      : 'هنوز سفارشی ثبت نشده است؛ پس از ثبت اولین سفارش، گزارش مشتریان ساخته می‌شود.'}
                  />
                ) : (
                  <div className="prj-table-wrap">
                    <table className="prj-table rpt-table">
                      <thead>
                        <tr>
                          <th scope="col">مشتری</th>
                          <th scope="col">سفارش‌ها</th>
                          <th scope="col">ارزش سفارش‌ها (تومان)</th>
                          <th scope="col">پرداخت مؤثر (تومان)</th>
                          <th scope="col">ماندهٔ باز (تومان)</th>
                          <th scope="col">در انتظار تأیید (تومان)</th>
                          <th scope="col">کیف پول آزاد (تومان)</th>
                          <th scope="col">کیف پول رزرو (تومان)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleCustomers.map((row) => (
                          <tr
                            key={row.customerId}
                            data-clickable="true"
                            tabIndex={0}
                            onClick={() => setView({ name: 'customer', id: row.customerId, title: row.displayName })}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                setView({ name: 'customer', id: row.customerId, title: row.displayName });
                              }
                            }}
                          >
                            <td className="rpt-cell-name" data-label="مشتری">{row.displayName}</td>
                            <td data-label="سفارش‌ها">{row.orders.toLocaleString('fa-IR')}</td>
                            <td className="rpt-num" data-label="ارزش سفارش‌ها"><Money value={row.orderValue} withUnit={false} /></td>
                            <td className="rpt-num" data-label="پرداخت مؤثر"><Money value={row.effectivePaid} withUnit={false} /></td>
                            <td className="rpt-num" data-label="ماندهٔ باز"><Money value={row.openBalance} withUnit={false} /></td>
                            <td className="rpt-num" data-label="در انتظار تأیید"><Money value={row.pendingDeclared} withUnit={false} /></td>
                            <td className="rpt-num" data-label="کیف پول آزاد"><Money value={row.walletAvailable} withUnit={false} /></td>
                            <td className="rpt-num" data-label="کیف پول رزرو"><Money value={row.walletReserved} withUnit={false} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )
          ) : null}

          {/* ── فهرست سفارش‌ها (فیلتر سمت سرور) ───────────────── */}
          {view.name === 'root' && tab === 'orders' ? (
            <div className="prj-stack">
              <div className="rpt-filters">
                <label>
                  بازهٔ زمانی
                  <select value={range} onChange={(event) => { setRange(event.target.value); setPage(1); }}>
                    {RANGE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>
                <label>
                  وضعیت
                  <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}>
                    <option value="">همه</option>
                    <option value="pending_review">در انتظار بررسی</option>
                    <option value="awaiting_deposit">در انتظار بیعانه</option>
                    <option value="in_progress">در حال انجام</option>
                    <option value="awaiting_final_payment">در انتظار تسویه</option>
                    <option value="completed">تکمیل‌شده</option>
                    <option value="cancelled">لغوشده</option>
                  </select>
                </label>
                <label>
                  کیفیت داده
                  <select value={qualityFilter} onChange={(event) => { setQualityFilter(event.target.value); setPage(1); }}>
                    <option value="">همه</option>
                    <option value="verified">تأیید‌شده</option>
                    <option value="legacy">تاریخی</option>
                    <option value="inconsistent">ناسازگار</option>
                  </select>
                </label>
                <label>
                  مرتب‌سازی
                  <select
                    value={`${sort}:${dir}`}
                    onChange={(event) => {
                      const [nextSort, nextDir] = event.target.value.split(':');
                      setSort(nextSort as typeof sort);
                      setDir(nextDir === 'asc' ? 'asc' : 'desc');
                      setPage(1);
                    }}
                  >
                    <option value="createdAt:desc">تازه‌ترین</option>
                    <option value="createdAt:asc">قدیمی‌ترین</option>
                    <option value="orderValue:desc">بیشترین ارزش</option>
                    <option value="openBalance:desc">بیشترین مانده</option>
                    <option value="effectivePaid:desc">بیشترین پرداخت</option>
                    <option value="pendingTotal:desc">بیشترین در انتظار</option>
                  </select>
                </label>
                <label>
                  جست‌وجو
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(event) => { setOrderSearch(event.target.value); setPage(1); }}
                    placeholder="کد یا نام سفارش"
                  />
                </label>
              </div>

              {!ordersPage ? (busy || !error ? <Skeleton height={120} /> : null) : ordersPage.rows.length === 0 ? (
                <EmptyState
                  title="سفارشی با این فیلترها نیست"
                  description="بازهٔ زمانی یا وضعیت انتخابی هیچ سفارشی ندارد. فیلترها را تغییر دهید."
                />
              ) : (
                <>
                  <div className="prj-table-wrap">
                    <table className="prj-table rpt-table">
                      <thead>
                        <tr>
                          <th scope="col">سفارش و سفارش‌دهنده</th>
                          <th scope="col">وضعیت</th>
                          <th scope="col">تاریخ</th>
                          <th scope="col">ارزش (تومان)</th>
                          <th scope="col">پرداخت مؤثر (تومان)</th>
                          <th scope="col">مانده (تومان)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ordersPage.rows.map((row) => (
                          <tr
                            key={row.projectId}
                            data-clickable="true"
                            tabIndex={0}
                            onClick={() => setView({ name: 'ledger', id: row.projectId, code: row.code, from: 'orders' })}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                setView({ name: 'ledger', id: row.projectId, code: row.code, from: 'orders' });
                              }
                            }}
                          >
                            <td className="rpt-cell-name" data-label="سفارش">
                              <span className="rpt-cell-name__main">
                                <span className="prj-code">{row.code}</span> — {row.name}
                                {row.dataQuality !== 'verified' ? (
                                  <span className="rpt-inline-flag">{qualityBadge(row.dataQuality)}</span>
                                ) : null}
                              </span>
                              <span className="rpt-cell-name__sub">
                                {row.customerName ?? row.customerId.slice(0, 8)}
                                {row.pendingTotal > 0 ? <> · در انتظار <Money value={row.pendingTotal} /></> : null}
                              </span>
                            </td>
                            <td data-label="وضعیت">{statusLabel(row.status)}</td>
                            <td data-label="تاریخ"><JalaliDate value={row.createdAt} variant="date" /></td>
                            <td className="rpt-num" data-label="ارزش">{row.orderValue === null ? 'نامشخص' : <Money value={row.orderValue} withUnit={false} />}</td>
                            <td className="rpt-num" data-label="پرداخت مؤثر"><Money value={row.effectivePaid} withUnit={false} /></td>
                            <td className="rpt-num" data-label="مانده">{row.openBalance === null ? 'نامشخص' : <Money value={row.openBalance} withUnit={false} />}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="rpt-footer">
                    <span className="rpt-footer__sum">
                      <span>{ordersPage.total.toLocaleString('fa-IR')} سفارش</span>
                      <span>جمع ارزش: <Money value={ordersPage.totals.orderValue} /></span>
                      <span>جمع مانده: <Money value={ordersPage.totals.openBalance} /></span>
                    </span>
                    <div className="rpt-pager">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={ordersPage.page <= 1 || busy}
                        onClick={() => setPage((current) => Math.max(1, current - 1))}
                      >
                        قبلی
                      </Button>
                      <span>
                        صفحهٔ {ordersPage.page.toLocaleString('fa-IR')} از {ordersPage.pageCount.toLocaleString('fa-IR')}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={ordersPage.page >= ordersPage.pageCount || busy}
                        onClick={() => setPage((current) => current + 1)}
                      >
                        بعدی
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : null}

          {/* ── جزئیات مشتری ──────────────────────────────────── */}
          {view.name === 'customer' ? (
            !customer ? (busy || !error ? <Skeleton height={120} /> : null) : (
              <div className="prj-stack">
                <div className="rpt-kpis">
                  <Kpi label="ارزش سفارش‌ها" value={customer.summary.orderValue} />
                  <Kpi label="پرداخت مؤثر" value={customer.summary.effectivePaid} accent />
                  <Kpi label="ماندهٔ باز" value={customer.summary.openBalance} />
                  <Kpi label="در انتظار تأیید" value={customer.summary.pendingDeclared} />
                  <Kpi label="کیف پول آزاد" value={customer.summary.walletAvailable} />
                  <Kpi label="کیف پول رزرو" value={customer.summary.walletReserved} />
                </div>

                <div className="fin-stats">
                  <div>
                    <span>سفارش‌ها</span>
                    <strong>{customer.summary.orders.toLocaleString('fa-IR')}</strong>
                  </div>
                  <div>
                    <span>در جریان</span>
                    <strong>{customer.summary.activeOrders.toLocaleString('fa-IR')}</strong>
                  </div>
                  <div>
                    <span>تکمیل‌شده</span>
                    <strong>{customer.summary.completedOrders.toLocaleString('fa-IR')}</strong>
                  </div>
                  <div>
                    <span>لغوشده</span>
                    <strong>{customer.summary.cancelledOrders.toLocaleString('fa-IR')}</strong>
                  </div>
                </div>

                {customer.orders.length === 0 ? (
                  <EmptyState title="سفارشی برای این مشتری نیست" />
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
                        </tr>
                      </thead>
                      <tbody>
                        {customer.orders.map((order) => (
                          <tr
                            key={order.projectId}
                            data-clickable="true"
                            tabIndex={0}
                            onClick={() => setView({ name: 'ledger', id: order.projectId, code: order.code, from: 'customers' })}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                setView({ name: 'ledger', id: order.projectId, code: order.code, from: 'customers' });
                              }
                            }}
                          >
                            <td className="rpt-cell-name" data-label="سفارش">
                              <span className="prj-code">{order.code}</span> — {order.name}
                            </td>
                            <td data-label="وضعیت">{statusLabel(order.status)}</td>
                            <td className="rpt-num" data-label="ارزش">{order.orderValue === null ? 'نامشخص' : <Money value={order.orderValue} withUnit={false} />}</td>
                            <td className="rpt-num" data-label="پرداخت مؤثر"><Money value={order.effectivePaid} withUnit={false} /></td>
                            <td className="rpt-num" data-label="مانده">{order.openBalance === null ? 'نامشخص' : <Money value={order.openBalance} withUnit={false} />}</td>
                            <td className="rpt-num" data-label="در انتظار"><Money value={order.pendingTotal} withUnit={false} /></td>
                            <td data-label="کیفیت داده">{qualityBadge(order.dataQuality)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )
          ) : null}

          {/* ── گردش مالی سفارش ───────────────────────────────── */}
          {view.name === 'ledger' ? (
            !ledger ? (busy || !error ? <Skeleton height={120} /> : null) : (
              <div className="prj-stack">
                <div className="rpt-kpis">
                  <Kpi label="ارزش سفارش" value={ledger.summary.orderValue} />
                  <Kpi label="پرداخت مؤثر" value={ledger.summary.effectivePaid} accent />
                  <Kpi label="مانده" value={ledger.summary.openBalance} />
                  <Kpi label="درآمد تحقق‌یافته (دفترکل)" value={ledger.summary.revenueSettled} />
                  <Kpi label="برگشت به کیف پول" value={ledger.summary.walletReturned} />
                  <Kpi label="در انتظار تأیید" value={ledger.summary.pendingTotal} />
                </div>

                {ledger.summary.dataQuality !== 'verified' ? (
                  <p className="rpt-note" role="status">
                    این سفارش دادهٔ مالی کامل ندارد ({QUALITY_LABEL[ledger.summary.dataQuality]}); ماندهٔ ردیفی
                    قابل اثبات نیست و با «—» نمایش داده می‌شود. هیچ عددی برای پر کردن جای خالی ساخته نمی‌شود.
                  </p>
                ) : null}

                {ledger.rows.length === 0 ? (
                  <EmptyState
                    title="هنوز رخداد مالی ثبت نشده است"
                    description="پس از اولین اعلام واریز، گردش مالی این سفارش این‌جا ساخته می‌شود."
                  />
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
                            <td data-label="رخداد">
                              {(() => {
                                const meta = LEDGER_KIND_ICON[row.kind];
                                const label = LEDGER_KIND_LABEL[row.kind] ?? row.kind;
                                if (!meta) return label;
                                return (
                                  <Tooltip label={label}>
                                    <span className={`rpt-kind rpt-kind--${meta.tone}`} aria-label={label}>
                                      <Icon semantic={meta.icon} size={16} />
                                    </span>
                                  </Tooltip>
                                );
                              })()}
                            </td>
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
            )
          ) : null}
        </CardBody>
      </Card>
    </div>
  );
}
