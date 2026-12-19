'use client';

/**
 * فاز ۱۲٫۶۶ بستهٔ ۷ — گزارش «از آخرین تسویه» و ناوبری دوره‌های تسویه.
 *
 * ⚠️ تمام مقادیر از Backend می‌آیند؛ مالکیت مشتری در سرور اعتبارسنجی می‌شود.
 *    در نمای مدیر، شناسهٔ مشتری فقط به مسیر مدیریتی می‌رود.
 */

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/account';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { JalaliDate } from '@/components/ui/JalaliDate';
import { Money } from '@/components/ui/Money';
import { Skeleton } from '@/components/ui/Skeleton';
import { downloadAuthorizedReport } from '@/lib/reports/download';

interface SettlementRow {
  id: string;
  at: string;
  effectiveDate: string;
  kind: string;
  title: string;
  description: string | null;
  documentType: string;
  amount: number;
  runningBalance: number;
  projectId: string | null;
  projectCode: string | null;
  isSettlement: boolean;
}

interface SettlementPeriod {
  index: number;
  isCurrent: boolean;
  openingBalance: number;
  closingBalance: number;
  balanceBeforeLastSettlement: number | null;
  settlement: { at: string; amount: number; correlationId: string | null; reference: string | null } | null;
  rows: SettlementRow[];
}

interface SettlementReport {
  customer: { id: string; username: string; displayName: string };
  receivables: number;
  creditBalance: number;
  walletAvailable: number;
  walletReserved: number;
  currentBalance: number;
  currentPeriodIndex: number;
  periodCount: number;
  canPrev: boolean;
  canNext: boolean;
  selectedPeriod: SettlementPeriod;
  unitLabel?: string;
}

function signedAmount(value: number) {
  if (value === 0) return <Money value={0} />;
  return (
    <span className="tabular">
      {value > 0 ? '+' : '−'}
      <Money value={Math.abs(value)} />
    </span>
  );
}

export function SettlementReportPanel({
  adminCustomerId,
  onClose,
}: {
  adminCustomerId?: string;
  onClose?: () => void;
}) {
  const { authedRequest, token } = useAuth();
  const [period, setPeriod] = useState<number | null>(null);
  const [report, setReport] = useState<SettlementReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const basePath = adminCustomerId
    ? `/admin/reports/settlements/${encodeURIComponent(adminCustomerId)}`
    : '/reports/me/settlements';

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = period === null ? '' : `?period=${period}`;
      const data = await authedRequest<SettlementReport>(`${basePath}${query}`);
      setReport(data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'دریافت گزارش تسویه انجام نشد');
    } finally {
      setLoading(false);
    }
  }, [authedRequest, basePath, period]);

  useEffect(() => { void load(); }, [load]);

  async function exportReport(format: 'csv' | 'xlsx') {
    if (!token || !report) return;
    setExporting(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (period !== null) params.set('period', String(period));
      params.set('format', format);
      await downloadAuthorizedReport(`${basePath}?${params.toString()}`, token, `settlement.${format}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'دریافت خروجی انجام نشد');
    } finally {
      setExporting(false);
    }
  }

  if (loading && !report) return <Skeleton height={180} />;
  if (error && !report) {
    return (
      <div className="rpt-note" role="alert">
        {error}
        <div style={{ marginTop: 'var(--sp-2)' }}>
          <Button size="sm" variant="outline" onClick={() => { void load(); }}>تلاش دوباره</Button>
        </div>
      </div>
    );
  }
  if (!report) return null;

  const selected = report.selectedPeriod;

  return (
    <div className="prj-stack">
      <Card>
        <CardHeader
          title="گزارش از آخرین تسویه"
          actions={
            <>
              <Button
                size="sm" variant="outline" disabled={exporting}
                onClick={() => void exportReport('csv')}
              >
                خروجی CSV
              </Button>
              <Button
                size="sm" variant="outline" disabled={exporting}
                onClick={() => void exportReport('xlsx')}
              >
                خروجی Excel
              </Button>
              {onClose ? <Button size="sm" variant="ghost" onClick={onClose}>بستن</Button> : null}
            </>
          }
        />
        <CardBody>
          {error ? <div className="prj-alert" role="alert">{error}</div> : null}
          {adminCustomerId ? (
            <p className="prj-note">مشتری: <strong>{report.customer.displayName}</strong> (@{report.customer.username})</p>
          ) : null}
          <div className="fin-stats">
            <div>
              <span>مانده کل بدهی</span>
              <strong><Money value={report.receivables} /></strong>
            </div>
            <div>
              <span>موجودی کیف پول</span>
              <strong><Money value={report.walletAvailable} /></strong>
            </div>
            <div>
              <span>اعتبار مشتری</span>
              <strong><Money value={report.creditBalance} /></strong>
            </div>
            <div>
              <span>تعداد دوره‌ها</span>
              <strong>{report.periodCount.toLocaleString('fa-IR')}</strong>
            </div>
          </div>
          <p className="prj-note">
            بدهی شما <Money value={report.receivables} /> است؛ موجودی کیف پول شما <Money value={report.walletAvailable} /> است
            و می‌توانید در صورت تمایل از آن برای پرداخت بدهی استفاده کنید.
            موجودی کیف پول تا زمانی که پرداخت واقعی ثبت و تأیید نشود از بدهی کم نمی‌شود.
          </p>
          <p className="prj-note">
            این گزارش فقط سفارش‌های اعتباری را نشان می‌دهد؛ سفارش نقدی در آن نمی‌آید.
          </p>

          <div className="prj-action-cell" role="group" aria-label="جابه‌جایی دورهٔ تسویه">
            <Button
              size="sm" variant="outline" disabled={!report.canPrev}
              onClick={() => setPeriod(selected.index - 1)}
            >
              دوره تسویه قبلی
            </Button>
            <Badge tone={selected.isCurrent ? 'info' : 'neutral'}>
              دوره {(selected.index + 1).toLocaleString('fa-IR')} از {report.periodCount.toLocaleString('fa-IR')}
              {selected.isCurrent ? ' — جاری' : ''}
            </Badge>
            <Button
              size="sm" variant="outline" disabled={!report.canNext}
              onClick={() => setPeriod(selected.index + 1)}
            >
              دوره تسویه بعدی
            </Button>
          </div>

          <div className="fin-stats">
            <div>
              <span>مانده ابتدای دوره</span>
              <strong><Money value={selected.openingBalance} /></strong>
            </div>
            {selected.balanceBeforeLastSettlement !== null ? (
              <div>
                <span>مانده پیش از تسویهٔ دوره</span>
                <strong><Money value={selected.balanceBeforeLastSettlement} /></strong>
              </div>
            ) : null}
            {selected.settlement ? (
              <div>
                <span>تسویهٔ دوره</span>
                <strong><Money value={selected.settlement.amount} /></strong>
              </div>
            ) : null}
            <div>
              <span>مانده پایان دوره</span>
              <strong><Money value={selected.closingBalance} /></strong>
            </div>
          </div>

          {selected.rows.length === 0 ? (
            <EmptyState title="در این دوره رویداد مالی ثبت نشده است" />
          ) : (
            <div className="prj-table-wrap">
              <table className="prj-table rpt-table">
                <thead>
                  <tr>
                    <th scope="col">تاریخ مؤثر</th>
                    <th scope="col">نوع</th>
                    <th scope="col">شرح</th>
                    <th scope="col">مبلغ</th>
                    <th scope="col">مانده تجمعی</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.rows.map((row) => (
                    <tr key={row.id}>
                      <td data-label="تاریخ مؤثر"><JalaliDate value={row.at} variant="date" /></td>
                      <td data-label="نوع">{row.documentType}</td>
                      <td data-label="شرح">
                        <strong>{row.title}</strong>
                        {row.projectCode ? <span className="prj-muted"> — {row.projectCode}</span> : null}
                        {row.description ? <div className="prj-muted">{row.description}</div> : null}
                      </td>
                      <td className="rpt-num" data-label="مبلغ">{signedAmount(row.amount)}</td>
                      <td className="rpt-num" data-label="مانده تجمعی"><Money value={row.runningBalance} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
