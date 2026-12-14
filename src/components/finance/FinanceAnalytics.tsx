'use client';

/**
 * فاز ۱۲٫۵۴ — بخش تحلیل تاریخی داشبورد مالی مدیر.
 *
 * فیلترها (بازهٔ شمسی + کاربران) و شاخص انتخابی، همه در سرور اعمال می‌شوند؛
 * این کامپوننت فقط پارامتر می‌فرستد و نتیجه را رسم می‌کند.
 *
 * ⚠️ نمودار کتابخانه ندارد: ۱۲ ستون CSS با ارتفاع نسبی. در حالت «تمام
 *    سال‌ها» هر ستون جمع همان ماه در همهٔ سال‌ها است و با کلیک، تفکیک سال
 *    زیر نمودار نمایش داده می‌شود.
 * ⚠️ دو فیلد «محدوده تاریخ» از همان `JalaliDatePicker` مرکزی استفاده می‌کنند و
 *    مقدارشان `YYYY-MM-DD` میلادیِ **روز تقویمی تهران** است؛ همان قرارداد API.
 *    سرور خودش بازه را به `[نیمه‌شب تهرانِ روز شروع، نیمه‌شب تهرانِ روز بعد)`
 *    تبدیل می‌کند. هیچ `T00:00:00Z` در فرانت ساخته نمی‌شود تا روز یک روز
 *    جابه‌جا نشود (فاز ۱۲٫۶۶ بستهٔ ۶).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { JalaliDatePicker } from '@/components/ui/JalaliDatePicker';
import { Money } from '@/components/ui/Money';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatNumberFa } from '@/lib/datetime';
import { jalaliMonthLength } from '@/lib/jalali';
import { isoDateFromJalali } from '@/lib/jalali-input.mjs';
import { useAuth } from '@/lib/account';
import { createFinanceApi } from '@/lib/finance/api';
import type {
  AnalyticsMetric,
  AnalyticsMonth,
  AnalyticsResult,
  ReportCustomerSummary,
} from '@/lib/finance/api';

const METRICS: Array<{ value: AnalyticsMetric; label: string }> = [
  { value: 'payments', label: 'پرداخت‌های قطعی' },
  { value: 'orders', label: 'تعداد سفارش‌های ثبت‌شده' },
  { value: 'cancelled', label: 'تعداد سفارش‌های لغوشده' },
];

const METRIC_UNIT: Record<AnalyticsMetric, 'money' | 'count'> = {
  payments: 'money',
  orders: 'count',
  cancelled: 'count',
};

/**
 * بازهٔ دقیق یک سال شمسی: از ۱ فروردین تا آخرین روز اسفند، به قرارداد
 * `YYYY-MM-DD` میلادی (روز تقویمی تهران). هیچ تقریب مارس پیشین لازم نیست.
 */
function yearRange(year: number): { from: string; to: string } {
  const from = isoDateFromJalali({ jy: year, jm: 1, jd: 1 }) ?? '';
  const esfandLength = jalaliMonthLength(year, 12);
  const to = isoDateFromJalali({ jy: year, jm: 12, jd: esfandLength }) ?? '';
  return { from, to };
}

/** سال جاری شمسی از ساعت مرورگر (فقط برای پیش‌فرض فیلتر). */
function currentJalaliYear(): number {
  const formatted = new Intl.DateTimeFormat('fa-IR-u-nu-latn', { year: 'numeric' }).format(new Date());
  const numeric = Number(formatted.replace(/[^0-9]/g, ''));
  return Number.isFinite(numeric) && numeric > 1200 ? numeric : 0;
}

function formatValue(value: number, unit: 'money' | 'count') {
  return unit === 'money' ? <Money value={value} /> : <>{formatNumberFa(value)}</>;
}

export function FinanceAnalytics() {
  const { authedRequest } = useAuth();
  const api = useMemo(() => createFinanceApi(authedRequest), [authedRequest]);

  const [metric, setMetric] = useState<AnalyticsMetric>('payments');
  const [scope, setScope] = useState<'all' | 'year' | 'range'>('all');
  const [year, setYear] = useState<string>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selectedCustomers, setSelectedCustomers] = useState<string[]>([]);
  const [customers, setCustomers] = useState<ReportCustomerSummary[]>([]);
  const [result, setResult] = useState<AnalyticsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openMonth, setOpenMonth] = useState<number | null>(null);

  const rangeError = scope === 'range' && from && to && from > to
    ? 'تاریخ شروع نباید بعد از تاریخ پایان باشد.'
    : null;

  useEffect(() => {
    let alive = true;
    void api.reportCustomers()
      .then((rows) => { if (alive) setCustomers(rows); })
      .catch(() => { /* فهرست کاربران فقط برای فیلتر است؛ خطا مانع نمودار نیست. */ });
    return () => { alive = false; };
  }, [api]);

  const load = useCallback(async () => {
    if (rangeError) return;
    setLoading(true);
    setError(null);
    try {
      const query = scope === 'year' && year
        ? { metric, ...yearRange(Number(year)) }
        : scope === 'range' && from && to
          ? { metric, from, to }
          : { metric };
      const data = await api.reportAnalytics({
        ...query,
        ...(selectedCustomers.length > 0 ? { customerIds: selectedCustomers } : {}),
      });
      setResult(data);
      setOpenMonth(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'تحلیل دریافت نشد');
    } finally {
      setLoading(false);
    }
  }, [api, metric, scope, year, from, to, selectedCustomers, rangeError]);

  useEffect(() => { void load(); }, [load]);

  /**
   * پیش‌فرض طبق الحاقیه: «سال جاری شمسی»، حتی اگر در آن سال فعالیتی نبوده
   * باشد. فقط یک‌بار اعمال می‌شود تا انتخاب کاربر بازنویسی نشود.
   */
  const defaultApplied = useRef(false);
  useEffect(() => {
    if (!result || defaultApplied.current) return;
    defaultApplied.current = true;
    const current = currentJalaliYear();
    if (current > 0) {
      setYear(String(current));
      setScope('year');
    }
  }, [result]);

  /** سال‌های قابل انتخاب = سال‌های دارای فعالیت + سال جاری. */
  const yearOptions = useMemo(() => {
    const set = new Set<number>(result?.availableYears ?? []);
    const current = currentJalaliYear();
    if (current > 0) set.add(current);
    return [...set].sort((a, b) => b - a);
  }, [result?.availableYears]);

  const unit = METRIC_UNIT[metric];
  const max = Math.max(1, ...(result?.months ?? []).map((item) => item.value));
  const openBucket: AnalyticsMonth | null =
    result && openMonth !== null ? result.months[openMonth] ?? null : null;

  return (
    <div className="prj-stack rpt-analytics">
      <div className="rpt-filters">
        <label>
          بازهٔ زمانی
          <select
            value={scope === 'year' ? `year:${year}` : scope}
            onChange={(event) => {
              const value = event.target.value;
              if (value.startsWith('year:')) {
                setScope('year');
                setYear(value.slice(5));
              } else {
                setScope(value as 'all' | 'range');
              }
            }}
          >
            <option value="all">تمام سال‌ها</option>
            <option value="range">محدوده تاریخ</option>
            {yearOptions.map((item) => (
              <option key={item} value={`year:${item}`}>{formatNumberFa(item)}</option>
            ))}
          </select>
        </label>

        {scope === 'range' ? (
          <>
            <JalaliDatePicker
              id="analytics-from"
              label="از تاریخ"
              value={from || null}
              onChange={(next) => setFrom(next ?? '')}
              max={to || null}
            />
            <JalaliDatePicker
              id="analytics-to"
              label="تا تاریخ"
              value={to || null}
              onChange={(next) => setTo(next ?? '')}
              min={from || null}
            />
          </>
        ) : null}

        <label>
          شاخص نمودار
          <select value={metric} onChange={(event) => setMetric(event.target.value as AnalyticsMetric)}>
            {METRICS.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
        </label>

        <details className="rpt-filter-users">
          <summary>
            کاربران: {selectedCustomers.length === 0
              ? 'تمام کاربران'
              : `${formatNumberFa(selectedCustomers.length)} انتخاب‌شده`}
          </summary>
          <div className="rpt-filter-users__body">
            <label className="rpt-filter-users__all">
              <input
                type="checkbox"
                checked={selectedCustomers.length === 0}
                onChange={() => setSelectedCustomers([])}
              />
              تمام کاربران
            </label>
            {customers.map((item) => (
              <label key={item.customerId}>
                <input
                  type="checkbox"
                  checked={selectedCustomers.includes(item.customerId)}
                  onChange={(event) => {
                    setSelectedCustomers((previous) => (
                      event.target.checked
                        ? [...previous, item.customerId]
                        : previous.filter((id) => id !== item.customerId)
                    ));
                  }}
                />
                {item.displayName}
              </label>
            ))}
          </div>
        </details>
      </div>

      {rangeError ? <p className="rpt-note" role="alert">{rangeError}</p> : null}
      {error ? (
        <div className="rpt-note" role="alert">
          {error}
          <div style={{ marginTop: 'var(--sp-2)' }}>
            <Button size="sm" variant="outline" onClick={() => { void load(); }}>تلاش دوباره</Button>
          </div>
        </div>
      ) : null}

      {!result ? (loading || !error ? <Skeleton height={220} /> : null) : (
        <>
          <div className="rpt-chart-bars" role="img" aria-label="نمودار ماهانهٔ شاخص انتخابی">
            {result.months.map((bucket, index) => {
              const height = Math.round((bucket.value / max) * 100);
              const isOpen = openMonth === index;
              return (
                <button
                  key={bucket.month}
                  type="button"
                  className="rpt-chart-bars__col"
                  aria-pressed={isOpen}
                  aria-label={`${bucket.label}: ${bucket.value}`}
                  title={bucket.byYear.length > 1
                    ? `${bucket.label}: ${bucket.value} — ${bucket.byYear
                      .map((item) => `${formatNumberFa(item.year)}: ${item.value}`)
                      .join(' · ')}`
                    : `${bucket.label}: ${bucket.value}`}
                  onClick={() => setOpenMonth(isOpen ? null : index)}
                >
                  <span className="rpt-chart-bars__track">
                    <span
                      className="rpt-chart-bars__fill"
                      style={{ height: `${Math.max(bucket.value > 0 ? 4 : 0, height)}%` }}
                    />
                  </span>
                  <span className="rpt-chart-bars__label">{bucket.label}</span>
                </button>
              );
            })}
          </div>

          {openBucket && openBucket.byYear.length > 0 ? (
            <div className="rpt-note" role="status">
              <strong>{openBucket.label}</strong> — تفکیک سال:
              <ul className="rpt-year-breakdown">
                {openBucket.byYear.map((item) => (
                  <li key={item.year}>
                    <span>{formatNumberFa(item.year)}</span>
                    <strong>{formatValue(item.value, unit)}</strong>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="rpt-kpis">
            <div className="rpt-kpi">
              <span className="rpt-kpi__label">جمع دوره</span>
              <span className="rpt-kpi__value">{formatValue(result.total, unit)}</span>
            </div>
            <div className="rpt-kpi">
              <span className="rpt-kpi__label">دورهٔ مبنا</span>
              <span className="rpt-kpi__value">{formatValue(result.comparison.previous, unit)}</span>
            </div>
            <div className="rpt-kpi rpt-kpi--accent">
              <span className="rpt-kpi__label">تغییر</span>
              <span className="rpt-kpi__value">
                {result.comparison.percent === null
                  ? '—'
                  : `${formatNumberFa(result.comparison.percent)}٪`}
              </span>
              <span className="rpt-kpi__hint">
                {result.comparison.percent === null
                  ? 'دورهٔ مبنا صفر است؛ درصد تغییر معنا ندارد.'
                  : `${result.comparison.delta >= 0 ? 'افزایش' : 'کاهش'} نسبت به ${result.comparison.previousLabel}`}
              </span>
            </div>
          </div>

          <p className="rpt-note">
            «پرداخت قطعی» از دفتر تخصیص می‌آید (تخصیص به سفارش منهای برگشت به کیف پول)؛
            اعلام تأییدنشده و رزرو کیف پول در آن حساب نمی‌شود.
          </p>
        </>
      )}
    </div>
  );
}
