'use client';

/**
 * فاز ۱۲٫۵۳ — گزارش‌های مالی مدیر.
 *
 * سه نمای پشت‌سرهم با Drill-down واقعی:
 *   فهرست مشتریان ← سفارش‌های مشتری ← گردش مالی سفارش
 *
 * ⚠️ هیچ محاسبهٔ مالی در این کامپوننت انجام نمی‌شود؛ همهٔ اعداد از
 * `/api/v1/admin/reports/*` می‌آیند (منبع حقیقت: دفتر تخصیص).
 */

import { useEffect, useMemo, useState } from 'react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Money } from '@/components/ui/Money';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/lib/account';
import { createFinanceApi } from '@/lib/finance/api';
import type { ReportCustomerSummary, ReportLedger, ReportOrderSummary } from '@/lib/finance/api';

type View =
  | { name: 'customers' }
  | { name: 'customer'; id: string; title: string }
  | { name: 'ledger'; id: string; title: string };

const QUALITY_LABEL: Record<string, string> = {
  verified: 'تأییدشده',
  legacy: 'دادهٔ تاریخی',
  inconsistent: 'ناسازگار',
};

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <span>{label}</span>
      <strong><Money value={value} /></strong>
    </div>
  );
}

export function AdminReportsPanel() {
  const { authedRequest } = useAuth();
  const api = useMemo(() => createFinanceApi(authedRequest), [authedRequest]);
  const [view, setView] = useState<View>({ name: 'customers' });
  const [customers, setCustomers] = useState<ReportCustomerSummary[] | null>(null);
  const [customer, setCustomer] = useState<{ summary: ReportCustomerSummary; orders: ReportOrderSummary[] } | null>(null);
  const [ledger, setLedger] = useState<ReportLedger | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setError(null);
    setCustomer(null);
    setLedger(null);
    const run = async () => {
      try {
        if (view.name === 'customers') {
          const rows = await api.reportCustomers();
          if (alive) setCustomers(rows);
        } else if (view.name === 'customer') {
          const data = await api.reportCustomer(view.id);
          if (alive) setCustomer(data);
        } else {
          const data = await api.reportLedger(view.id);
          if (alive) setLedger(data);
        }
      } catch (caught) {
        if (alive) setError(caught instanceof Error ? caught.message : 'دریافت گزارش انجام نشد');
      }
    };
    void run();
    return () => { alive = false; };
  }, [api, view]);

  const back = view.name === 'ledger'
    ? () => setView({ name: 'customer', id: ledger?.summary.customerId ?? '', title: 'بازگشت به مشتری' })
    : view.name === 'customer'
      ? () => setView({ name: 'customers' })
      : null;

  return (
    <div className="prj-stack">
      <Card>
        <CardHeader
          title={view.name === 'customers' ? 'گزارش مالی مشتریان' : view.name === 'customer' ? 'گزارش مشتری' : 'گردش مالی سفارش'}
          actions={back ? <Button variant="ghost" size="sm" onClick={back}>بازگشت</Button> : null}
        />
        <CardBody>
          {error ? <p className="prj-note" role="alert">{error}</p> : null}

          {view.name === 'customers' ? (
            !customers ? <Skeleton height={120} /> : (
              <div className="prj-table-wrap">
                <table className="prj-table">
                  <thead>
                    <tr>
                      <th scope="col">مشتری</th>
                      <th scope="col">سفارش‌ها</th>
                      <th scope="col">ارزش سفارش‌ها</th>
                      <th scope="col">پرداخت مؤثر</th>
                      <th scope="col">ماندهٔ باز</th>
                      <th scope="col">در انتظار تأیید</th>
                      <th scope="col">کیف پول</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map((row) => (
                      <tr
                        key={row.customerId}
                        onClick={() => setView({ name: 'customer', id: row.customerId, title: row.displayName })}
                        style={{ cursor: 'pointer' }}
                      >
                        <td>{row.displayName}</td>
                        <td>{row.orders}</td>
                        <td><Money value={row.orderValue} /></td>
                        <td><Money value={row.effectivePaid} /></td>
                        <td><Money value={row.openBalance} /></td>
                        <td><Money value={row.pendingDeclared} /></td>
                        <td><Money value={row.walletAvailable} /></td>
                      </tr>
                    ))}
                    {customers.length === 0 ? (
                      <tr><td colSpan={7}>مشتری‌ای با سفارش ثبت نشده است.</td></tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            )
          ) : null}

          {view.name === 'customer' ? (
            !customer ? <Skeleton height={120} /> : (
              <>
                <div className="fin-stats">
                  <Stat label="ارزش سفارش‌ها" value={customer.summary.orderValue} />
                  <Stat label="پرداخت مؤثر" value={customer.summary.effectivePaid} />
                  <Stat label="ماندهٔ باز" value={customer.summary.openBalance} />
                  <Stat label="در انتظار تأیید" value={customer.summary.pendingDeclared} />
                  <Stat label="کیف پول آزاد" value={customer.summary.walletAvailable} />
                  <Stat label="کیف پول رزرو" value={customer.summary.walletReserved} />
                </div>
                <div className="prj-table-wrap">
                  <table className="prj-table">
                    <thead>
                      <tr>
                        <th scope="col">سفارش</th>
                        <th scope="col">وضعیت</th>
                        <th scope="col">ارزش</th>
                        <th scope="col">پرداخت مؤثر</th>
                        <th scope="col">مانده</th>
                        <th scope="col">کیفیت داده</th>
                      </tr>
                    </thead>
                    <tbody>
                      {customer.orders.map((order) => (
                        <tr
                          key={order.projectId}
                          onClick={() => setView({ name: 'ledger', id: order.projectId, title: order.code })}
                          style={{ cursor: 'pointer' }}
                        >
                          <td>{order.code} — {order.name}</td>
                          <td>{order.status}</td>
                          <td><Money value={order.orderValue} /></td>
                          <td><Money value={order.effectivePaid} /></td>
                          <td><Money value={order.openBalance} /></td>
                          <td>{QUALITY_LABEL[order.dataQuality] ?? order.dataQuality}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )
          ) : null}

          {view.name === 'ledger' ? (
            !ledger ? <Skeleton height={120} /> : (
              <>
                <div className="fin-stats">
                  <Stat label="ارزش سفارش" value={ledger.summary.orderValue} />
                  <Stat label="پرداخت مؤثر" value={ledger.summary.effectivePaid} />
                  <Stat label="مانده" value={ledger.summary.openBalance} />
                  <Stat label="برگشت به کیف پول" value={ledger.summary.walletReturned} />
                  <Stat label="در انتظار تأیید" value={ledger.summary.pendingTotal} />
                </div>
                {ledger.summary.dataQuality !== 'verified' ? (
                  <p className="prj-note" role="status">
                    این سفارش دادهٔ مالی کامل ندارد ({QUALITY_LABEL[ledger.summary.dataQuality]}); ماندهٔ ردیفی
                    قابل اثبات نیست و با «—» نمایش داده می‌شود.
                  </p>
                ) : null}
                <div className="prj-table-wrap">
                  <table className="prj-table">
                    <thead>
                      <tr>
                        <th scope="col">تاریخ</th>
                        <th scope="col">رخداد</th>
                        <th scope="col">اعلام‌شده</th>
                        <th scope="col">تأییدشده</th>
                        <th scope="col">تخصیص به سفارش</th>
                        <th scope="col">برگشت به کیف پول</th>
                        <th scope="col">وضعیت</th>
                        <th scope="col">مانده پس از رخداد</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ledger.rows.map((row, index) => (
                        <tr key={`${row.at}-${index}`}>
                          <td>{new Date(row.at).toLocaleDateString('fa-IR')}</td>
                          <td>{row.kind}</td>
                          <td><Money value={row.declared} /></td>
                          <td><Money value={row.approved} /></td>
                          <td><Money value={row.escrowAllocated} /></td>
                          <td><Money value={row.walletReturned} /></td>
                          <td>{row.status}</td>
                          <td>{row.remainingAfter < 0 ? '—' : <Money value={row.remainingAfter} />}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )
          ) : null}
        </CardBody>
      </Card>
    </div>
  );
}
