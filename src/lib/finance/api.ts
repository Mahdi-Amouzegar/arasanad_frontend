/**
 * فاز ۱۰ — کلاینت تایپشده پنلهای مالی. تمام پاسخ‌ها بیتوجه به شکل
 * سرور پاک‌سازی می‌شوند و شناسه‌ها پیش از ارسال URL-encode می‌گردند.
 */

export interface WalletSummary {
  available: number;
  reserved: number;
}

export interface WalletTransaction {
  id: string;
  userId?: string;
  kind: string;
  amount: number;
  projectId?: string | null;
  paymentRequestId?: string | null;
  createdAt?: string;
}

export type PaymentPurpose = 'wallet_topup' | 'order_deposit' | 'order_final';
/** مقصدهای اضافه که فقط در فهرست مدیر دیده می‌شوند (تسویهٔ بدهی اعتباری/سفارش). */
export type AdminPaymentPurpose = PaymentPurpose | 'credit_settlement';
export type PaymentRail = 'manual' | 'online';

export interface PendingPayment {
  id: string;
  purpose: AdminPaymentPurpose;
  projectId: string | null;
  stage: string | null;
  rail: PaymentRail;
  status: string;
  declaredAmount?: number;
  paymentReference?: string | null;
  createdAt?: string;
  agingDays?: number;
  [key: string]: unknown;
}

export interface PaymentIntent {
  intentId: string;
  purpose: PaymentPurpose;
  projectId: string | null;
  stage: string | null;
  rail: PaymentRail;
  amount: number;
  paymentReference: string;
  bankName: string;
  dedupeKey: string;
  authority: string | null;
  redirectUrl: string | null;
  onlineEnabled: boolean;
  expiresAt: string;
  serverTime: string;
}

export interface PaymentConfig {
  onlineEnabled: boolean;
  bankName: string;
  purposes: PaymentPurpose[];
  rails: PaymentRail[];
}

export interface SavedPaymentReference {
  id: string;
  label: string;
  referenceMask: string;
  bankName: string | null;
  kind: 'deposit_reference' | 'refund_account';
  createdAt: string;
}

export interface WalletRow {
  user_id: string;
  available: number;
  reserved: number;
  updated_at?: string;
  username?: string | null;
  display_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  [key: string]: unknown;
}

export interface ReconciliationProject {
  projectId: string;
  code: string;
  escrowBalance: number;
  settledAmount: number;
  /** فاز ۱۲٫۳۲-C: نوع سند ردیف (در حال حاضر `escrow_account`). */
  documentType?: string;
  status: string;
}

/** فاز ۱۲٫۳۲-C: شاخص‌های جداگانه پنل مالی مدیر. */
export interface FinanceOverview {
  adminWallet: { available: number; reserved: number };
  businessRevenue: number;
  cashRevenue?: number;
  creditRevenue?: number;
  escrowHeld: number;
  accountsReceivable: number;
  customerCredit: number;
  netReceivable: number;
  openInvoiceCount: number;
  creditCustomers: number;
  /** فاز ۱۲٫۳۳: مانده افتتاحیه جدا از گردش جاری. */
  openingReceivables?: number;
  openingPayables?: number;
  serverTime: string;
}

export interface RefundRequestView {
  id: string;
  projectId: string;
  amount: number;
  kind: string;
  status: string;
  trackingNo: string | null;
  createdAt: string;
  decidedAt: string | null;
}

/** فاز ۱۲٫۵۱: خلاصهٔ ممیزی دفتر تخصیص که همراه تطبیق برمی‌گردد. */
export interface ReconciliationAuditSummary {
  projects: number;
  balancedProjects: number;
  legacyProjects: number;
  imbalancedProjects: number;
  unverifiedProjects: number;
  findings: number;
  bySeverity: Record<string, number>;
}

/* فاز ۱۲٫۵۳ — انواع گزارش‌های مالی سرور (منبع حقیقت: /admin/reports/*) */
export interface ReportOrderSummary {
  projectId: string;
  code: string;
  name: string;
  status: string;
  customerId: string;
  createdAt: string;
  orderValue: number | null;
  escrowIn: number;
  walletReturned: number;
  revenueSettled: number;
  effectivePaid: number;
  openBalance: number | null;
  pendingDeclared: number;
  pendingWallet: number;
  pendingTotal: number;
  rejectedDeclared: number;
  deliveryCount: number;
  dataQuality: 'verified' | 'legacy' | 'inconsistent';
}

export interface ReportCustomerSummary {
  customerId: string;
  displayName: string;
  orders: number;
  activeOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  orderValue: number;
  ordersWithoutOrderValue?: number;
  effectivePaid: number;
  openBalance: number;
  pendingDeclared: number;
  walletAvailable: number;
  walletReserved: number;
  lastActivityAt: string | null;
}

export interface ReportLedgerRow {
  at: string;
  kind: string;
  stage: string | null;
  declared: number;
  approved: number;
  escrowAllocated: number;
  walletReturned: number;
  status: string;
  referenceId: string | null;
  remainingAfter: number | null;
}

export interface ReportLedger {
  summary: ReportOrderSummary;
  rows: ReportLedgerRow[];
}

/**
 * شاخص‌های داشبورد مالی مدیر (فاز ۱۲٫۵۳ زیرفاز ۶).
 * همهٔ اعداد از `/admin/reports/overview` می‌آیند و از سطح سفارش تجمیع شده‌اند.
 */
export interface ReportOverview {
  range: { from: string | null; to: string | null };
  orders: { total: number; active: number; completed: number; cancelled: number };
  money: {
    orderValue: number;
    ordersWithoutOrderValue?: number;
    effectivePaid: number;
    openBalance: number;
    revenueSettled: number;
    escrowHeld: number;
    pendingDeclared: number;
    walletAvailable: number;
    walletReserved: number;
  };
  dataQuality: { verified: number; legacy: number; inconsistent: number };
  serverTime: string;
}

/* فاز ۱۲٫۵۴ — تحلیل ماهانهٔ شمسی */

export type AnalyticsMetric = 'payments' | 'orders' | 'cancelled';

export interface AnalyticsMonth {
  month: number;
  label: string;
  value: number;
  byYear: Array<{ year: number; value: number }>;
}

export interface AnalyticsResult {
  metric: AnalyticsMetric;
  months: AnalyticsMonth[];
  years: number[];
  availableYears: number[];
  total: number;
  orderCount: number;
  comparison: {
    current: number;
    previous: number;
    delta: number;
    percent: number | null;
    previousLabel: string;
  };
  serverTime?: string;
}

export interface AnalyticsQuery {
  metric: AnalyticsMetric;
  from?: string;
  to?: string;
  customerIds?: string[];
}

/** پارامترهای فهرست سفارش‌ها؛ فیلتر و مرتب‌سازی در سرور اعمال می‌شود. */
export interface ReportOrdersQuery {
  from?: string;
  to?: string;
  customerId?: string;
  status?: string;
  quality?: string;
  search?: string;
  sort?: 'createdAt' | 'orderValue' | 'effectivePaid' | 'openBalance' | 'pendingTotal';
  dir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

/** ردیف فهرست سفارش‌ها: خلاصهٔ سفارش + نام نمایشی سفارش‌دهنده. */
export interface ReportOrderRow extends ReportOrderSummary {
  customerName?: string;
}

export interface ReportOrdersPage {
  rows: ReportOrderRow[];
  page: number;
  pageSize: number;
  total: number;
  pageCount: number;
  totals: {
    orderValue: number;
    ordersWithoutOrderValue?: number;
    effectivePaid: number;
    openBalance: number;
    pendingTotal: number;
  };
  serverTime: string;
}

export interface ReconciliationView {
  totals: Record<string, number>;
  equation: Record<string, unknown>;
  /** فاز ۱۲٫۵۱: «balanced» فقط وقتی صادر می‌شود که دفتر تخصیص هم اثبات‌پذیر باشد. */
  verdict?: 'balanced' | 'imbalanced' | 'unverified';
  audit?: ReconciliationAuditSummary;
  projects: ReconciliationProject[];
  serverTime: string;
}

export type AuthedRequest = <T>(
  path: string,
  options?: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown },
) => Promise<T>;

/* ─────────── فاز ۱۲٫۶۶-۱۴ — شناسه پرداخت آراسند: وضعیت، فهرست و جزئیات ─────────── */

/**
 * وضعیت مرجع از سرور می‌آید؛ فرانت هیچ‌وقت آن را از مبلغ یا تاریخ محاسبه
 * نمی‌کند تا منطق مالی/زمانی موازی ساخته نشود.
 */
export type PaymentReferenceState = 'open' | 'expired' | 'approved' | 'rejected' | 'failed';

export interface PaymentReferenceRow {
  id: string;
  purpose: PaymentPurpose;
  projectId: string | null;
  stage: string | null;
  rail: PaymentRail;
  status: string;
  declaredAmount?: number;
  approvedAmount?: number | null;
  paymentReference: string;
  provider?: string;
  createdAt?: string;
  decidedAt?: string | null;
  referenceExpiresAt?: string | null;
  referenceState: PaymentReferenceState;
  code?: string | null;
  projectName?: string | null;
  customer?: { id: string; username: string | null; displayName: string | null };
}

export interface PaymentReferenceSummary {
  total: number;
  open: number;
  expired: number;
  approved: number;
  rejected: number;
  failed: number;
  declaredTotal: number;
  approvedTotal: number;
}

export interface PaymentReferencePage {
  references: PaymentReferenceRow[];
  summary: PaymentReferenceSummary;
  page: { limit: number; offset: number; total: number; hasMore: boolean };
  serverTime: string;
}

export interface PaymentReferenceQuery {
  q?: string;
  state?: PaymentReferenceState | 'all';
  purpose?: PaymentPurpose | 'all';
  userId?: string;
  projectId?: string;
  from?: string;
  to?: string;
  minAmount?: string | number;
  maxAmount?: string | number;
  limit?: number;
  offset?: number;
}

export interface PaymentReferenceReceipt {
  fileId: string;
  originalName: string | null;
  mimeType: string | null;
  extension: string | null;
  sizeBytes: number | null;
  attachedAt: string;
}

export interface PaymentReferenceDetail {
  reference: PaymentReferenceRow;
  project: { id: string; code: string; name: string; status: string } | null;
  receipts: PaymentReferenceReceipt[];
  allocations: Array<{ id: string; amount: number; target: string; createdAt: string }>;
  ledger: Array<{
    id: string; account: string; direction: string; amount: number;
    description: string | null; createdAt: string;
  }>;
  activities: Array<{
    id: string; eventType: string; title: string; actorKind: string;
    amount: number | null; createdAt: string;
  }>;
  serverTime: string;
}

/* ───── فاز ۱۲٫۶۶ بستهٔ ۶ / زیرفاز ۱۵: اصلاح نرخ ───── */

export type RateCorrectionScope = 'deposit' | 'final' | 'both';

export interface RateCorrectionTargets {
  depositTarget: number | null;
  finalTarget: number | null;
  pages?: number | null;
  pricePerPage?: number | null;
}

export interface RateCorrectionEntry {
  id: string;
  projectId?: string;
  scope: RateCorrectionScope;
  sequence: number;
  before: RateCorrectionTargets;
  after: RateCorrectionTargets;
  /** فقط در نمای مدیر؛ در نمای مشتری وجود ندارد. */
  delta?: { depositTarget: number | null; finalTarget: number | null };
  /** فقط در نمای مدیر. */
  reason?: string;
  /** فقط در نمای مدیر. */
  actor?: { id: string; username: string | null; displayName: string | null };
  affectedPaymentRequestId?: string | null;
  parentCorrectionId?: string | null;
  createdAt: string;
}

export interface RateCorrectionInput {
  scope: RateCorrectionScope;
  depositAmount?: number;
  finalAmount?: number;
  pages?: number;
  pricePerPage?: number;
  reason: string;
  clientNonce?: string;
}

export interface RateCorrectionHistory {
  corrections: RateCorrectionEntry[];
  total: number;
  serverTime?: string;
}

/* ───── فاز ۱۲٫۶۶ بستهٔ ۶ / زیرفاز ۱۶: اصلاح حسابداری پس از تسویه ───── */

export type AccountingCorrectionDirection = 'increase' | 'decrease';

export interface AccountingCorrectionEntry {
  id: string;
  projectId?: string;
  customerId?: string;
  sourceCorrectionId?: string | null;
  direction: AccountingCorrectionDirection;
  amount: number;
  beforeTarget: number;
  afterTarget: number;
  currency?: string;
  sequence: number;
  parentCorrectionId?: string | null;
  /** فقط در نمای مدیر؛ در نمای مشتری وجود ندارد. */
  reason?: string;
  /** فقط در نمای مدیر. */
  actor?: { id: string; username: string | null; displayName: string | null };
  /** فقط در نمای مدیر. */
  arDelta?: number;
  walletDelta?: number;
  createdAt: string;
}

export interface AccountingCorrectionInput {
  /** مبلغ نهایی تازه (تومان)؛ جهت و مبلغ اختلاف را سرور تعیین می‌کند. */
  afterAmount: number;
  reason: string;
  clientNonce?: string;
}

export interface AccountingCorrectionHistory {
  corrections: AccountingCorrectionEntry[];
  total: number;
  serverTime?: string;
}

export interface FinanceApi {
  wallet(): Promise<{
    wallet: WalletSummary;
    transactions: WalletTransaction[];
    payments: PendingPayment[];
  }>;
  adminPayments(purpose?: AdminPaymentPurpose | 'all'): Promise<{ pending: PendingPayment[]; serverTime: string }>;
  adminWallets(): Promise<{ wallets: WalletRow[]; serverTime: string }>;
  adminRefunds(): Promise<{ refunds: RefundRequestView[]; serverTime: string }>;
  reconciliation(): Promise<ReconciliationView>;
  reportCustomers(): Promise<ReportCustomerSummary[]>;
  reportCustomer(id: string): Promise<{ summary: ReportCustomerSummary; orders: ReportOrderSummary[] }>;
  reportLedger(projectId: string): Promise<ReportLedger>;
  /** فاز ۱۲٫۵۳: داشبورد مالی مدیر. */
  reportOverview(): Promise<ReportOverview>;
  /** فاز ۱۲٫۵۳: فهرست سفارش‌ها با فیلتر/مرتب‌سازی/صفحه‌بندی سمت سرور. */
  reportOrders(query?: ReportOrdersQuery): Promise<ReportOrdersPage>;
  /** فاز ۱۲٫۵۳: گزارش مالی شخصی مشتری (فقط دادهٔ خودش). */
  reportMine(): Promise<{
    summary: ReportCustomerSummary | null;
    orders: ReportOrderSummary[];
    escrowHeld: number;
    analytics: AnalyticsResult | null;
  }>;
  /** فاز ۱۲٫۵۴: تحلیل ماهانهٔ شمسی برای داشبورد مدیر. */
  reportAnalytics(query: AnalyticsQuery): Promise<AnalyticsResult>;
  /** فاز ۱۲٫۵۳: گردش مالی سفارش برای صاحب همان سفارش (مسیر غیرمدیر). */
  reportMyLedger(projectId: string): Promise<ReportLedger>;
  adminFinanceOverview(): Promise<FinanceOverview>;
  /** فاز ۱۲٫۶۶ بستهٔ ۶: تاریخچهٔ اصلاح نرخ همان سفارش. */
  rateCorrections(projectId: string): Promise<RateCorrectionHistory>;
  /** فاز ۱۲٫۶۶ بستهٔ ۶: ثبت اصلاح نرخ (فقط مدیر؛ سرور تصمیم نهایی را می‌گیرد). */
  correctRate(projectId: string, input: RateCorrectionInput): Promise<Record<string, unknown>>;
  /** فاز ۱۲٫۶۶ زیرفاز ۱۶: تاریخچهٔ اصلاح‌های حسابداری پس از تسویه برای همان سفارش. */
  accountingCorrections(projectId: string): Promise<AccountingCorrectionHistory>;
  /** فاز ۱۲٫۶۶ زیرفاز ۱۶: ثبت اصلاح حسابداری پس از تسویه (فقط مدیر؛ سرور جهت/مبلغ/اثر را تعیین می‌کند). */
  correctAccounting(projectId: string, input: AccountingCorrectionInput): Promise<Record<string, unknown>>;
  paymentConfig(): Promise<PaymentConfig>;
  /** فاز ۱۲٫۵۶: مبلغ قابل پرداخت مرحلهٔ جاری، محاسبه‌شده در سرور. */
  getPayable(projectId: string): Promise<{
    projectId: string;
    status: string;
    stage: 'deposit' | 'final' | null;
    remaining: number;
    wallet: { available: number; reserved: number };
  }>;
  /** فاز ۱۲٫۵۶: اعلام پرداخت با همان قرارداد پنجره‌های صفحهٔ سفارش. */
  declarePayment(
    projectId: string,
    input: {
      amount: number;
      walletAmount?: number;
      note?: string;
      fileIds?: string[];
      clientNonce?: string;
    },
  ): Promise<{ paymentRequestId: string; paymentReference: string; walletSpend?: number }>;
  createPaymentIntent(input: {
    purpose: PaymentPurpose;
    rail: PaymentRail;
    amount?: number;
    projectId?: string | null;
    stage?: 'deposit' | 'final';
    clientNonce?: string;
  }): Promise<PaymentIntent>;
  attachPaymentReceipt(id: string, fileIds: string[], note?: string): Promise<unknown>;
  listPaymentReferences(): Promise<{ references: SavedPaymentReference[] }>;
  savePaymentReference(input: {
    label: string;
    reference: string;
    bankName?: string;
    kind?: 'deposit_reference' | 'refund_account';
  }): Promise<{ saved: boolean; referenceMask: string }>;
  updatePaymentReference(id: string, label: string, bankName?: string): Promise<unknown>;
  deletePaymentReference(id: string): Promise<unknown>;
  approvePayment(id: string, amount: number, fileIds?: string[]): Promise<unknown>;
  rejectPayment(
    id: string,
    input?: { receivedAmount?: number; note?: string },
  ): Promise<unknown>;
  /** فاز ۱۲٫۶۶-۱۴: مراجع پرداخت خودِ کاربر (فقط دادهٔ خودش، سمت سرور). */
  myPaymentReferences(query?: PaymentReferenceQuery): Promise<PaymentReferencePage>;
  /** فاز ۱۲٫۶۶-۱۴: پیگیری مراجع توسط مدیر با فیلترهای سمت سرور. */
  adminPaymentReferences(query?: PaymentReferenceQuery): Promise<PaymentReferencePage>;
  /** فاز ۱۲٫۶۶-۱۴: جزئیات یک مرجع شامل رسید، تخصیص، دفترکل و عملیات. */
  adminPaymentReference(id: string): Promise<PaymentReferenceDetail>;
  requestRefund(projectId: string, amount: number, kind: 'bank' | 'wallet'): Promise<unknown>;
  decideRefund(id: string, decision: 'paid' | 'cancelled', trackingNo?: string): Promise<unknown>;
}

/** ساخت Query String فیلترهای مرجع؛ مقدار خالی ارسال نمی‌شود. */
function referenceQuerySuffix(query?: PaymentReferenceQuery): string {
  if (!query) return '';
  const params = new URLSearchParams();
  const put = (key: string, value: unknown): void => {
    if (value === undefined || value === null) return;
    const text = String(value).trim();
    if (text === '' || text === 'all') return;
    params.set(key, text);
  };
  put('q', query.q);
  put('state', query.state);
  put('purpose', query.purpose);
  put('userId', query.userId);
  put('projectId', query.projectId);
  put('from', query.from);
  put('to', query.to);
  put('minAmount', query.minAmount);
  put('maxAmount', query.maxAmount);
  put('limit', query.limit);
  put('offset', query.offset);
  const suffix = params.toString();
  return suffix ? `?${suffix}` : '';
}

/** پاک‌سازی پاسخ سرور؛ هیچ عددی از سمت کلاینت ساخته نمی‌شود. */
function normalizeReferencePage(data: PaymentReferencePage): PaymentReferencePage {
  const summary = data?.summary ?? {
    total: 0, open: 0, expired: 0, approved: 0, rejected: 0, failed: 0,
    declaredTotal: 0, approvedTotal: 0,
  };
  return {
    references: Array.isArray(data?.references) ? data.references : [],
    summary: {
      total: Number(summary.total ?? 0) || 0,
      open: Number(summary.open ?? 0) || 0,
      expired: Number(summary.expired ?? 0) || 0,
      approved: Number(summary.approved ?? 0) || 0,
      rejected: Number(summary.rejected ?? 0) || 0,
      failed: Number(summary.failed ?? 0) || 0,
      declaredTotal: Number(summary.declaredTotal ?? 0) || 0,
      approvedTotal: Number(summary.approvedTotal ?? 0) || 0,
    },
    page: {
      limit: Number(data?.page?.limit ?? 20) || 20,
      offset: Number(data?.page?.offset ?? 0) || 0,
      total: Number(data?.page?.total ?? 0) || 0,
      hasMore: Boolean(data?.page?.hasMore),
    },
    serverTime: String(data?.serverTime ?? ''),
  };
}

export function createFinanceApi(request: AuthedRequest): FinanceApi {
  return {
    async wallet() {
      const data = await request<{
        wallet: WalletSummary;
        transactions: WalletTransaction[];
        payments?: PendingPayment[];
      }>('/wallet');
      return {
        wallet: {
          available: Number(data.wallet?.available ?? 0) || 0,
          reserved: Number(data.wallet?.reserved ?? 0) || 0,
        },
        transactions: Array.isArray(data.transactions) ? data.transactions : [],
        payments: Array.isArray(data.payments) ? data.payments : [],
      };
    },
    async adminPayments(purpose = 'all') {
      const suffix = purpose === 'all' ? '' : `?purpose=${encodeURIComponent(purpose)}`;
      const data = await request<{ pending: PendingPayment[]; serverTime: string }>(`/admin/payments${suffix}`);
      return {
        pending: Array.isArray(data.pending) ? data.pending : [],
        serverTime: data.serverTime,
      };
    },
    async paymentConfig() {
      const data = await request<PaymentConfig>('/payments/config');
      return {
        onlineEnabled: Boolean(data.onlineEnabled),
        bankName: String(data.bankName ?? ''),
        purposes: Array.isArray(data.purposes) ? data.purposes : [],
        rails: Array.isArray(data.rails) ? data.rails : [],
      };
    },
    getPayable(projectId) {
      return request(`/projects/${encodeURIComponent(projectId)}/payable`);
    },
    declarePayment(projectId, input) {
      return request(`/projects/${encodeURIComponent(projectId)}/payment-requests`, {
        method: 'POST',
        body: input,
      });
    },
    createPaymentIntent(input) {
      return request<PaymentIntent>('/payment-intents', {
        method: 'POST',
        body: input,
      });
    },
    attachPaymentReceipt(id, fileIds, note) {
      return request(`/payment-requests/${encodeURIComponent(id)}/receipts`, {
        method: 'POST',
        body: { fileIds, note },
      });
    },
    async listPaymentReferences() {
      const data = await request<{ references: SavedPaymentReference[] }>('/payment-references');
      return { references: Array.isArray(data.references) ? data.references : [] };
    },
    savePaymentReference(input) {
      return request<{ saved: boolean; referenceMask: string }>('/payment-references', {
        method: 'POST',
        body: input,
      });
    },
    updatePaymentReference(id, label, bankName) {
      return request(`/payment-references/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: { label, bankName },
      });
    },
    deletePaymentReference(id) {
      return request(`/payment-references/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        body: {},
      });
    },
    async adminWallets() {
      const data = await request<{ wallets: WalletRow[]; serverTime: string }>('/admin/wallets');
      return {
        wallets: Array.isArray(data.wallets) ? data.wallets : [],
        serverTime: data.serverTime,
      };
    },
    async adminRefunds() {
      const data = await request<{ refunds: RefundRequestView[]; serverTime: string }>('/admin/refunds');
      return {
        refunds: Array.isArray(data.refunds) ? data.refunds : [],
        serverTime: data.serverTime,
      };
    },
    async reportCustomers() {
      const data = await request<{ customers: ReportCustomerSummary[] }>('/admin/reports/customers');
      return Array.isArray(data.customers) ? data.customers : [];
    },
    async reportCustomer(id) {
      const data = await request<{ summary: ReportCustomerSummary; orders: ReportOrderSummary[] }>(
        `/admin/reports/customers/${encodeURIComponent(id)}`,
      );
      return { summary: data.summary, orders: Array.isArray(data.orders) ? data.orders : [] };
    },
    async reportLedger(projectId) {
      const data = await request<ReportLedger>(`/admin/reports/projects/${encodeURIComponent(projectId)}/ledger`);
      return { summary: data.summary, rows: Array.isArray(data.rows) ? data.rows : [] };
    },
    async reportOverview() {
      return request<ReportOverview>('/admin/reports/overview');
    },
    async reportOrders(query = {}) {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(query)) {
        if (value === undefined || value === null || value === '') continue;
        params.set(key, String(value));
      }
      const suffix = params.toString();
      const data = await request<ReportOrdersPage>(
        `/admin/reports/orders${suffix ? `?${suffix}` : ''}`,
      );
      return {
        rows: Array.isArray(data.rows) ? data.rows : [],
        page: Number(data.page ?? 1),
        pageSize: Number(data.pageSize ?? 25),
        total: Number(data.total ?? 0),
        pageCount: Number(data.pageCount ?? 1),
        totals: data.totals ?? { orderValue: 0, effectivePaid: 0, openBalance: 0, pendingTotal: 0 },
        serverTime: data.serverTime,
      };
    },
    async reportMine() {
      const data = await request<{
        summary: ReportCustomerSummary | null;
        orders: ReportOrderSummary[];
        escrowHeld?: number;
        analytics?: AnalyticsResult | null;
      }>('/reports/me');
      return {
        summary: data.summary ?? null,
        orders: Array.isArray(data.orders) ? data.orders : [],
        escrowHeld: Number(data.escrowHeld ?? 0),
        analytics: data.analytics ?? null,
      };
    },
    async reportAnalytics(query) {
      const params = new URLSearchParams();
      params.set('metric', query.metric);
      if (query.from) params.set('from', query.from);
      if (query.to) params.set('to', query.to);
      if (query.customerIds && query.customerIds.length > 0) {
        params.set('customerIds', query.customerIds.join(','));
      }
      return request<AnalyticsResult>(`/admin/reports/analytics?${params.toString()}`);
    },
    async reportMyLedger(projectId) {
      const data = await request<ReportLedger>(`/reports/projects/${encodeURIComponent(projectId)}/ledger`);
      return { summary: data.summary, rows: Array.isArray(data.rows) ? data.rows : [] };
    },
    async reconciliation() {
      const data = await request<ReconciliationView>('/admin/reconciliation');
      return {
        totals: data.totals ?? {},
        equation: data.equation ?? {},
        projects: Array.isArray(data.projects) ? data.projects : [],
        serverTime: data.serverTime,
      };
    },
    async rateCorrections(projectId) {
      const data = await request<{
        corrections?: RateCorrectionEntry[];
        total?: number;
        serverTime?: string;
      }>(`/projects/${encodeURIComponent(projectId)}/rate-corrections`);
      return {
        corrections: Array.isArray(data.corrections) ? data.corrections : [],
        total: Number(data.total ?? 0),
        serverTime: data.serverTime,
      };
    },
    correctRate(projectId, input) {
      return request(`/projects/${encodeURIComponent(projectId)}/rate-corrections`, {
        method: 'POST',
        body: input,
      });
    },
    async accountingCorrections(projectId) {
      const data = await request<{
        corrections?: AccountingCorrectionEntry[];
        total?: number;
        serverTime?: string;
      }>(`/projects/${encodeURIComponent(projectId)}/accounting-corrections`);
      return {
        corrections: Array.isArray(data.corrections) ? data.corrections : [],
        total: Number(data.total ?? 0),
        serverTime: data.serverTime,
      };
    },
    correctAccounting(projectId, input) {
      return request(`/projects/${encodeURIComponent(projectId)}/accounting-corrections`, {
        method: 'POST',
        body: input,
      });
    },
    async adminFinanceOverview() {
      return request<FinanceOverview>('/admin/finance/overview');
    },
    approvePayment(id, amount, fileIds = []) {
      return request(`/payment-requests/${encodeURIComponent(id)}/approve`, {
        method: 'POST',
        body: { amount, fileIds },
      });
    },
    rejectPayment(id, input) {
      // فاز ۱۲٫۶۶/۱۰۹: بدنهٔ صریح (حداقل receivedAmount=0) به‌جای `{}` تا
      // «عدم تأیید بدون دریافت» با «دریافت جزئی» در API قابل تفکیک باشد.
      const receivedAmount = Math.max(0, Math.floor(Number(input?.receivedAmount ?? 0) || 0));
      const note = input?.note?.trim();
      return request(`/payment-requests/${encodeURIComponent(id)}/reject`, {
        method: 'POST',
        body: {
          receivedAmount,
          ...(note ? { note } : {}),
        },
      });
    },
    async myPaymentReferences(query) {
      return normalizeReferencePage(
        await request<PaymentReferencePage>(`/payments/me${referenceQuerySuffix(query)}`),
      );
    },
    async adminPaymentReferences(query) {
      return normalizeReferencePage(
        await request<PaymentReferencePage>(`/admin/payment-references${referenceQuerySuffix(query)}`),
      );
    },
    adminPaymentReference(id) {
      return request<PaymentReferenceDetail>(
        `/admin/payment-references/${encodeURIComponent(id)}`,
      );
    },
    requestRefund(projectId, amount, kind) {
      return request(`/projects/${encodeURIComponent(projectId)}/refunds`, {
        method: 'POST',
        body: { amount, kind },
      });
    },
    decideRefund(id, decision, trackingNo) {
      return request(`/refunds/${encodeURIComponent(id)}/decision`, {
        method: 'POST',
        body: trackingNo ? { decision, trackingNo } : { decision },
      });
    },
  };
}
