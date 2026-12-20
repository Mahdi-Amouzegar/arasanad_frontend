import type { IconSemanticKey, IconTone } from '@/lib/icons';

/**
 * نگاشت کارت‌های KPI داشبورد (مدیر و مشتری) به واژگان معنایی آیکن.
 * ⚠️ هر شناسهٔ کارت سرور فقط یک آیکن و یک لحن دارد؛ رنگ و آیکن از
 *    همین مرجع می‌آیند تا در تمام صفحات یکسان باشند.
 */
export interface DashboardCardVisual {
  icon: IconSemanticKey;
  tone: IconTone;
}

export const DASHBOARD_CARD_VISUALS: Record<string, DashboardCardVisual> = {
  new: { icon: 'status.awaitingReview', tone: 'warning' },
  active: { icon: 'status.inProgress', tone: 'primary' },
  payment: { icon: 'status.awaitingPayment', tone: 'warning' },
  delivery: { icon: 'status.readyForDelivery', tone: 'info' },
  payments: { icon: 'finance.payment', tone: 'primary' },
  disputes: { icon: 'ui.alert', tone: 'danger' },
  messages: { icon: 'messages.chat', tone: 'info' },
  refunds: { icon: 'finance.refund', tone: 'warning' },
};

const FALLBACK: DashboardCardVisual = { icon: 'reports.analytics', tone: 'neutral' };

export function dashboardCardVisual(id: string): DashboardCardVisual {
  return DASHBOARD_CARD_VISUALS[id] ?? FALLBACK;
}
