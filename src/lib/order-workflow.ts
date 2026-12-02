import type { TimelineStep, TimelineStepStatus } from '../components/ui/Timeline';
import { PROJECT_STATUS, type ProjectStatus } from './status';

/**
 * لایهٔ اختصاصی گردش کار سفارش.
 *
 * ⚠️ این تنها جایی است که «وضعیت سفارش» به «مراحل نمایشی» تبدیل می‌شود.
 *    کامپوننت پایه Timeline هیچ‌یک از این مفاهیم را نمیشناسد.
 *    این ماژول خالص است: فقط ورودی می‌گیرد و خروجی می‌سازد، نه API می‌خواند
 *    و نه وضعیتی را تغییر می‌دهد.
 */

export type WorkflowRole = 'admin' | 'customer';
export type WorkflowPath = 'cash' | 'credit';
export type StepTarget =
  | { kind: 'anchor'; id: string }
  | { kind: 'operations'; activityId: string }
  | { kind: 'payment'; stage: 'deposit' | 'final' }
  /**
   * فاز ۱۲٫۴۵: مرحلهٔ جاری «تأیید تسویه» برای مدیر — همان پنجرهٔ تأییدی که
   * دکمهٔ بالای صفحه با اقدام واقعی `approve_payment` باز می‌کند.
   */
  | { kind: 'approve'; paymentRequestId: string }
  | { kind: 'none' };

interface StageDef {
  id: string;
  path: WorkflowPath | 'both';
  title: Record<WorkflowRole, string>;
  description: Record<WorkflowRole, string>;
  responsible: 'admin' | 'customer' | 'system';
  target: StepTarget;
  /**
   * پنجرهٔ سرورمحورِ موجود که مرحلهٔ جاری مدیر باید باز کند.
   * ⚠️ فقط نام اقدام واقعی است؛ هیچ فرم/اعتبارسنجی تازه‌ای در Timeline ساخته نمی‌شود.
   */
  dialog?: 'approve_payment';
}

const STAGES: StageDef[] = [
  {
    id: 'created',
    path: 'both',
    title: { admin: 'دریافت سفارش', customer: 'ثبت سفارش' },
    description: { admin: 'سفارش وارد صف پردازش شد.', customer: 'سفارش شما ثبت شد.' },
    responsible: 'customer',
    target: { kind: 'anchor', id: 'prj-workflow' },
  },
  {
    id: 'quote',
    path: 'cash',
    title: { admin: 'تعیین نرخ بیعانه', customer: 'انتظار تعیین نرخ' },
    description: {
      admin: 'نرخ و مبلغ بیعانه را ثبت کنید.',
      customer: 'مدیر نرخ و مبلغ بیعانه را تعیین می‌کند.',
    },
    responsible: 'admin',
    target: { kind: 'anchor', id: 'prj-actions' },
  },
  {
    id: 'deposit',
    path: 'cash',
    // فاز ۱۲٫۴۶: عنوان مرحله از «انتظار پرداخت بیعانه» به «پرداخت بیعانه» تغییر
    // کرد تا در هر دو پنل و در همهٔ حالت‌های current/completed/upcoming یکسان باشد.
    title: { admin: 'پرداخت بیعانه', customer: 'پرداخت بیعانه' },
    description: {
      admin: 'منتظر اعلام واریز یا پرداخت آنلاین مشتری هستیم.',
      customer: 'برای آغاز کار، بیعانه را پرداخت یا اعلام واریز کنید.',
    },
    responsible: 'customer',
    target: { kind: 'anchor', id: 'prj-actions' },
  },
  {
    id: 'deposit_confirmation',
    path: 'cash',
    title: { admin: 'بررسی رسید بیعانه', customer: 'در انتظار تأیید بیعانه' },
    description: {
      admin: 'رسید اعلام‌شده را بررسی و تأیید کنید.',
      customer: 'رسید شما در انتظار تأیید مدیر است.',
    },
    responsible: 'admin',
    target: { kind: 'none' },
    // فاز ۱۲٫۴۶: کلیک نشانگر جاری مدیر همان پنجرهٔ «تأیید واریز بیعانه» را باز می‌کند.
    dialog: 'approve_payment',
  },
  {
    id: 'execution',
    path: 'both',
    title: { admin: 'اجرای سفارش', customer: 'در حال اجرا' },
    description: {
      admin: 'کار روی سفارش در حال انجام است.',
      customer: 'کار روی سند شما آغاز شده است.',
    },
    responsible: 'admin',
    target: { kind: 'anchor', id: 'final-files' },
  },
  {
    id: 'final_file',
    path: 'both',
    title: { admin: 'ثبت فایل نهایی', customer: 'آماده‌سازی فایل نهایی' },
    description: {
      admin: 'فایل نهایی را در بخش فایل‌ها ثبت کنید.',
      customer: 'مدیر فایل نهایی را آماده می‌کند.',
    },
    responsible: 'admin',
    target: { kind: 'anchor', id: 'final-files' },
  },
  {
    id: 'final_quote',
    path: 'both',
    title: { admin: 'تعیین نرخ تسویه', customer: 'تعیین مبلغ نهایی' },
    description: {
      admin: 'مبلغ نهایی را بر اساس فایل ثبت‌شده تعیین کنید.',
      customer: 'مدیر مبلغ نهایی را تعیین می‌کند.',
    },
    responsible: 'admin',
    target: { kind: 'anchor', id: 'prj-actions' },
  },
  {
    id: 'final_payment',
    path: 'both',
    title: { admin: 'انتظار تسویه', customer: 'پرداخت نهایی' },
    description: {
      admin: 'منتظر اعلام پرداخت نهایی توسط مشتری هستیم.',
      customer: 'مبلغ نهایی را پرداخت یا اعلام واریز کنید.',
    },
    responsible: 'customer',
    target: { kind: 'anchor', id: 'prj-actions' },
  },
  {
    id: 'settlement_confirmation',
    path: 'both',
    // فاز ۱۲٫۴۶: عنوان از «بررسی و تأیید تسویه» به «تأیید تسویه» ساده شد.
    title: { admin: 'تأیید تسویه', customer: 'تأیید تسویه' },
    description: {
      admin: 'رسید تسویه را بررسی و تأیید کنید.',
      customer: 'تسویه اعلام‌شده در انتظار تأیید مدیر است.',
    },
    responsible: 'admin',
    target: { kind: 'none' },
    dialog: 'approve_payment',
  },
  // فاز ۱۲٫۴۶: مرحلهٔ میانی «ارسال فایل / آماده دریافت فایل» از تایم‌لاین حذف شد.
  // پس از تأیید تسویه، فایل همان لحظه باز می‌شود و مرحلهٔ پایانی مستقیماً
  // نمایش داده می‌شود. وضعیت‌های داخلی `ready_for_delivery`/`delivered` و
  // منطق تحویل و دسترسی بدون تغییر مانده است؛ فقط نگاشت نمایشی عوض شده.
  {
    id: 'completed',
    path: 'both',
    title: { admin: 'تکمیل سفارش', customer: 'دریافت فایل نهایی' },
    description: {
      admin: 'سفارش به پایان رسیده است.',
      customer: 'سفارش تکمیل شد و فایل در اختیار شماست.',
    },
    responsible: 'system',
    target: { kind: 'anchor', id: 'final-files' },
  },
];

const CANCELLATION_STAGE: StageDef = {
  id: 'cancellation',
  path: 'both',
  title: { admin: 'تصمیم دربارهٔ لغو', customer: 'درخواست لغو' },
  description: {
    admin: 'درخواست لغو و تعیین تکلیف وجه را بررسی کنید.',
    customer: 'درخواست لغو شما در انتظار بررسی توسط مدیر است.',
  },
  responsible: 'admin',
  target: { kind: 'anchor', id: 'prj-cancel-decision' },
};

const STATUS_TO_STAGE: Record<ProjectStatus, string> = {
  draft: 'created',
  pending_review: 'quote',
  awaiting_deposit: 'deposit',
  in_progress: 'execution',
  awaiting_final_quote: 'final_quote',
  awaiting_final_payment: 'final_payment',
  awaiting_settlement: 'final_payment',
  awaiting_settlement_confirmation: 'settlement_confirmation',
  ready_for_delivery: 'completed',
  delivered: 'completed',
  revision_requested: 'final_file',
  completed: 'completed',
  cancel_requested: 'cancellation',
  cancelled: 'cancellation',
};

export interface OrderWorkflowResult {
  path: WorkflowPath;
  steps: TimelineStep[];
  targets: Record<string, StepTarget>;
  currentStep: TimelineStep | null;
  summary: {
    title: string;
    description: string;
    responsible: 'admin' | 'customer' | 'system';
    action: string;
    lastChange: string | null;
    deadline: string | null;
    target: StepTarget;
  };
}

/** ورودی مینیمال؛ بدون وابستگی به شکل کامل پاسخ API. */
export interface OrderWorkflowInput {
  status: string;
  paymentMode?: 'cash' | 'credit' | null;
  updatedAt?: string | null;
  deadlineAt?: string | null;
  skippedStages?: string[] | null;
  rejectedPayment?: boolean;
  pendingPaymentStage?: string | null;
  pendingActivityId?: string | null;
  /** شناسهٔ واقعی کارت «سفارش ثبت شد» که بکن در لینک سرورمحور می‌فرستد. */
  initialActivityId?: string | null;
  /** فاز ۱۲٫۳۹: شناسهٔ واقعی کارت «نرخ و بیعانه تعیین شد» (رویداد `quote.set`). */
  quoteActivityId?: string | null;
  /** فاز ۱۲٫۴۱: شناسهٔ واقعی کارت «اعلام واریز بیعانه» همان سفارش. */
  depositDeclaredActivityId?: string | null;
  /** فاز ۱۲٫۴۲: شناسهٔ واقعی کارت «واریز بیعانه تأیید شد» (`payment.approved`). */
  depositApprovedActivityId?: string | null;
  /** فاز ۱۲٫۴۲: شناسهٔ واقعی کارت «سفارش در حال اجرا» (`project.in_progress`). */
  inProgressActivityId?: string | null;
  /** فاز ۱۲٫۴۴: شناسهٔ آخرین کارت واقعی «نسخه‌ی تازه‌ی تحویل» (`delivery.created`). */
  latestDeliveryActivityId?: string | null;
  /** فاز ۱۲٫۴۴: شناسهٔ کارت واقعی «در انتظار تسویه» (`settlement.awaiting`). */
  settlementAwaitingActivityId?: string | null;
  /** فاز ۱۲٫۴۵: آخرین کارت واقعی «اعلام واریز نهایی» (`final_payment.declared`). */
  finalPaymentDeclaredActivityId?: string | null;
  /** فاز ۱۲٫۴۵: شناسهٔ درخواست پرداخت در انتظار (برای پنجرهٔ تأیید تسویه). */
  pendingPaymentId?: string | null;
}

/** فقط شکلی که از `availableActions[]` بکن برای این کافی است. */
export interface WorkflowActionLike {
  id?: string;
  kind?: string;
  href?: string;
}

/** ساختار مینیمالی که از پاسخ API سفارش موردنیاز است. */
export interface ProjectLike extends OrderWorkflowInput {
  finance?: {
    pendingPayment?: {
      paymentRequestId?: string | null;
      stage?: string | null;
      activityId?: string | null;
    } | null;
    initialActivityId?: string | null;
    quoteActivityId?: string | null;
    depositDeclaredActivityId?: string | null;
    depositApprovedActivityId?: string | null;
    inProgressActivityId?: string | null;
    latestDeliveryActivityId?: string | null;
    settlementAwaitingActivityId?: string | null;
    finalPaymentDeclaredActivityId?: string | null;
  } | null;
  availableActions?: ReadonlyArray<WorkflowActionLike> | null;
}

/**
 * شناسهٔ کارت ثبت اولیه را از لینک سرورمحور «در انتظار بررسی» استخراج می‌کند.
 * بکن این لینک را با `activity=<real-id>` و نوع رویداد `project.created` می‌سازد؛
 * بنابراین هیچ شناسهای در فرانت‌اند ساخته یا فرض نمی‌شود.
 */
export function initialActivityIdFromActions(
  actions: ReadonlyArray<WorkflowActionLike> | null | undefined,
): string | null {
  const link = actions?.find(
    (action) =>
      action?.id === 'review_waiting_link' &&
      action.kind === 'link' &&
      typeof action.href === 'string',
  );
  if (!link?.href) return null;
  try {
    const value = new URL(link.href, 'https://arasanad.local').searchParams.get('activity');
    return value?.trim() ? value.trim() : null;
  } catch {
    return null;
  }
}

function isProjectStatus(value: string): value is ProjectStatus {
  return Object.prototype.hasOwnProperty.call(PROJECT_STATUS, value);
}

function stageIndex(stages: StageDef[], input: OrderWorkflowInput): number {
  const status = isProjectStatus(input.status) ? input.status : 'draft';
  let id = STATUS_TO_STAGE[status];

  // پرداخت اعلام‌شده ولی تأییدنشده: مرحلهٔ بعدی (تأیید) جاری است.
  if (status === 'awaiting_deposit' && input.pendingPaymentStage === 'deposit') {
    id = 'deposit_confirmation';
  }
  if (status === 'awaiting_settlement' && input.pendingPaymentStage === 'final') {
    id = 'settlement_confirmation';
  }
  const index = stages.findIndex((stage) => stage.id === id);
  return index < 0 ? 0 : index;
}

/**
 * فاز ۱۲٫۴۶: مسئول واقعی اقدام همان مرحلهٔ جاری است، نه فقط وضعیت سفارش.
 * `ready_for_delivery`/`delivered` در تایم‌لاین روی مرحلهٔ پایانی نگاشت
 * می‌شوند؛ تا وقتی مدیر سفارش را تکمیل نکرده، اقدام واقعی با اوست.
 */
function responsibleFor(
  stage: StageDef | undefined,
  status: string,
): 'admin' | 'customer' | 'system' {
  if (!stage) return 'system';
  if (stage.id === 'completed' && (status === 'ready_for_delivery' || status === 'delivered')) {
    return 'admin';
  }
  return stage.responsible;
}

/** توضیح مرحلهٔ پایانی بسته به اینکه سفارش تکمیل شده یا فقط آمادهٔ تحویل است. */
function descriptionFor(stage: StageDef, role: WorkflowRole, status: string): string {
  if (stage.id === 'completed' && (status === 'ready_for_delivery' || status === 'delivered')) {
    return role === 'admin'
      ? 'تسویه انجام شد و فایل برای سفارش‌دهنده باز است؛ پس از بررسی، سفارش را تکمیل کنید.'
      : 'تسویه انجام شد و فایل نهایی برای دریافت شما باز است.';
  }
  return stage.description[role];
}

function titleFor(stage: StageDef, role: WorkflowRole, status: string): string {
  if (status === 'revision_requested' && stage.id === 'final_file') {
    return role === 'admin' ? 'بازبینی درخواست اصلاح' : 'درخواست اصلاح ثبت شد';
  }
  if (status === 'cancelled') {
    return role === 'admin' ? 'سفارش لغوشده' : 'سفارش لغو شد';
  }
  if (status === 'cancel_requested' && stage.id === 'cancellation') {
    return role === 'admin' ? 'درخواست لغو — نیاز به تصمیم' : 'درخواست لغو ارسال شد';
  }
  return stage.title[role];
}

/** مقصد Marker تکمیل\u200cشده — مستقل از مرحلهٔ جاری سفارش. */
function completedMarkerTarget(
  stageId: string,
  input: OrderWorkflowInput,
  stepStatus: TimelineStepStatus,
): StepTarget | null {
  if (stepStatus !== 'completed') return null;
  if (stageId === 'created' && input.initialActivityId) {
    return { kind: 'operations', activityId: input.initialActivityId };
  }
  if (stageId === 'quote' && input.quoteActivityId) {
    return { kind: 'operations', activityId: input.quoteActivityId };
  }
  if (stageId === 'deposit' && input.depositDeclaredActivityId) {
    return { kind: 'operations', activityId: input.depositDeclaredActivityId };
  }
  // فاز ۱۲٫۴۲: تأیید واریز بیعانه → کارت «واریز بیعانه تأیید شد».
  if (stageId === 'deposit_confirmation' && input.depositApprovedActivityId) {
    return { kind: 'operations', activityId: input.depositApprovedActivityId };
  }
  // فاز ۱۲٫۴۴: تکمیل «تعیین نرخ تسویه» (مدیر) / «تعیین مبلغ نهایی» (مشتری)
  // → آخرین کارت واقعی «نسخه‌ی تازه‌ی تحویل» همان سفارش.
  if (stageId === 'final_quote' && input.latestDeliveryActivityId) {
    return { kind: 'operations', activityId: input.latestDeliveryActivityId };
  }
  // فاز ۱۲٫۴۵: تکمیل «پرداخت نهایی» (مشتری) و «انتظار تسویه» (مدیر) → آخرین
  // کارت واقعی «اعلام واریز نهایی» همان سفارش. اگر کارت واقعی وجود نداشته
  // باشد (مثلاً تسویهٔ خودکار از بیعانه) هیچ مقصدی ساخته نمی‌شود و نشانگر
  // غیرفعال می‌ماند؛ هیچ شناسه‌ی ساختگی ساخته نمی‌شود.
  if (stageId === 'final_payment' && input.finalPaymentDeclaredActivityId) {
    return { kind: 'operations', activityId: input.finalPaymentDeclaredActivityId };
  }
  return null;
}

function targetFor(
  stage: StageDef,
  input: OrderWorkflowInput,
  role: WorkflowRole,
  stepStatus: TimelineStepStatus,
  path: WorkflowPath,
): StepTarget {
  if (stage.target.kind === 'operations') return stage.target;
  const completedTarget = completedMarkerTarget(stage.id, input, stepStatus);
  if (completedTarget) return completedTarget;
  // سفارش\u200cدهندهٔ سفارش نقدی تازه: نشانگر به همان کارت ثبت اولیه می\u200cرود.
  if (
    stage.id === 'quote' &&
    role === 'customer' &&
    input.status === 'pending_review' &&
    input.initialActivityId
  ) {
    return { kind: 'operations', activityId: input.initialActivityId };
  }
  // مرحلهٔ جاری بیعانه: مدیر به کارت تعیین نرخ، مشتری به مسیر پرداخت موجود.
  if (
    stage.id === 'deposit' &&
    stepStatus === 'current' &&
    input.status === 'awaiting_deposit' &&
    path === 'cash'
  ) {
    if (role === 'admin' && input.quoteActivityId) {
      return { kind: 'operations', activityId: input.quoteActivityId };
    }
    if (role === 'customer') return { kind: 'payment', stage: 'deposit' };
  }
  // فاز ۱۲٫۴۲: مرحلهٔ جاری «در حال اجرا» — سفارش‌دهنده به کارت واقعی اجرا؛
  // مدیر همان مقصد قبلی (`final-files`) را حفظ می‌کند.
  if (
    stage.id === 'execution' &&
    stepStatus === 'current' &&
    role === 'customer' &&
    input.inProgressActivityId
  ) {
    return { kind: 'operations', activityId: input.inProgressActivityId };
  }
  // فاز ۱۲٫۴۴: مرحلهٔ جاری «انتظار تسویه» برای مدیر → کارت واقعی «در انتظار تسویه».
  // بدون کارت واقعی، مقصد ساخته نمی‌شود (بدون Anchor حدسی).
  if (stage.id === 'final_payment' && stepStatus === 'current' && role === 'admin') {
    return input.settlementAwaitingActivityId
      ? { kind: 'operations', activityId: input.settlementAwaitingActivityId }
      : { kind: 'none' };
  }
  // فاز ۱۲٫۴۴: مرحلهٔ جاری «پرداخت نهایی» برای سفارش‌دهنده → همان مقصد دقیق
  // دکمهٔ «پرداخت / شارژ» موجود (`/panel/pay/?purpose=order&projectId=…&stage=final`).
  if (stage.id === 'final_payment' && stepStatus === 'current' && role === 'customer') {
    return { kind: 'payment', stage: 'final' };
  }
  // فاز ۱۲٫۴۶: هر مرحله که پنجرهٔ سرورمحور `approve_payment` را اعلام کرده
  // باشد (تأیید بیعانه و تأیید تسویه)، در حالت جاریِ مدیر همان پنجرهٔ موجود را
  // باز می‌کند. بدون درخواست در انتظار هیچ مقصدی ساخته نمی‌شود تا پنجرهٔ خالی
  // باز نشود. این قاعده عمومی است، نه یک شرط مخصوص یک مرحله.
  if (stage.dialog === 'approve_payment' && stepStatus === 'current' && role === 'admin') {
    return input.pendingPaymentId
      ? { kind: 'approve', paymentRequestId: input.pendingPaymentId }
      : { kind: 'none' };
  }
  // فاز ۱۲٫۴۵: مرحلهٔ جاری «تأیید تسویه» برای سفارش‌دهنده → همان آخرین کارت
  // واقعی «اعلام واریز نهایی»؛ بدون کارت واقعی، غیرفعال/بدون اتصال.
  if (
    stage.id === 'settlement_confirmation' &&
    stepStatus === 'current' &&
    role === 'customer'
  ) {
    const declared = input.finalPaymentDeclaredActivityId ?? input.pendingActivityId;
    return declared ? { kind: 'operations', activityId: declared } : { kind: 'none' };
  }
  if (
    (stage.id === 'deposit_confirmation' || stage.id === 'settlement_confirmation') &&
    input.pendingActivityId
  ) {
    return { kind: 'operations', activityId: input.pendingActivityId };
  }
  if (stage.id === 'cancellation' && role !== 'admin') {
    return { kind: 'anchor', id: 'prj-workflow' };
  }
  return stage.target;
}

/** تبدیل وضعیت واقعی سفارش به مراحل قابل نمایش توسط کامپوننت پایه. */
export function buildOrderWorkflow(
  project: OrderWorkflowInput | ProjectLike,
  role: WorkflowRole,
): OrderWorkflowResult {
  const financePending = (project as ProjectLike).finance?.pendingPayment;
  const input: OrderWorkflowInput = {
    status: project.status,
    paymentMode: project.paymentMode,
    updatedAt: project.updatedAt,
    deadlineAt: project.deadlineAt,
    skippedStages: project.skippedStages ?? [],
    rejectedPayment: project.rejectedPayment ?? false,
    pendingPaymentStage: project.pendingPaymentStage ?? financePending?.stage ?? null,
    pendingActivityId: project.pendingActivityId ?? financePending?.activityId ?? null,
    initialActivityId:
      project.initialActivityId ??
      (project as ProjectLike).finance?.initialActivityId ??
      initialActivityIdFromActions((project as ProjectLike).availableActions),
    quoteActivityId:
      project.quoteActivityId ?? (project as ProjectLike).finance?.quoteActivityId ?? null,
    depositDeclaredActivityId:
      project.depositDeclaredActivityId
      ?? (project as ProjectLike).finance?.depositDeclaredActivityId
      ?? null,
    depositApprovedActivityId:
      project.depositApprovedActivityId
      ?? (project as ProjectLike).finance?.depositApprovedActivityId
      ?? null,
    inProgressActivityId:
      project.inProgressActivityId
      ?? (project as ProjectLike).finance?.inProgressActivityId
      ?? null,
    latestDeliveryActivityId:
      project.latestDeliveryActivityId
      ?? (project as ProjectLike).finance?.latestDeliveryActivityId
      ?? null,
    settlementAwaitingActivityId:
      project.settlementAwaitingActivityId
      ?? (project as ProjectLike).finance?.settlementAwaitingActivityId
      ?? null,
    finalPaymentDeclaredActivityId:
      project.finalPaymentDeclaredActivityId
      ?? (project as ProjectLike).finance?.finalPaymentDeclaredActivityId
      ?? null,
    pendingPaymentId:
      project.pendingPaymentId
      ?? financePending?.paymentRequestId
      ?? null,
  };

  const path: WorkflowPath = input.paymentMode === 'credit' ? 'credit' : 'cash';
  const base = STAGES.filter((stage) => stage.path === 'both' || stage.path === path);
  const cancelled = input.status === 'cancelled';
  const cancelRequested = input.status === 'cancel_requested';
  const stages = cancelRequested || cancelled ? [...base, CANCELLATION_STAGE] : base;
  const index = stageIndex(stages, input);
  const skipped = new Set((input.skippedStages ?? []).filter((id) => typeof id === 'string'));
  const targets: Record<string, StepTarget> = {};
  const steps: TimelineStep[] = [];

  stages.forEach((stage, i) => {
    const isCancellation = stage.id === 'cancellation';
    let status: TimelineStepStatus;
    if (isCancellation) {
      status = cancelled ? 'cancelled' : 'current';
    } else if (i < index) {
      status = 'completed';
    } else if (i === index) {
      status = cancelled ? 'completed' : 'current';
    } else {
      status = cancelled ? 'disabled' : 'upcoming';
    }
    if (skipped.has(stage.id)) status = 'skipped';
    if (
      input.rejectedPayment &&
      i === index &&
      (stage.id === 'deposit' || stage.id === 'final_payment')
    ) {
      status = 'error';
    }
    const target = targetFor(stage, input, role, status, path);
    targets[stage.id] = target;
    steps.push({
      id: stage.id,
      title: titleFor(stage, role, input.status),
      description: descriptionFor(stage, role, input.status),
      status,
      disabled: status === 'upcoming' || status === 'disabled' || target.kind === 'none',
    });
  });

  const currentStep = steps.find((step) => step.status === 'current') ?? null;
  const currentStage = stages.find((stage) => stage.id === currentStep?.id) ?? stages[index] ?? stages[0];
  const meta = isProjectStatus(input.status) ? PROJECT_STATUS[input.status] : undefined;
  const responsible = responsibleFor(currentStage, input.status);

  return {
    path,
    steps,
    targets,
    currentStep,
    summary: {
      title: currentStep?.title ?? (cancelled ? 'سفارش لغوشده' : 'وضعیت نامشخص'),
      description:
        currentStep?.description ??
        meta?.description ??
        'برای نمایش جزئیات وضعیت، سفارش را بارگذاری مجدد کنید.',
      responsible,
      // فاز ۱۲٫۴۶: مسئولیت مرحلهٔ واقعی بر وضعیت کلی اولویت دارد. در نسخهٔ قبل
      // `needsCustomerAction` وضعیت `awaiting_deposit` باعث می‌شد مرحلهٔ
      // «بررسی رسید بیعانه» (که کار مدیر است) «اقدام سفارش‌دهنده» نشان دهد.
      action:
        responsible === 'admin'
          ? 'اقدام مدیر لازم است'
          : meta?.needsCustomerAction
            ? 'اقدام سفارش‌دهنده لازم است'
            : 'نیاز به اقدام فوری نیست',
      lastChange: input.updatedAt ?? null,
      deadline: input.deadlineAt ?? null,
      target: currentStep ? targets[currentStep.id] ?? { kind: 'none' } : { kind: 'none' },
    },
  };
}

/** آیا مرحلهای قابل کلیک است؟ مراحل جاری/تکمیل‌شده/ردشده جزئیات می‌دهد. */
export function isStageInteractive(step: TimelineStep): boolean {
  return (
    !step.disabled &&
    (step.status === 'current' ||
      step.status === 'completed' ||
      step.status === 'skipped' ||
      step.status === 'cancelled' ||
      step.status === 'error')
  );
}
