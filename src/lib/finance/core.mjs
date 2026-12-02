/**
 * Phase 10 pure finance core — no React, no DOM, no fetch.
 *
 * English comments are intentional: the Persian typography validator scans
 * every source file, and the existing pure cores use English comments.
 * All user-visible strings below are Persian and use real ZWNJ (U+200C).
 *
 * Rule: one function per financial law. The server owns every amount and
 * every timestamp; this module only mirrors display arithmetic for the UI.
 */

export const PAYMENT_STAGES = ['deposit', 'final'];
export const MAX_PAYMENT_AMOUNT = 1_000_000_000;

export function stageForStatus(status) {
  if (status === 'awaiting_deposit') return 'deposit';
  if (
    status === 'awaiting_final_payment'
    || status === 'awaiting_settlement'
    || status === 'awaiting_settlement_confirmation'
  ) return 'final';
  return null;
}

export function targetForStage(stage, targets) {
  const value = stage === 'deposit' ? targets?.depositTarget : targets?.finalTarget;
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/** Remaining amount of a stage = target − sum of admin-approved amounts. */
export function remainingFor(target, approvedTotal) {
  const safeTarget = Number.isFinite(target) ? Math.max(0, Math.floor(target)) : 0;
  const safeApproved = Number.isFinite(approvedTotal) ? Math.max(0, Math.floor(approvedTotal)) : 0;
  return Math.max(0, safeTarget - safeApproved);
}

export function surplusFor(approvedTotal, finalTarget) {
  const approved = Number.isFinite(approvedTotal) ? Math.max(0, Math.floor(approvedTotal)) : 0;
  const target = Number.isFinite(finalTarget) ? Math.max(0, Math.floor(finalTarget)) : 0;
  return Math.max(0, approved - target);
}

export function maxWalletSpend(available, remaining) {
  const cash = Number.isFinite(available) ? Math.max(0, Math.floor(available)) : 0;
  const need = Number.isFinite(remaining) ? Math.max(0, Math.floor(remaining)) : 0;
  return Math.max(0, Math.min(cash, need));
}

/**
 * Phase 12.45 — split the settlement remainder into an explicit wallet share
 * and the cash part.
 *
 * `remaining = max(0, finalTarget − approvedTotal)`; the customer picks the
 * wallet share explicitly (default 0) and `cash = remaining − wallet`. A
 * sufficient wallet balance is never treated as permission to withdraw: the
 * server re-runs the same law and rejects anything out of range.
 */
export function settlementFunding({ remaining = 0, walletAvailable = 0, requestedWallet = 0 } = {}) {
  const need = Number.isFinite(remaining) ? Math.max(0, Math.floor(remaining)) : 0;
  if (need <= 0) {
    return {
      ok: false,
      walletSpend: 0,
      cashAmount: 0,
      reason: 'مانده‌ی قابل تسویه صفر است؛ نیازی به اعلام پرداخت نیست',
    };
  }
  const requested = Number(requestedWallet);
  if (!Number.isFinite(requested) || !Number.isInteger(requested) || requested < 0) {
    return {
      ok: false,
      walletSpend: 0,
      cashAmount: 0,
      reason: 'مبلغ انتخاب‌شده از کیف پول باید عددی صحیح و غیرمنفی باشد',
    };
  }
  const cap = maxWalletSpend(walletAvailable, need);
  if (requested > cap) {
    return {
      ok: false,
      walletSpend: 0,
      cashAmount: 0,
      reason: 'مبلغ انتخاب‌شده از کیف پول بیش از موجودی آزاد یا مانده‌ی سفارش است',
    };
  }
  return { ok: true, walletSpend: requested, cashAmount: need - requested, reason: null };
}

/**
 * Phase 12.46 — settlement declaration with an independent cash amount.
 *
 * `declaredCash == null` keeps the previous behaviour (remaining minus the
 * wallet share). A declared cash amount is used exactly as entered: less than
 * the remaining balance (shortfall stays in the settlement cycle) or more
 * (the surplus is returned to the wallet by the server's settlement split).
 * Zero cash is only valid when the wallet covers the whole remaining balance.
 */
export function settlementDeclaration({
  remaining = 0,
  walletAvailable = 0,
  requestedWallet = 0,
  declaredCash = null,
} = {}) {
  const need = Number.isFinite(remaining) ? Math.max(0, Math.floor(remaining)) : 0;
  const funding = settlementFunding({ remaining: need, walletAvailable, requestedWallet });
  if (!funding.ok) {
    return {
      ok: false,
      walletSpend: 0,
      cashAmount: 0,
      remaining: need,
      total: 0,
      surplus: 0,
      shortfall: 0,
      reason: funding.reason,
    };
  }
  let cash = funding.cashAmount;
  if (declaredCash !== null && declaredCash !== undefined) {
    const value = Number(declaredCash);
    if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0) {
      return {
        ok: false,
        walletSpend: 0,
        cashAmount: 0,
        remaining: need,
        total: 0,
        surplus: 0,
        shortfall: 0,
        reason: 'مبلغ پرداخت نقدی باید عددی صحیح و غیرمنفی باشد',
      };
    }
    if (value > MAX_PAYMENT_AMOUNT) {
      return {
        ok: false,
        walletSpend: 0,
        cashAmount: 0,
        remaining: need,
        total: 0,
        surplus: 0,
        shortfall: 0,
        reason: 'مبلغ پرداخت نقدی بیش از سقف مجاز است',
      };
    }
    cash = value;
  }
  if (cash === 0 && funding.walletSpend < need) {
    return {
      ok: false,
      walletSpend: 0,
      cashAmount: 0,
      remaining: need,
      total: 0,
      surplus: 0,
      shortfall: 0,
      reason: 'مبلغ پرداخت نقدی صفر تنها وقتی مجاز است که کیف پول تمام مانده را بپوشاند',
    };
  }
  const total = cash + funding.walletSpend;
  return {
    ok: true,
    walletSpend: funding.walletSpend,
    cashAmount: cash,
    remaining: need,
    total,
    surplus: Math.max(0, total - need),
    shortfall: Math.max(0, need - total),
    reason: null,
  };
}

/**
 * Phase 12.49 — the same law for both payment stages.
 *
 * `settlementDeclaration` is stage-agnostic: it only needs the remaining
 * balance. The deposit stage uses this alias so there is exactly one financial
 * calculation for deposit and settlement in the frontend too.
 */
export const paymentDeclaration = settlementDeclaration;

export function settlementSplit({ escrowBalance = 0, finalTarget = 0, alreadySettled = 0 } = {}) {
  const balance = Number.isFinite(escrowBalance) ? Math.max(0, Math.floor(escrowBalance)) : 0;
  const target = Number.isFinite(finalTarget) ? Math.max(0, Math.floor(finalTarget)) : 0;
  const settled = Number.isFinite(alreadySettled) ? Math.max(0, Math.floor(alreadySettled)) : 0;
  const revenue = Math.max(0, Math.min(balance, Math.max(0, target - settled)));
  return { revenue, surplus: Math.max(0, balance - revenue) };
}

export function isDownloadUnlocked(status, escrowStatus) {
  const deliverable =
    status === 'ready_for_delivery' || status === 'delivered' || status === 'completed';
  return deliverable && escrowStatus === 'settled';
}

export function validateAmount(value) {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric) || !Number.isInteger(numeric) || numeric <= 0) {
    return { ok: false, value: numeric, reason: 'مبلغ باید عدد صحیح مثبت باشد' };
  }
  if (numeric > MAX_PAYMENT_AMOUNT) {
    return { ok: false, value: numeric, reason: 'مبلغ بیش از سقف مجاز است' };
  }
  return { ok: true, value: numeric, reason: null };
}

/**
 * Phase 12.47 — cap for the real receipt recorded under «do not approve».
 *
 * The declaration itself is rejected in that flow, so the receipt can never be
 * larger than it; a larger real payment belongs to the approve flow, where the
 * admin's approved amount stays authoritative. Zero means nothing was received
 * and no credit is created. Mirrors the server law.
 */
export function decisionAmount({ declared = 0, value = 0, allowZero = false } = {}) {
  const cap = Number.isFinite(declared) ? Math.max(0, Math.floor(declared)) : 0;
  const raw = value === '' || value === null || value === undefined ? 0 : Number(value);
  if (!Number.isFinite(raw) || !Number.isInteger(raw) || raw < 0) {
    return { ok: false, amount: 0, reason: 'مبلغ باید عددی صحیح و غیرمنفی باشد' };
  }
  if (!allowZero && raw === 0) {
    return { ok: false, amount: 0, reason: 'مبلغ باید بیشتر از صفر باشد' };
  }
  if (raw > MAX_PAYMENT_AMOUNT) {
    return { ok: false, amount: 0, reason: 'مبلغ بیش از سقف مجاز است' };
  }
  if (raw > cap) {
    return { ok: false, amount: 0, reason: 'مبلغ نمی‌تواند از مبلغ اعلام‌شده بیشتر باشد' };
  }
  return { ok: true, amount: raw, reason: null };
}

export function agingDays(createdAt, nowIsoValue) {
  const start = Date.parse(createdAt);
  const now = Date.parse(nowIsoValue);
  if (Number.isNaN(start) || Number.isNaN(now)) return 0;
  return Math.max(0, Math.floor((now - start) / 86_400_000));
}

export function reconcile({ approvedTotal = 0, walletAvailable = 0, walletReserved = 0,
  escrowTotal = 0, revenueTotal = 0, refundPaid = 0 } = {}) {
  const sum = (values) => values.reduce(
    (total, value) => total + (Number.isFinite(value) ? Math.max(0, value) : 0), 0);
  const expected = sum([approvedTotal]);
  const actual = sum([walletAvailable, walletReserved, escrowTotal, revenueTotal, refundPaid]);
  const difference = expected - actual;
  return { expected, actual, difference, balanced: difference === 0 };
}

export function stageLabel(stage) {
  return stage === 'deposit' ? 'بیعانه' : 'پرداخت نهایی';
}

/** Compact money label used in the action column and finance cards. */
export function financeStatusText({ status, stage, remaining, pendingCount }) {
  if (Number(pendingCount) > 0) return 'در انتظار تأیید واریز توسط مدیر';
  if (status === 'pending_review') return 'در انتظار بررسی';
  if (status === 'awaiting_deposit') return 'در انتظار پرداخت بیعانه';
  if (status === 'awaiting_final_quote') return 'در انتظار ثبت مبلغ نهایی';
  if (status === 'awaiting_final_payment') return 'در انتظار پرداخت نهایی';
  if (status === 'awaiting_settlement') return 'در انتظار تسویه';
  if (status === 'awaiting_settlement_confirmation') return 'در انتظار تأیید تسویه';
  if (status === 'ready_for_delivery') return 'آمادهٔ تحویل';
  if (status === 'in_progress') return 'در حال اجرا';
  if (Number(remaining) > 0 && stage) return `ماندهٔ ${stageLabel(stage)} ثبت شد`;
  return 'بدون اقدام مالی';
}
