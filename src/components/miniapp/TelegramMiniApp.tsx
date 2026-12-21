'use client';

/**
 * Stage 10 / Subphase 19 — Telegram Financial Manager Mini App.
 *
 * - Auth: Telegram launch initData is validated on the server; the short-lived
 *   session token lives in memory only (never persisted in browser storage).
 * - Data: every number comes from the existing admin report APIs; no financial
 *   calculation is performed in the browser.
 * - Read-only: no financial mutation endpoint is called.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest, ApiError } from '@/lib/api';
import { Money } from '@/components/ui/Money';
import { Icon } from '@/components/ui/Icon';
import { formatDateOnly, formatNumberFa } from '@/lib/datetime';
import { jalaliMonthLength } from '@/lib/jalali';
import { isoDateFromJalali } from '@/lib/jalali-input.mjs';
import {
  ANALYTICS_METRICS,
  barWidthPercent,
  buildAnalyticsQuery,
  clampPeriodIndex,
  formatPercentFa,
  looksLikeInitData,
  metricLabel,
  parseThemeFromHash,
  resolveInitData,
} from '@/lib/miniapp/core.mjs';
import type { IconSemanticKey } from '@/lib/icons';
import type {
  AnalyticsMetric,
  AnalyticsResult,
  FinanceOverview,
  ReportCustomerSummary,
  ReportLedger,
  ReportOrderRow,
  ReportOrdersPage,
  ReportOverview,
} from '@/lib/finance/api';

/* ─────────────────────────── Types ─────────────────────────── */

interface MiniAppUser {
  id: string;
  displayName: string;
  role: string;
}

interface MiniAppSession {
  token: string;
  expiresAt: string;
  expiresInSeconds: number;
  user: MiniAppUser;
}

interface BalanceRow {
  customerId: string;
  displayName: string;
  username: string;
  receivables: number;
  creditBalance: number;
  netDebt: number;
  walletAvailable: number;
  walletReserved: number;
  openInvoiceCount: number;
  lastSettlementAt: string | null;
}

interface BalancesResponse {
  customers: BalanceRow[];
  totals: {
    receivables: number;
    creditBalance: number;
    walletAvailable: number;
    walletReserved: number;
  };
  serverTime: string;
}

interface SettlementRow {
  id: string;
  at: string;
  effectiveDate: string;
  kind: string;
  title: string;
  description: string | null;
  amount: number;
  runningBalance: number;
  projectCode: string | null;
}

interface SettlementPeriod {
  index: number;
  isCurrent: boolean;
  openingBalance: number;
  closingBalance: number;
  balanceBeforeLastSettlement: number | null;
  settlement: { at: string; amount: number; reference: string | null } | null;
  rows: SettlementRow[];
}

interface SettlementResponse {
  customer: { id: string; username: string; displayName: string };
  receivables: number;
  creditBalance: number;
  walletAvailable: number;
  walletReserved: number;
  currentPeriodIndex: number;
  periodCount: number;
  canPrev: boolean;
  canNext: boolean;
  selectedPeriod: SettlementPeriod;
  serverTime: string;
}

interface CustomerStatementResponse {
  customer: { id: string; username: string; displayName: string };
  summary: {
    receivables: number;
    creditBalance: number;
    walletAvailable: number;
    walletReserved: number;
  };
  openingBalance: number;
  closingBalance: number;
  totals: { debit: number; credit: number };
  rows: Array<{
    at: string;
    kind: string;
    title: string;
    description: string | null;
    debit: number;
    credit: number;
    runningBalance: number;
    projectCode: string | null;
  }>;
}

type Route =
  | { name: 'dashboard' }
  | { name: 'analytics' }
  | { name: 'customers' }
  | { name: 'orders' }
  | { name: 'settlements' }
  | { name: 'customer'; id: string; title: string }
  | { name: 'ledger'; projectId: string; code: string }
  | { name: 'settlement'; customerId: string; title: string };

interface TelegramWebAppLike {
  initData?: string;
  ready?: () => void;
  expand?: () => void;
  close?: () => void;
  BackButton?: { show?: () => void; hide?: () => void; onClick?: (cb: () => void) => void; offClick?: (cb: () => void) => void };
}

function telegramWebApp(): TelegramWebAppLike | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as { Telegram?: { WebApp?: TelegramWebAppLike } }).Telegram?.WebApp;
  return candidate ?? null;
}

/* ─────────────────────────── Data helpers ─────────────────────────── */

type Requester = <T>(path: string) => Promise<T>;

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return 'خطا در دریافت اطلاعات؛ اتصال را بررسی و دوباره تلاش کنید.';
}

function useLoader<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ status: 'loading' | 'ok' | 'error'; data: T | null; error: string }>({
    status: 'loading',
    data: null,
    error: '',
  });
  const [tick, setTick] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    let alive = true;
    setState((previous) => ({ ...previous, status: 'loading', error: '' }));
    loadRef.current()
      .then((data) => {
        if (alive) setState({ status: 'ok', data, error: '' });
      })
      .catch((error: unknown) => {
        if (alive) setState({ status: 'error', data: null, error: errorMessage(error) });
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((value) => value + 1), []);
  return { ...state, reload };
}

function yearRange(year: number): { from: string; to: string } {
  const from = isoDateFromJalali({ jy: year, jm: 1, jd: 1 }) ?? '';
  const esfandLength = jalaliMonthLength(year, 12);
  const to = isoDateFromJalali({ jy: year, jm: 12, jd: esfandLength }) ?? '';
  return { from, to };
}

/* ─────────────────────────── Small UI atoms ─────────────────────────── */

function KpiCard({
  label,
  value,
  hint,
  icon,
  tone,
  money = true,
}: {
  label: string;
  value: number | null;
  hint?: string;
  icon: IconSemanticKey;
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'info';
  money?: boolean;
}) {
  return (
    <div className={`ma-kpi${tone ? ` ma-kpi--${tone}` : ''}`}>
      <span className="ma-kpi__icon" aria-hidden="true">
        <Icon semantic={icon} size={20} />
      </span>
      <span className="ma-kpi__label">{label}</span>
      <span className="ma-kpi__value tabular">
        {value === null ? 'نامشخص' : money ? <Money value={value} /> : formatNumberFa(value)}
      </span>
      {hint ? <span className="ma-kpi__hint">{hint}</span> : null}
    </div>
  );
}

function StateBlock({
  status,
  error,
  onRetry,
}: {
  status: 'loading' | 'error';
  error?: string;
  onRetry?: () => void;
}) {
  if (status === 'loading') {
    return (
      <div className="ma-state" role="status" aria-live="polite">
        <span className="ma-spinner" aria-hidden="true" />
        <span>در حال دریافت اطلاعات…</span>
      </div>
    );
  }
  return (
    <div className="ma-state ma-state--error" role="alert">
      <Icon semantic="status.rejected" size={22} tone="danger" />
      <span>{error || 'خطایی رخ داد.'}</span>
      {onRetry ? (
        <button type="button" className="ma-btn ma-btn--ghost" onClick={onRetry}>
          <Icon semantic="actions.refresh" size={16} />
          تلاش دوباره
        </button>
      ) : null}
    </div>
  );
}

function EmptyBlock({ text }: { text: string }) {
  return (
    <div className="ma-state ma-state--empty">
      <Icon semantic="actions.search" size={20} />
      <span>{text}</span>
    </div>
  );
}

/* ─────────────────────────── Views ─────────────────────────── */

function DashboardView({ request, onRefreshKey }: { request: Requester; onRefreshKey: number }) {
  const loader = useLoader(
    () => Promise.all([
      request<ReportOverview>('/admin/reports/overview'),
      request<FinanceOverview>('/admin/finance/overview'),
    ]),
    [onRefreshKey],
  );

  if (loader.status !== 'ok' || !loader.data) {
    return <StateBlock status={loader.status === 'error' ? 'error' : 'loading'} error={loader.error} onRetry={loader.reload} />;
  }
  const [report, finance] = loader.data;
  const money = report.money;

  return (
    <div className="ma-stack">
      <section className="ma-section" aria-labelledby="ma-dash-money">
        <h2 id="ma-dash-money" className="ma-section__title">
          <Icon semantic="finance.revenue" size={18} />
          درآمد و پرداخت
        </h2>
        <div className="ma-grid">
          <KpiCard
            label="درآمد تحقق‌یافته (دفترکل)"
            value={finance.businessRevenue}
            hint={`نقدی ${formatNumberFa(finance.cashRevenue ?? 0)} + اعتباری ${formatNumberFa(finance.creditRevenue ?? 0)}`}
            icon="finance.revenue"
            tone="primary"
          />
          <KpiCard
            label="درآمد تحقق‌یافتهٔ سفارش‌ها"
            value={money.revenueSettled}
            hint="دفترکل حساب درآمد"
            icon="finance.invoice"
          />
          <KpiCard
            label="پرداخت مؤثر سفارش‌ها"
            value={money.effectivePaid}
            hint="تأیید‌شده و تخصیص‌یافته"
            icon="finance.payment"
            tone="success"
          />
          <KpiCard
            label="اعلام پرداخت در انتظار"
            value={money.pendingDeclared}
            hint="تأییدنشده؛ درآمد محسوب نمی‌شود"
            icon="status.pending"
            tone="warning"
          />
          <KpiCard
            label="مطالبات باز سفارش‌ها"
            value={money.openBalance}
            hint="ماندهٔ باز سفارش‌ها"
            icon="finance.debt"
            tone="danger"
          />
          <KpiCard
            label="امانی نگه‌داری‌شده"
            value={money.escrowHeld}
            hint="حساب امانی"
            icon="finance.balance"
          />
        </div>
      </section>

      <section className="ma-section" aria-labelledby="ma-dash-ledger">
        <h2 id="ma-dash-ledger" className="ma-section__title">
          <Icon semantic="finance.ledger" size={18} />
          دفتر حساب و کیف پول
        </h2>
        <div className="ma-grid">
          <KpiCard
            label="بدهی مشتریان (مطالبات)"
            value={finance.accountsReceivable}
            hint="حساب accounts_receivable — جدا از کیف پول"
            icon="finance.debt"
            tone="danger"
          />
          <KpiCard
            label="اعتبار مشتریان"
            value={finance.customerCredit}
            hint="حساب customer_credit — جدا از بدهی"
            icon="finance.credit"
            tone="info"
          />
          <KpiCard
            label="موجودی آزاد کیف پول‌ها"
            value={money.walletAvailable}
            hint="کیف پول؛ با بدهی تهاتر نمی‌شود"
            icon="finance.wallet"
            tone="success"
          />
          <KpiCard
            label="رزرو کیف پول‌ها"
            value={money.walletReserved}
            hint="مبلغ رزرو‌شده"
            icon="finance.wallet"
          />
          <KpiCard
            label="خالص مطالبات"
            value={finance.netReceivable}
            hint="مطالبات منهای اعتبار مشتری"
            icon="finance.balance"
          />
          <KpiCard
            label="مانده‌های افتتاحیه"
            value={finance.openingReceivables ?? 0}
            hint={`بدهی شرکت: ${formatNumberFa(finance.openingPayables ?? 0)}`}
            icon="finance.openingBalance"
          />
        </div>
      </section>

      <section className="ma-section" aria-labelledby="ma-dash-orders">
        <h2 id="ma-dash-orders" className="ma-section__title">
          <Icon semantic="navigation.orders" size={18} />
          سفارش‌ها و کیفیت داده
        </h2>
        <div className="ma-grid">
          <KpiCard label="کل سفارش‌ها" value={report.orders.total} money={false} icon="navigation.orders" />
          <KpiCard label="سفارش‌های فعال" value={report.orders.active} money={false} icon="status.inProgress" tone="info" />
          <KpiCard label="تکمیل‌شده" value={report.orders.completed} money={false} icon="status.completed" tone="success" />
          <KpiCard label="لغوشده" value={report.orders.cancelled} money={false} icon="status.cancelled" tone="danger" />
        </div>
        <div className="ma-note">
          کیف داده: تأیید‌شده {formatNumberFa(report.dataQuality.verified)} · تاریخی{' '}
          {formatNumberFa(report.dataQuality.legacy)} · ناسازگار {formatNumberFa(report.dataQuality.inconsistent)}
          {' · '}اعتبار فعال برای {formatNumberFa(finance.creditCustomers)} مشتری · فاکتور باز{' '}
          {formatNumberFa(finance.openInvoiceCount)}
        </div>
      </section>
    </div>
  );
}

function AnalyticsView({ request, onRefreshKey }: { request: Requester; onRefreshKey: number }) {
  const [metric, setMetric] = useState<AnalyticsMetric>('payments');
  const [year, setYear] = useState<string>('');
  const [customers, setCustomers] = useState<ReportCustomerSummary[]>([]);
  const [selectedCustomers, setSelectedCustomers] = useState<string[]>([]);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    request<{ customers: ReportCustomerSummary[] }>('/admin/reports/customers')
      .then((data) => {
        if (alive) setCustomers(Array.isArray(data.customers) ? data.customers : []);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [request, onRefreshKey]);

  const query = useMemo(() => {
    const range = year ? yearRange(Number(year)) : { from: undefined, to: undefined };
    return buildAnalyticsQuery({
      metric,
      from: range.from,
      to: range.to,
      customerIds: selectedCustomers,
    });
  }, [metric, year, selectedCustomers]);

  const loader = useLoader(
    () => request<AnalyticsResult>(`/admin/reports/analytics?${query}`),
    [query, onRefreshKey],
  );

  if (loader.status !== 'ok' || !loader.data) {
    return <StateBlock status={loader.status === 'error' ? 'error' : 'loading'} error={loader.error} onRetry={loader.reload} />;
  }
  const data = loader.data;
  const max = Math.max(...data.months.map((item) => item.value), 1);
  const active = selectedMonth === null ? null : data.months.find((item) => item.month === selectedMonth) ?? null;
  const yearOptions = data.availableYears.length > 0 ? data.availableYears : data.years;

  return (
    <div className="ma-stack">
      <section className="ma-section">
        <div className="ma-toolbar">
          <label className="ma-field">
            <span>شاخص</span>
            <select value={metric} onChange={(event) => setMetric(event.target.value as AnalyticsMetric)}>
              {ANALYTICS_METRICS.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
          </label>
          <label className="ma-field">
            <span>سال</span>
            <select value={year} onChange={(event) => setYear(event.target.value)}>
              <option value="">همهٔ سال‌ها</option>
              {yearOptions.map((item) => (
                <option key={item} value={item}>{formatNumberFa(item)}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="ma-btn ma-btn--ghost"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((value) => !value)}
          >
            <Icon semantic="actions.filter" size={16} />
            کاربران: {selectedCustomers.length === 0 ? 'همه' : `${formatNumberFa(selectedCustomers.length)} انتخاب‌شده`}
          </button>
        </div>

        {filtersOpen ? (
          <div className="ma-filter-panel">
            <label className="ma-check">
              <input
                type="checkbox"
                checked={selectedCustomers.length === 0}
                onChange={() => setSelectedCustomers([])}
              />
              همهٔ کاربران
            </label>
            <div className="ma-chip-list">
              {customers.map((item) => {
                const checked = selectedCustomers.includes(item.customerId);
                return (
                  <label key={item.customerId} className={`ma-chip${checked ? ' ma-chip--on' : ''}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedCustomers((previous) =>
                          previous.includes(item.customerId)
                            ? previous.filter((id) => id !== item.customerId)
                            : [...previous, item.customerId],
                        )
                      }
                    />
                    {item.displayName}
                  </label>
                );
              })}
            </div>
          </div>
        ) : null}
      </section>

      <section className="ma-section">
        <div className="ma-summary-row">
          <div className="ma-summary">
            <span className="ma-summary__label">جمع دوره ({metricLabel(metric)})</span>
            <span className="ma-summary__value tabular"><Money value={data.total} /></span>
          </div>
          <div className="ma-summary">
            <span className="ma-summary__label">دورهٔ پیشین</span>
            <span className="ma-summary__value tabular"><Money value={data.comparison.previous} /></span>
            <span className={`ma-delta${data.comparison.delta < 0 ? ' ma-delta--down' : data.comparison.delta > 0 ? ' ma-delta--up' : ''}`}>
              {formatPercentFa(data.comparison.percent)}
            </span>
          </div>
          <div className="ma-summary">
            <span className="ma-summary__label">تعداد سفارش‌ها</span>
            <span className="ma-summary__value tabular">{formatNumberFa(data.orderCount)}</span>
          </div>
        </div>

        <div className="ma-chart" role="img" aria-label={`نمودار ماهانه ${metricLabel(metric)}`}>
          {data.months.map((item) => {
            const height = barWidthPercent(item.value, max);
            const isSelected = selectedMonth === item.month;
            return (
              <button
                key={item.month}
                type="button"
                className={`ma-chart__col${isSelected ? ' ma-chart__col--on' : ''}`}
                onClick={() => setSelectedMonth(isSelected ? null : item.month)}
                title={`${item.label}: ${formatNumberFa(item.value)}`}
                aria-label={`${item.label}: ${formatNumberFa(item.value)}`}
                aria-pressed={isSelected}
              >
                <span className="ma-chart__track">
                  <span className="ma-chart__bar" style={{ height: `${height}%` }} />
                </span>
                <span className="ma-chart__label">{item.label.slice(0, 1)}</span>
              </button>
            );
          })}
        </div>

        {active ? (
          <div className="ma-month-detail">
            <strong>{active.label}</strong>
            <span className="tabular"><Money value={active.value} /></span>
            {active.byYear.length > 0 ? (
              <span className="ma-month-detail__years">
                {active.byYear.map((entry) => (
                  <span key={entry.year}>
                    {formatNumberFa(entry.year)}: <Money value={entry.value} />
                  </span>
                ))}
              </span>
            ) : null}
          </div>
        ) : (
          <p className="ma-hint">برای مشاهدهٔ جزئیات، روی میلهٔ هر ماه بزنید.</p>
        )}
      </section>
    </div>
  );
}

function CustomersView({
  request,
  onRefreshKey,
  onOpenCustomer,
  onOpenSettlement,
}: {
  request: Requester;
  onRefreshKey: number;
  onOpenCustomer: (id: string, title: string) => void;
  onOpenSettlement: (id: string, title: string) => void;
}) {
  const [search, setSearch] = useState('');
  const loader = useLoader(() => request<BalancesResponse>('/admin/reports/balances'), [onRefreshKey]);

  if (loader.status !== 'ok' || !loader.data) {
    return <StateBlock status={loader.status === 'error' ? 'error' : 'loading'} error={loader.error} onRetry={loader.reload} />;
  }
  const { customers, totals } = loader.data;
  const term = search.trim().toLowerCase();
  const rows = term
    ? customers.filter((row) =>
        row.displayName.toLowerCase().includes(term) || row.username.toLowerCase().includes(term))
    : customers;

  return (
    <div className="ma-stack">
      <section className="ma-section">
        <div className="ma-summary-row">
          <div className="ma-summary">
            <span className="ma-summary__label">جمع بدهی</span>
            <span className="ma-summary__value tabular"><Money value={totals.receivables} /></span>
          </div>
          <div className="ma-summary">
            <span className="ma-summary__label">کیف پول آزاد</span>
            <span className="ma-summary__value tabular"><Money value={totals.walletAvailable} /></span>
          </div>
          <div className="ma-summary">
            <span className="ma-summary__label">رزرو کیف پول</span>
            <span className="ma-summary__value tabular"><Money value={totals.walletReserved} /></span>
          </div>
        </div>
        <label className="ma-search">
          <Icon semantic="actions.search" size={16} />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="جست‌وجوی نام یا نام کاربری"
            aria-label="جست‌وجوی مشتری"
          />
        </label>
      </section>

      {rows.length === 0 ? <EmptyBlock text="مشتری‌ای مطابق جست‌وجو یافت نشد." /> : null}

      <ul className="ma-list">
        {rows.map((row) => (
          <li key={row.customerId} className="ma-card">
            <div className="ma-card__head">
              <button type="button" className="ma-card__title" onClick={() => onOpenCustomer(row.customerId, row.displayName)}>
                {row.displayName}
                <Icon semantic="actions.next" size={14} />
              </button>
              <span className="ma-badge ma-badge--danger">بدهی: <Money value={row.receivables} /></span>
            </div>
            <div className="ma-card__meta">
              <span>@{row.username}</span>
              <span>کیف پول آزاد: <Money value={row.walletAvailable} /></span>
              <span>رزرو: <Money value={row.walletReserved} /></span>
              <span>اعتبار: <Money value={row.creditBalance} /></span>
              {row.lastSettlementAt ? <span>آخرین تسویه: {formatDateOnly(row.lastSettlementAt)}</span> : null}
            </div>
            <div className="ma-card__actions">
              <button type="button" className="ma-btn ma-btn--ghost" onClick={() => onOpenCustomer(row.customerId, row.displayName)}>
                <Icon semantic="actions.view" size={16} />
                جزئیات
              </button>
              <button type="button" className="ma-btn ma-btn--ghost" onClick={() => onOpenSettlement(row.customerId, row.displayName)}>
                <Icon semantic="finance.settlement" size={16} />
                گزارش تسویه
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function OrdersView({
  request,
  onRefreshKey,
  onOpenLedger,
}: {
  request: Requester;
  onRefreshKey: number;
  onOpenLedger: (projectId: string, code: string) => void;
}) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');

  const loader = useLoader(() => {
    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('pageSize', '10');
    if (status !== 'all') params.set('status', status);
    if (term) params.set('search', term);
    return request<ReportOrdersPage>(`/admin/reports/orders?${params.toString()}`);
  }, [page, status, term, onRefreshKey]);

  return (
    <div className="ma-stack">
      <section className="ma-section">
        <div className="ma-toolbar">
          <label className="ma-field">
            <span>وضعیت</span>
            <select
              value={status}
              onChange={(event) => {
                setPage(1);
                setStatus(event.target.value);
              }}
            >
              <option value="all">همه</option>
              <option value="completed">تکمیل‌شده</option>
              <option value="cancelled">لغوشده</option>
            </select>
          </label>
          <form
            className="ma-search ma-search--inline"
            onSubmit={(event) => {
              event.preventDefault();
              setPage(1);
              setTerm(search.trim());
            }}
          >
            <Icon semantic="actions.search" size={16} />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="کد یا نام سفارش"
              aria-label="جست‌وجوی سفارش"
            />
          </form>
        </div>
      </section>

      {loader.status !== 'ok' || !loader.data ? (
        <StateBlock status={loader.status === 'error' ? 'error' : 'loading'} error={loader.error} onRetry={loader.reload} />
      ) : (
        <>
          <div className="ma-summary-row">
            <div className="ma-summary">
              <span className="ma-summary__label">تعداد نتیجه</span>
              <span className="ma-summary__value tabular">{formatNumberFa(loader.data.total)}</span>
            </div>
            <div className="ma-summary">
              <span className="ma-summary__label">جمع ارزش</span>
              <span className="ma-summary__value tabular"><Money value={loader.data.totals.orderValue} /></span>
            </div>
            <div className="ma-summary">
              <span className="ma-summary__label">ماندهٔ باز</span>
              <span className="ma-summary__value tabular"><Money value={loader.data.totals.openBalance} /></span>
            </div>
          </div>

          {loader.data.rows.length === 0 ? <EmptyBlock text="سفارشی با این فیلتر یافت نشد." /> : null}

          <ul className="ma-list">
            {loader.data.rows.map((row: ReportOrderRow) => (
              <li key={row.projectId} className="ma-card">
                <div className="ma-card__head">
                  <button type="button" className="ma-card__title" onClick={() => onOpenLedger(row.projectId, row.code)}>
                    {row.code} — {row.name}
                    <Icon semantic="actions.next" size={14} />
                  </button>
                  <span className="ma-badge">{row.customerName || '—'}</span>
                </div>
                <div className="ma-card__meta">
                  <span>ارزش: <Money value={row.orderValue ?? 0} /></span>
                  <span>پرداخت مؤثر: <Money value={row.effectivePaid} /></span>
                  <span>مانده: <Money value={row.openBalance ?? 0} /></span>
                  <span>در انتظار: <Money value={row.pendingTotal} /></span>
                  <span>تاریخ: {formatDateOnly(row.createdAt)}</span>
                </div>
              </li>
            ))}
          </ul>

          <div className="ma-pager">
            <button
              type="button"
              className="ma-btn ma-btn--ghost"
              disabled={loader.data.page <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >
              <Icon semantic="actions.previous" size={16} />
              قبلی
            </button>
            <span>صفحهٔ {formatNumberFa(loader.data.page)} از {formatNumberFa(Math.max(1, loader.data.pageCount))}</span>
            <button
              type="button"
              className="ma-btn ma-btn--ghost"
              disabled={loader.data.page >= loader.data.pageCount}
              onClick={() => setPage((value) => value + 1)}
            >
              بعدی
              <Icon semantic="actions.next" size={16} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function CustomerDetailView({
  request,
  customerId,
  onOpenSettlement,
  onOpenLedger,
}: {
  request: Requester;
  customerId: string;
  onOpenSettlement: (id: string, title: string) => void;
  onOpenLedger: (projectId: string, code: string) => void;
}) {
  const loader = useLoader(async () => {
    const statement = await request<CustomerStatementResponse>(
      `/admin/reports/account-ledger/${encodeURIComponent(customerId)}`,
    );
    // A customer may have an opening balance and no orders yet; the orders
    // summary endpoint returns 404 in that case, so it is optional here.
    let orders: ReportOrderRow[] = [];
    try {
      const detail = await request<{ summary: ReportCustomerSummary; orders: ReportOrderRow[] }>(
        `/admin/reports/customers/${encodeURIComponent(customerId)}`,
      );
      orders = Array.isArray(detail.orders) ? detail.orders : [];
    } catch {
      orders = [];
    }
    return { statement, orders };
  }, [customerId]);

  if (loader.status !== 'ok' || !loader.data) {
    return <StateBlock status={loader.status === 'error' ? 'error' : 'loading'} error={loader.error} onRetry={loader.reload} />;
  }
  const { statement, orders } = loader.data;
  const { summary } = statement;

  return (
    <div className="ma-stack">
      <section className="ma-section">
        <div className="ma-grid">
          <KpiCard label="بدهی (مطالبات)" value={summary.receivables} icon="finance.debt" tone="danger" />
          <KpiCard label="کیف پول آزاد" value={summary.walletAvailable} icon="finance.wallet" tone="success" />
          <KpiCard label="رزرو کیف پول" value={summary.walletReserved} icon="finance.wallet" />
          <KpiCard label="اعتبار مشتری" value={summary.creditBalance} icon="finance.credit" tone="info" />
          <KpiCard label="مانده ابتدای دوره" value={statement.openingBalance} icon="finance.openingBalance" />
          <KpiCard label="مانده پایان دوره" value={statement.closingBalance} icon="finance.balance" />
        </div>
        <div className="ma-card__actions">
          <button type="button" className="ma-btn ma-btn--ghost" onClick={() => onOpenSettlement(customerId, statement.customer.displayName)}>
            <Icon semantic="finance.settlement" size={16} />
            گزارش از آخرین تسویه
          </button>
        </div>
        <div className="ma-note">
          @{statement.customer.username} · جمع بدهکار: <Money value={statement.totals.debit} /> · جمع بستانکار:{' '}
          <Money value={statement.totals.credit} />
        </div>
      </section>

      <section className="ma-section">
        <h2 className="ma-section__title">گردش حساب مشتری</h2>
        {statement.rows.length === 0 ? <EmptyBlock text="گردش حسابی برای این مشتری ثبت نشده است." /> : null}
        <ul className="ma-timeline">
          {statement.rows.slice().reverse().map((row, index) => (
            <li key={`${row.at}-${index}`} className="ma-timeline__item">
              <div className="ma-timeline__head">
                <span>{row.title}{row.projectCode ? ` (${row.projectCode})` : ''}</span>
                <span className="tabular">
                  {row.debit > 0 ? <>+<Money value={row.debit} /></> : <>−<Money value={row.credit} /></>}
                </span>
              </div>
              <div className="ma-timeline__meta">
                <span>{formatDateOnly(row.at)}</span>
                <span>مانده تجمعی: <Money value={row.runningBalance} /></span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="ma-section">
        <h2 className="ma-section__title">سفارش‌های مشتری</h2>
        {orders.length === 0 ? <EmptyBlock text="سفارشی برای این مشتری ثبت نشده است." /> : null}
        <ul className="ma-list">
          {orders.map((row) => (
            <li key={row.projectId} className="ma-card">
              <div className="ma-card__head">
                <button type="button" className="ma-card__title" onClick={() => onOpenLedger(row.projectId, row.code)}>
                  {row.code} — {row.name}
                  <Icon semantic="actions.next" size={14} />
                </button>
              </div>
              <div className="ma-card__meta">
                <span>ارزش: <Money value={row.orderValue ?? 0} /></span>
                <span>پرداخت مؤثر: <Money value={row.effectivePaid} /></span>
                <span>مانده: <Money value={row.openBalance ?? 0} /></span>
                <span>تاریخ: {formatDateOnly(row.createdAt)}</span>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function LedgerView({ request, projectId, code }: { request: Requester; projectId: string; code: string }) {
  const loader = useLoader(
    () => request<ReportLedger>(`/admin/reports/projects/${encodeURIComponent(projectId)}/ledger`),
    [projectId],
  );

  if (loader.status !== 'ok' || !loader.data) {
    return <StateBlock status={loader.status === 'error' ? 'error' : 'loading'} error={loader.error} onRetry={loader.reload} />;
  }
  const { summary, rows } = loader.data;
  return (
    <div className="ma-stack">
      <section className="ma-section">
        <div className="ma-grid">
          <KpiCard label="ارزش سفارش" value={summary.orderValue} icon="finance.invoice" />
          <KpiCard label="پرداخت مؤثر" value={summary.effectivePaid} icon="finance.payment" tone="success" />
          <KpiCard label="ماندهٔ باز" value={summary.openBalance} icon="finance.debt" tone="danger" />
          <KpiCard label="درآمد تحقق‌یافته" value={summary.revenueSettled} icon="finance.revenue" tone="primary" />
          <KpiCard label="اعلام در انتظار" value={summary.pendingTotal} icon="status.pending" tone="warning" />
          <KpiCard label="برگشت به کیف پول" value={summary.walletReturned} icon="finance.wallet" />
        </div>
      </section>
      <section className="ma-section">
        <h2 className="ma-section__title">گردش مالی سفارش {code}</h2>
        {rows.length === 0 ? <EmptyBlock text="رخداد مالی برای این سفارش ثبت نشده است." /> : null}
        <ul className="ma-timeline">
          {rows.map((row, index) => (
            <li key={`${row.at}-${index}`} className="ma-timeline__item">
              <div className="ma-timeline__head">
                <span>{row.kind}</span>
                <span>{formatDateOnly(row.at)}</span>
              </div>
              <div className="ma-timeline__meta">
                <span>اعلام: <Money value={row.declared} /></span>
                <span>تأیید: <Money value={row.approved} /></span>
                <span>امانی: <Money value={row.escrowAllocated} /></span>
                <span>کیف پول: <Money value={row.walletReturned} /></span>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function SettlementView({
  request,
  customerId,
  onRefreshKey,
}: {
  request: Requester;
  customerId: string;
  onRefreshKey: number;
}) {
  const [period, setPeriod] = useState(0);
  const loader = useLoader(
    () => request<SettlementResponse>(`/admin/reports/settlements/${encodeURIComponent(customerId)}?period=${period}`),
    [customerId, period, onRefreshKey],
  );

  if (loader.status !== 'ok' || !loader.data) {
    return <StateBlock status={loader.status === 'error' ? 'error' : 'loading'} error={loader.error} onRetry={loader.reload} />;
  }
  const data = loader.data;
  const current = data.selectedPeriod;
  const periodIndex = clampPeriodIndex(current.index, data.periodCount);

  return (
    <div className="ma-stack">
      <section className="ma-section">
        <div className="ma-grid">
          <KpiCard label="بدهی کل" value={data.receivables} icon="finance.debt" tone="danger" />
          <KpiCard label="کیف پول آزاد" value={data.walletAvailable} icon="finance.wallet" tone="success" />
          <KpiCard label="اعتبار مشتری" value={data.creditBalance} icon="finance.credit" tone="info" />
          <KpiCard label="رزرو کیف پول" value={data.walletReserved} icon="finance.wallet" />
        </div>
        <div className="ma-note">
          فقط سفارش‌های اعتباری در این گزارش می‌آیند؛ سفارش نقدی نمایش داده نمی‌شود و کیف پول با بدهی تهاتر نمی‌شود.
        </div>
      </section>

      <section className="ma-section">
        <div className="ma-period-nav">
          <button
            type="button"
            className="ma-btn ma-btn--ghost"
            disabled={!data.canPrev}
            onClick={() => setPeriod(periodIndex - 1)}
          >
            <Icon semantic="actions.previous" size={16} />
            دورهٔ قبلی
          </button>
          <span className="ma-period-nav__label">
            دورهٔ {formatNumberFa(current.index + 1)} از {formatNumberFa(data.periodCount)}
            {current.isCurrent ? ' (جاری)' : ''}
          </span>
          <button
            type="button"
            className="ma-btn ma-btn--ghost"
            disabled={!data.canNext}
            onClick={() => setPeriod(periodIndex + 1)}
          >
            دورهٔ بعدی
            <Icon semantic="actions.next" size={16} />
          </button>
        </div>

        <div className="ma-summary-row">
          <div className="ma-summary">
            <span className="ma-summary__label">ماندهٔ ابتدای دوره</span>
            <span className="ma-summary__value tabular"><Money value={current.openingBalance} /></span>
          </div>
          {current.balanceBeforeLastSettlement !== null ? (
            <div className="ma-summary">
              <span className="ma-summary__label">پیش از تسویهٔ دوره</span>
              <span className="ma-summary__value tabular"><Money value={current.balanceBeforeLastSettlement} /></span>
            </div>
          ) : null}
          <div className="ma-summary">
            <span className="ma-summary__label">ماندهٔ پایان دوره</span>
            <span className="ma-summary__value tabular"><Money value={current.closingBalance} /></span>
          </div>
          {current.settlement ? (
            <div className="ma-summary">
              <span className="ma-summary__label">تسویهٔ دوره</span>
              <span className="ma-summary__value tabular"><Money value={current.settlement.amount} /></span>
            </div>
          ) : null}
        </div>

        {current.rows.length === 0 ? <EmptyBlock text="در این دوره رویداد مالی ثبت نشده است." /> : null}
        <ul className="ma-timeline">
          {current.rows.map((row) => (
            <li key={row.id} className="ma-timeline__item">
              <div className="ma-timeline__head">
                <span>{row.title}{row.projectCode ? ` (${row.projectCode})` : ''}</span>
                <span className={`tabular${row.amount < 0 ? ' ma-amount--down' : ''}`}>
                  <Money value={Math.abs(row.amount)} />
                  {row.amount < 0 ? ' −' : ' +'}
                </span>
              </div>
              <div className="ma-timeline__meta">
                <span>{formatDateOnly(row.at)}</span>
                <span>مانده تجمعی: <Money value={row.runningBalance} /></span>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/* ─────────────────────────── Shell ─────────────────────────── */

type RootRouteName = 'dashboard' | 'analytics' | 'customers' | 'orders' | 'settlements';

const NAV_ITEMS: Array<{ route: RootRouteName; label: string; icon: IconSemanticKey }> = [
  { route: 'dashboard', label: 'داشبورد', icon: 'navigation.dashboard' },
  { route: 'analytics', label: 'روند', icon: 'finance.transaction' },
  { route: 'customers', label: 'مشتریان', icon: 'navigation.users' },
  { route: 'orders', label: 'سفارش‌ها', icon: 'navigation.orders' },
  { route: 'settlements', label: 'تسویه', icon: 'finance.settlement' },
];

function SettlementsPicker({
  request,
  onRefreshKey,
  onOpenSettlement,
}: {
  request: Requester;
  onRefreshKey: number;
  onOpenSettlement: (id: string, title: string) => void;
}) {
  const loader = useLoader(() => request<BalancesResponse>('/admin/reports/balances'), [onRefreshKey]);
  if (loader.status !== 'ok' || !loader.data) {
    return <StateBlock status={loader.status === 'error' ? 'error' : 'loading'} error={loader.error} onRetry={loader.reload} />;
  }
  const rows = loader.data.customers.filter((row) => row.receivables > 0);
  if (rows.length === 0) return <EmptyBlock text="مشتری با بدهی اعتباری یافت نشد." />;
  return (
    <ul className="ma-list">
      {rows.map((row) => (
        <li key={row.customerId} className="ma-card">
          <div className="ma-card__head">
            <button type="button" className="ma-card__title" onClick={() => onOpenSettlement(row.customerId, row.displayName)}>
              {row.displayName}
              <Icon semantic="actions.next" size={14} />
            </button>
            <span className="ma-badge ma-badge--danger"><Money value={row.receivables} /></span>
          </div>
          <div className="ma-card__meta">
            <span>کیف پول آزاد: <Money value={row.walletAvailable} /></span>
            {row.lastSettlementAt ? <span>آخرین تسویه: {formatDateOnly(row.lastSettlementAt)}</span> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function TelegramMiniApp() {
  const [phase, setPhase] = useState<'boot' | 'ready' | 'blocked' | 'error'>('boot');
  const [phaseMessage, setPhaseMessage] = useState('');
  const [user, setUser] = useState<MiniAppUser | null>(null);
  const [route, setRoute] = useState<Route>({ name: 'dashboard' });
  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const tokenRef = useRef<string | null>(null);
  const initDataRef = useRef<string | null>(null);
  const aliveRef = useRef(true);
  const routeRef = useRef<Route>(route);
  routeRef.current = route;

  useEffect(() => {
    aliveRef.current = true;
    document.body.classList.add('ma-route');
    return () => {
      aliveRef.current = false;
      document.body.classList.remove('ma-route');
    };
  }, []);

  // Apply optional Telegram theme colors from the launch hash (colors only).
  useEffect(() => {
    const theme = parseThemeFromHash(window.location.hash);
    if (!theme) return;
    const root = document.documentElement;
    if (theme.bg_color) root.style.setProperty('--ma-tg-bg', theme.bg_color);
    if (theme.secondary_bg_color) root.style.setProperty('--ma-tg-surface', theme.secondary_bg_color);
    if (theme.text_color) root.style.setProperty('--ma-tg-text', theme.text_color);
  }, []);

  const exchange = useCallback(async (initData: string): Promise<MiniAppSession> => {
    return apiRequest<MiniAppSession>('/telegram/miniapp/session', {
      method: 'POST',
      body: { initData },
    });
  }, []);

  const boot = useCallback(async () => {
    setPhase('boot');
    setPhaseMessage('');
    const webApp = telegramWebApp();
    try {
      webApp?.ready?.();
      webApp?.expand?.();
    } catch {
      /* optional Telegram SDK calls must never break boot */
    }
    const initData = resolveInitData(webApp?.initData, window.location.hash);
    if (!initData || !looksLikeInitData(initData)) {
      setPhase('blocked');
      setPhaseMessage('این صفحه فقط از داخل تلگرام قابل استفاده است؛ مینی‌اپ را از دکمهٔ ربات باز کنید.');
      return;
    }
    initDataRef.current = initData;
    try {
      const session = await exchange(initData);
      if (!aliveRef.current) return;
      tokenRef.current = session.token;
      setUser(session.user);
      setPhase('ready');
    } catch (error) {
      if (!aliveRef.current) return;
      if (error instanceof ApiError && error.status === 403) {
        setPhase('blocked');
        setPhaseMessage(error.message);
      } else if (error instanceof ApiError && error.status === 401) {
        setPhase('blocked');
        setPhaseMessage('اطلاعات احراز هویت تلگرام نامعتبر یا منقضی است؛ مینی‌اپ را دوباره باز کنید.');
      } else {
        setPhase('error');
        setPhaseMessage(errorMessage(error));
      }
    }
  }, [exchange]);

  useEffect(() => {
    void boot();
  }, [boot]);

  // Browser back/forward maps to the internal route stack.
  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      const next = (event.state as { maRoute?: Route } | null)?.maRoute;
      if (next) setRoute(next);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Telegram BackButton (when an SDK is present) closes the current drill-down.
  useEffect(() => {
    const backButton = telegramWebApp()?.BackButton;
    if (!backButton) return;
    const onBack = () => {
      if (routeRef.current.name === 'dashboard' || routeRef.current.name === 'analytics'
        || routeRef.current.name === 'customers' || routeRef.current.name === 'orders'
        || routeRef.current.name === 'settlements') return;
      navigate({ name: routeRef.current.name === 'settlement' ? 'settlements' : 'customers' });
    };
    if (route.name === 'dashboard' || route.name === 'analytics' || route.name === 'customers'
      || route.name === 'orders' || route.name === 'settlements') {
      backButton.hide?.();
    } else {
      backButton.show?.();
      backButton.onClick?.(onBack);
    }
    return () => backButton.offClick?.(onBack);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route]);

  const navigate = useCallback((next: Route) => {
    setRoute(next);
    try {
      window.history.pushState({ maRoute: next }, '');
    } catch {
      /* history may be restricted in some WebViews; state navigation still works */
    }
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const request: Requester = useCallback(async <T,>(path: string): Promise<T> => {
    const token = tokenRef.current;
    if (!token) {
      throw new ApiError('UNAUTHORIZED', 'نشست معتبر نیست؛ مینی‌اپ را دوباره باز کنید.', 401);
    }
    try {
      return await apiRequest<T>(path, { token });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && initDataRef.current) {
        const session = await exchange(initDataRef.current);
        tokenRef.current = session.token;
        return apiRequest<T>(path, { token: session.token });
      }
      throw error;
    }
  }, [exchange]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    setRefreshKey((value) => value + 1);
    window.setTimeout(() => setRefreshing(false), 600);
  }, []);

  const logout = useCallback(async () => {
    const token = tokenRef.current;
    tokenRef.current = null;
    if (token) {
      await apiRequest('/auth/logout', { method: 'POST', token, body: {} }).catch(() => {});
    }
    setUser(null);
    setPhase('blocked');
    setPhaseMessage('از حساب خارج شدید. برای ورود دوباره، مینی‌اپ را از ربات باز کنید.');
  }, []);

  const rootTitle = useMemo(() => {
    if (route.name === 'ledger') return `گردش ${route.code}`;
    if (route.name === 'customer' || route.name === 'settlement') return route.title;
    const item = NAV_ITEMS.find((entry) => entry.route === route.name);
    return item?.label ?? 'داشبورد';
  }, [route]);

  if (phase === 'boot') {
    return (
      <main className="ma-shell ma-shell--center" dir="rtl">
        <StateBlock status="loading" />
      </main>
    );
  }

  if (phase === 'blocked' || phase === 'error' || !user) {
    return (
      <main className="ma-shell ma-shell--center" dir="rtl">
        <div className="ma-gate">
          <span className="ma-gate__logo" aria-hidden="true">
            <Icon semantic="navigation.reports" size={28} />
          </span>
          <h1 className="ma-gate__title">مینی‌اپ مالی آراسند</h1>
          <p className="ma-gate__text">{phaseMessage}</p>
          {phase === 'error' ? (
            <button type="button" className="ma-btn ma-btn--primary" onClick={() => void boot()}>
              <Icon semantic="actions.refresh" size={16} />
              تلاش دوباره
            </button>
          ) : null}
        </div>
      </main>
    );
  }

  const isRoot = NAV_ITEMS.some((item) => item.route === route.name);

  return (
    <main className="ma-shell" dir="rtl">
      <header className="ma-header">
        <div className="ma-header__text">
          <span className="ma-header__eyebrow">مینی‌اپ مالی</span>
          <h1 className="ma-header__title">{rootTitle}</h1>
          <span className="ma-header__user">{user.displayName}</span>
        </div>
        <div className="ma-header__actions">
          <button
            type="button"
            className="ma-icon-btn"
            onClick={refresh}
            aria-label="به‌روزرسانی"
            title="به‌روزرسانی"
          >
            <Icon semantic="actions.refresh" size={18} spin={refreshing} />
          </button>
          <button
            type="button"
            className="ma-icon-btn"
            onClick={() => void logout()}
            aria-label="خروج"
            title="خروج"
          >
            <Icon semantic="actions.close" size={18} />
          </button>
        </div>
      </header>

      {!isRoot ? (
        <div className="ma-back-row">
          <button
            type="button"
            className="ma-btn ma-btn--ghost"
            onClick={() => navigate(
              route.name === 'settlement'
                ? { name: 'settlements' }
                : route.name === 'ledger' || route.name === 'customer'
                  ? { name: 'customers' }
                  : { name: 'dashboard' },
            )}
          >
            <Icon semantic="actions.back" size={16} />
            بازگشت
          </button>
        </div>
      ) : null}

      <div className="ma-content">
        {route.name === 'dashboard' ? <DashboardView request={request} onRefreshKey={refreshKey} /> : null}
        {route.name === 'analytics' ? <AnalyticsView request={request} onRefreshKey={refreshKey} /> : null}
        {route.name === 'customers' ? (
          <CustomersView
            request={request}
            onRefreshKey={refreshKey}
            onOpenCustomer={(id, title) => navigate({ name: 'customer', id, title })}
            onOpenSettlement={(id, title) => navigate({ name: 'settlement', customerId: id, title })}
          />
        ) : null}
        {route.name === 'orders' ? (
          <OrdersView
            request={request}
            onRefreshKey={refreshKey}
            onOpenLedger={(projectId, code) => navigate({ name: 'ledger', projectId, code })}
          />
        ) : null}
        {route.name === 'settlements' ? (
          <SettlementsPicker
            request={request}
            onRefreshKey={refreshKey}
            onOpenSettlement={(id, title) => navigate({ name: 'settlement', customerId: id, title })}
          />
        ) : null}
        {route.name === 'customer' ? (
          <CustomerDetailView
            request={request}
            customerId={route.id}
            onOpenSettlement={(id, title) => navigate({ name: 'settlement', customerId: id, title })}
            onOpenLedger={(projectId, code) => navigate({ name: 'ledger', projectId, code })}
          />
        ) : null}
        {route.name === 'ledger' ? (
          <LedgerView request={request} projectId={route.projectId} code={route.code} />
        ) : null}
        {route.name === 'settlement' ? (
          <SettlementView request={request} customerId={route.customerId} onRefreshKey={refreshKey} />
        ) : null}
      </div>

      <nav className="ma-nav" aria-label="ناوبری مینی‌اپ">
        {NAV_ITEMS.map((item) => {
          const active = route.name === item.route
            || (item.route === 'customers' && (route.name === 'customer' || route.name === 'ledger'))
            || (item.route === 'settlements' && route.name === 'settlement');
          return (
            <button
              key={item.route}
              type="button"
              className={`ma-nav__item${active ? ' ma-nav__item--on' : ''}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => navigate({ name: item.route })}
            >
              <Icon semantic={item.icon} size={20} filled={active} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </main>
  );
}
