'use client';

/**
 * فاز ۱۲٫۶۶ بستهٔ ۷ — گردش حساب مشتری (بدهکار/بستانکار/مانده تجمعی).
 * منبع داده فقط Backend است؛ مشتری فقط حساب خودش را می‌بیند.
 */

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/account';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Field';
import { JalaliDate } from '@/components/ui/JalaliDate';
import { Money } from '@/components/ui/Money';
import { Skeleton } from '@/components/ui/Skeleton';
import { downloadAuthorizedReport } from '@/lib/reports/download';

interface StatementRow {
  at: string;
  effectiveDate: string;
  kind: string;
  title: string;
  description: string | null;
  documentType: string;
  debit: number;
  credit: number;
  runningBalance: number;
  projectCode: string | null;
}

interface StatementReport {
  customer: { id: string; username: string; displayName: string };
  summary: { receivables: number; creditBalance: number; walletAvailable: number; walletReserved: number };
  openingBalance: number;
  closingBalance: number;
  rows: StatementRow[];
  totals: { debit: number; credit: number };
}

export function AccountLedgerPanel({ adminCustomerId }: { adminCustomerId?: string }) {
  const { authedRequest, token } = useAuth();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [report, setReport] = useState<StatementReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const basePath = adminCustomerId
    ? `/admin/reports/account-ledger/${encodeURIComponent(adminCustomerId)}`
    : '/reports/me/account-ledger';

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      const query = params.toString();
      const data = await authedRequest<StatementReport>(`${basePath}${query ? `?${query}` : ''}`);
      setReport(data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'دریافت گردش حساب انجام نشد');
    } finally {
      setLoading(false);
    }
  }, [authedRequest, basePath, from, to]);

  useEffect(() => { void load(); }, [load]);

  async function exportReport(format: 'csv' | 'xlsx') {
    if (!token) return;
    try {
      const params = new URLSearchParams();
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      params.set('format', format);
      await downloadAuthorizedReport(`${basePath}?${params.toString()}`, token, `account-ledger.${format}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'دریافت خروجی انجام نشد');
    }
  }

  return (
    <Card>
      <CardHeader
        title="گردش حساب"
        actions={
          <>
            <Button size="sm" variant="outline" onClick={() => void exportReport('csv')}>خروجی CSV</Button>
            <Button size="sm" variant="outline" onClick={() => void exportReport('xlsx')}>خروجی Excel</Button>
          </>
        }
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
        <div className="fin-form">
          <label htmlFor="ledger-from">از تاریخ (میلادی)</label>
          <Input id="ledger-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          <label htmlFor="ledger-to">تا تاریخ (میلادی)</label>
          <Input id="ledger-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          <Button size="sm" variant="outline" onClick={() => { void load(); }}>اعمال فیلتر</Button>
        </div>

        {loading && !report ? <Skeleton height={160} /> : report ? (
          <div className="prj-stack">
            <div className="fin-stats">
              <div><span>مانده بدهی (مطالبات)</span><strong><Money value={report.summary.receivables} /></strong></div>
              <div><span>اعتبار مشتری</span><strong><Money value={report.summary.creditBalance} /></strong></div>
              <div><span>کیف پول آزاد</span><strong><Money value={report.summary.walletAvailable} /></strong></div>
              <div><span>مانده ابتدای دوره</span><strong><Money value={report.openingBalance} /></strong></div>
              <div><span>مانده پایان دوره</span><strong><Money value={report.closingBalance} /></strong></div>
            </div>
            {report.rows.length === 0 ? (
              <EmptyState title="در این بازه رویداد مالی ثبت نشده است" />
            ) : (
              <div className="prj-table-wrap">
                <table className="prj-table rpt-table">
                  <thead>
                    <tr>
                      <th scope="col">تاریخ مؤثر</th>
                      <th scope="col">نوع سند</th>
                      <th scope="col">شرح</th>
                      <th scope="col">بدهکار</th>
                      <th scope="col">بستانکار</th>
                      <th scope="col">مانده تجمعی</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.rows.map((row) => (
                      <tr key={`${row.at}-${row.title}-${row.runningBalance}`}>
                        <td data-label="تاریخ مؤثر"><JalaliDate value={row.at} variant="date" /></td>
                        <td data-label="نوع سند">{row.documentType}</td>
                        <td data-label="شرح">
                          <strong>{row.title}</strong>
                          {row.projectCode ? <span className="prj-muted"> — {row.projectCode}</span> : null}
                          {row.description ? <div className="prj-muted">{row.description}</div> : null}
                        </td>
                        <td className="rpt-num" data-label="بدهکار">{row.debit ? <Money value={row.debit} /> : '—'}</td>
                        <td className="rpt-num" data-label="بستانکار">{row.credit ? <Money value={row.credit} /> : '—'}</td>
                        <td className="rpt-num" data-label="مانده تجمعی"><Money value={row.runningBalance} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}
