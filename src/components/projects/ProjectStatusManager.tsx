'use client';

/**
 * فاز ۱۲٫۵۳ — کارت «مدیریت وضعیت سفارش» برای مدیر.
 *
 * مسیر موازی نمی‌سازد: همان `ManualTransitionDialog` (با اعتبارسنجی
 * `assertManualTransition` در سرور) و همان `CancelSettlementDialog`
 * (`resolveCancelSplit`) را باز می‌کند. این کارت فقط یک نقطهٔ ورود روشن و
 * یکپارچه برای سه اقدام حساس می‌سازد:
 *
 *   ۱) تغییر وضعیت به یکی از گام‌های مجاز بعدی
 *   ۲) انتقال صریح به اجرا بدون دریافت بیعانه
 *   ۳) لغو سفارش با تقسیم وجه
 *
 * ⚠️ هیچ قاعده‌ای این‌جا تصمیم نهایی نیست؛ همهٔ محدودیت‌ها در Backend دوباره
 *    بررسی می‌شوند.
 */

import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import type { Project } from '@/lib/projects/api';
import { statusText } from './ui-utils';

export interface ProjectStatusManagerProps {
  project: Project;
  /** گام‌های مجاز بعدی که سرور اعلام کرده است. */
  allowedTransitions: readonly string[];
  busy?: boolean;
  onManualTransition: () => void;
  onSkipDeposit: () => void;
  onCancel: () => void;
}

/** وضعیت‌هایی که عبور از بیعانه در آن‌ها قابل درخواست است. */
const SKIP_DEPOSIT_STATUSES = new Set(['pending_review', 'awaiting_deposit', 'awaiting_final_quote']);

export function ProjectStatusManager({
  project,
  allowedTransitions,
  busy = false,
  onManualTransition,
  onSkipDeposit,
  onCancel,
}: ProjectStatusManagerProps) {
  const canSkipDeposit = SKIP_DEPOSIT_STATUSES.has(project.status)
    && allowedTransitions.includes('in_progress');
  const terminal = project.status === 'cancelled' || project.status === 'completed';

  return (
    <Card>
      <CardHeader title="مدیریت وضعیت سفارش" />
      <CardBody>
        <div className="prj-status-manager">
          <p className="prj-status-manager__current">
            وضعیت فعلی: <strong>{statusText(project.status)}</strong>
          </p>
          <p className="prj-note">
            انتقال فقط به گام‌های بعدی و تا مرحلهٔ ارسال فایل نهایی مجاز است؛ هر گام در سرور
            دوباره اعتبارسنجی می‌شود.
          </p>

          {allowedTransitions.length > 0 ? (
            <p className="prj-status-manager__allowed">
              گام‌های مجاز: {allowedTransitions.map(statusText).join(' ← ')}
            </p>
          ) : (
            <p className="prj-note">
              {terminal ? 'این سفارش در وضعیت پایانی است.' : 'گام بعدی خودکاری برای این وضعیت تعریف نشده است.'}
            </p>
          )}

          <div className="prj-actions">
            <Button
              variant="primary"
              size="sm"
              disabled={busy || terminal}
              onClick={onManualTransition}
            >
              تغییر وضعیت
            </Button>
            {canSkipDeposit ? (
              <Button variant="outline" size="sm" disabled={busy} onClick={onSkipDeposit}>
                انتقال به اجرا بدون دریافت بیعانه
              </Button>
            ) : null}
            <Button
              variant="danger"
              size="sm"
              disabled={busy || terminal}
              onClick={onCancel}
            >
              لغو سفارش و تقسیم وجه
            </Button>
          </div>

          <p className="prj-note">
            «انتقال به اجرا بدون دریافت بیعانه» هیچ پرداخت یا درخواست پرداخت نمی‌سازد؛ در این حالت
            مبلغ تسویه برابر کل مبلغ کار خواهد بود.
          </p>
        </div>
      </CardBody>
    </Card>
  );
}
