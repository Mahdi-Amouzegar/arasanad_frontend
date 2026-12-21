/**
 * فاز ۱۲٫۴۶ — تست‌های فرانت‌اند: متن اقدام مرحلهٔ بررسی بیعانه، عنوان مراحل،
 * اتصال نشانگر جاری مدیر به پنجرهٔ تأیید، حذف مرحلهٔ میانی تحویل و مبلغ نقدی
 * مستقل در پنجرهٔ اعلام تسویه. بدون مرورگر و بدون شبکه.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(path.join(root, 'src', relative), 'utf8');
const component = (name) => read(`components/projects/${name}`);

// فاز ۱۲٫۵۳: مسیر خروجی مستقل برای هر فایل تست؛ پیش‌تر هر دو فایل روی
// `.test-build/workflow` مشترک کامپایل و بازنویسی می‌کردند و در اجرای موازی
// خروجی نیمه‌کاره/ناهم‌زمان باعث `buildOrderWorkflow is not a function` می‌شد.
const outDir = path.join(root, '.test-build', 'workflow-1246');
mkdirSync(outDir, { recursive: true });
writeFileSync(path.join(outDir, 'package.json'), JSON.stringify({ type: 'module' }));
execFileSync(
  process.execPath,
  [
    path.join(root, 'node_modules', 'typescript', 'bin', 'tsc'),
    'src/lib/order-workflow.ts',
    '--jsx', 'react-jsx',
    '--module', 'esnext', '--moduleResolution', 'bundler',
    '--target', 'ES2022', '--strict', '--skipLibCheck',
    '--rootDir', 'src', '--outDir', '.test-build/workflow-1246',
  ],
  { cwd: root, stdio: 'pipe' },
);
const compiled = path.join(outDir, 'lib', 'order-workflow.js');
writeFileSync(
  compiled,
  readFileSync(compiled, 'utf8').replace("from './status'", "from './status.js'"),
);

const { buildOrderWorkflow, isStageInteractive } = await import(pathToFileURL(compiled).href);
const { settlementDeclaration } = await import(
  pathToFileURL(path.join(root, 'src', 'lib', 'finance', 'core.mjs')).href
);

const project = (status, extra = {}) => ({
  id: 'p1', status, paymentMode: 'cash', updatedAt: '2026-01-01T00:00:00Z',
  deadlineAt: null, ...extra,
});
const byId = (steps, id) => steps.find((step) => step.id === id);
const ALL_STATUSES = [
  'draft', 'pending_review', 'awaiting_deposit', 'in_progress', 'awaiting_final_quote',
  'awaiting_final_payment', 'awaiting_settlement', 'awaiting_settlement_confirmation',
  'ready_for_delivery', 'delivered', 'completed', 'revision_requested',
];

/* ───────── ۱: عنوان مراحل (بند ۵) ───────── */

test('P1246-F01: عنوان «پرداخت بیعانه» و «تأیید تسویه» در هر دو پنل و همهٔ حالت‌ها', () => {
  for (const role of ['admin', 'customer']) {
    for (const status of ALL_STATUSES) {
      const wf = buildOrderWorkflow(project(status), role);
      const deposit = byId(wf.steps, 'deposit');
      const settlement = byId(wf.steps, 'settlement_confirmation');
      assert.equal(deposit?.title, 'پرداخت بیعانه', `${role}/${status}/deposit`);
      assert.equal(settlement?.title, 'تأیید تسویه', `${role}/${status}/settlement`);
      // عنوان قدیمی نباید در هیچ حالتی برگردد.
      assert.doesNotMatch(JSON.stringify(wf.steps), /انتظار پرداخت بیعانه/);
      assert.doesNotMatch(JSON.stringify(wf.steps), /بررسی و تأیید تسویه/);
    }
  }
  // بقیهٔ عنوان‌های مراحل بدون تغییر مانده‌اند.
  const wf = buildOrderWorkflow(project('in_progress'), 'customer');
  assert.equal(byId(wf.steps, 'execution').title, 'در حال اجرا');
  assert.equal(byId(wf.steps, 'final_quote').title, 'تعیین مبلغ نهایی');
});

/* ───────── ۲: متن اقدام مرحلهٔ بررسی رسید بیعانه (بند ۴) ───────── */

test('P1246-F02: مرحلهٔ بررسی رسید بیعانه «اقدام مدیر» است، نه سفارش‌دهنده', () => {
  const declared = {
    pendingPaymentStage: 'deposit',
    pendingActivityId: 'act-declaration',
    pendingPaymentId: 'pr-1',
  };
  for (const role of ['admin', 'customer']) {
    const wf = buildOrderWorkflow(project('awaiting_deposit', declared), role);
    assert.equal(byId(wf.steps, 'deposit_confirmation').status, 'current', role);
    assert.equal(wf.summary.responsible, 'admin', role);
    assert.equal(wf.summary.action, 'اقدام مدیر لازم است', role);
  }

  // مرحلهٔ پرداخت بیعانه (کار سفارش‌دهنده) دست‌نخورده می‌ماند.
  for (const role of ['admin', 'customer']) {
    const wf = buildOrderWorkflow(project('awaiting_deposit'), role);
    assert.equal(byId(wf.steps, 'deposit').status, 'current', role);
    assert.equal(wf.summary.responsible, 'customer', role);
    assert.equal(wf.summary.action, 'اقدام سفارش‌دهنده لازم است', role);
  }

  // مرحلهٔ تسویه هم همین قاعده را دارد.
  const settlement = buildOrderWorkflow(project('awaiting_settlement', {
    pendingPaymentStage: 'final', pendingActivityId: 'act-final', pendingPaymentId: 'pr-2',
  }), 'admin');
  assert.equal(settlement.summary.action, 'اقدام مدیر لازم است');

  // سفارش تکمیل‌شده: اقدامی لازم نیست.
  const done = buildOrderWorkflow(project('completed'), 'customer');
  assert.equal(done.summary.action, 'نیاز به اقدام فوری نیست');
});

/* ───────── ۳: اتصال نشانگر جاری مدیر به پنجرهٔ تأیید (بند ۶) ───────── */

test('P1246-F03: نشانگر جاری «بررسی رسید بیعانه» برای مدیر مقصد approve دارد', () => {
  const wf = buildOrderWorkflow(project('awaiting_deposit', {
    pendingPaymentStage: 'deposit',
    pendingActivityId: 'act-declaration',
    pendingPaymentId: 'pr-1',
  }), 'admin');
  const step = byId(wf.steps, 'deposit_confirmation');
  assert.equal(step.status, 'current');
  assert.equal(step.disabled, false);
  assert.ok(isStageInteractive(step), 'نشانگر باید قابل کلیک باشد');
  assert.deepEqual(wf.targets.deposit_confirmation, {
    kind: 'approve', paymentRequestId: 'pr-1',
  });
});

test('P1246-F04: نشانگر جاری تأیید بیعانه در پنل سفارش‌دهنده تغییری نکرده است', () => {
  const wf = buildOrderWorkflow(project('awaiting_deposit', {
    pendingPaymentStage: 'deposit',
    pendingActivityId: 'act-declaration',
    pendingPaymentId: 'pr-1',
  }), 'customer');
  assert.deepEqual(wf.targets.deposit_confirmation, {
    kind: 'operations', activityId: 'act-declaration',
  });
});

test('P1246-F05: حالت‌های completed و upcoming مرحلهٔ تأیید بیعانه بدون تغییر مانده‌اند', () => {
  // completed: کارت واقعی تأیید واریز بیعانه.
  for (const role of ['admin', 'customer']) {
    const wf = buildOrderWorkflow(project('in_progress', {
      depositApprovedActivityId: 'act-approved',
    }), role);
    assert.equal(byId(wf.steps, 'deposit_confirmation').status, 'completed', role);
    assert.deepEqual(wf.targets.deposit_confirmation, {
      kind: 'operations', activityId: 'act-approved',
    }, role);
  }

  // upcoming: بدون مقصد و غیرفعال.
  for (const role of ['admin', 'customer']) {
    const wf = buildOrderWorkflow(project('draft', { pendingPaymentId: 'pr-1' }), role);
    const step = byId(wf.steps, 'deposit_confirmation');
    assert.equal(step.status, 'upcoming', role);
    assert.equal(step.disabled, true, role);
    assert.deepEqual(wf.targets.deposit_confirmation, { kind: 'none' }, role);
  }

  // جاری بدون درخواست در انتظار: هیچ پنجرهٔ خالی باز نمی‌شود.
  const adminNoRequest = buildOrderWorkflow(project('awaiting_deposit', {
    pendingPaymentStage: 'deposit', pendingActivityId: 'act-declaration',
  }), 'admin');
  assert.deepEqual(adminNoRequest.targets.deposit_confirmation, { kind: 'none' });
});

/* ───────── ۴: حذف مرحلهٔ میانی تحویل (بند ۱۰) ───────── */

test('P1246-F06: مرحلهٔ «ارسال فایل / آماده دریافت فایل» در هیچ حالتی نمایش داده نمی‌شود', () => {
  for (const role of ['admin', 'customer']) {
    for (const status of ALL_STATUSES) {
      const wf = buildOrderWorkflow(project(status), role);
      assert.equal(byId(wf.steps, 'delivery'), undefined, `${role}/${status}`);
      assert.equal(wf.targets.delivery, undefined, `${role}/${status}`);
      assert.doesNotMatch(JSON.stringify(wf.steps), /آماده دریافت فایل/);
      assert.doesNotMatch(JSON.stringify(wf.steps), /ارسال فایل نهایی/);
    }
  }
});

test('P1246-F07: پس از تأیید تسویه، مرحلهٔ پایانی مستقیماً جاری می‌شود', () => {
  for (const status of ['ready_for_delivery', 'delivered']) {
    for (const role of ['admin', 'customer']) {
      const wf = buildOrderWorkflow(project(status), role);
      const last = wf.steps[wf.steps.length - 1];
      assert.equal(last.id, 'completed', `${role}/${status}`);
      assert.equal(last.status, 'current', `${role}/${status}`);
      assert.equal(
        last.title,
        role === 'admin' ? 'تکمیل سفارش' : 'دریافت فایل نهایی',
        `${role}/${status}`,
      );
      assert.deepEqual(wf.targets.completed, { kind: 'anchor', id: 'final-files' });
      assert.equal(wf.summary.responsible, 'admin', `${role}/${status}`);
    }
  }
  // سفارش تکمیل‌شده همان مرحلهٔ پایانی را نشان می‌دهد.
  const done = buildOrderWorkflow(project('completed'), 'customer');
  assert.equal(done.steps[done.steps.length - 1].id, 'completed');
  assert.equal(done.steps[done.steps.length - 1].title, 'دریافت فایل نهایی');
});

/* ───────── ۵: مبلغ نقدی مستقل (بند ۷) ───────── */

test('P1246-F08: قانون مبلغ نقدی مستقل — پیش‌فرض، کمتر، بیشتر و کیف پول', () => {
  const base = { remaining: 20_000, walletAvailable: 50_000 };

  const fallback = settlementDeclaration(base);
  assert.equal(fallback.ok, true);
  assert.equal(fallback.cashAmount, 20_000, 'پیش‌فرض همان مانده');
  assert.equal(fallback.walletSpend, 0);
  assert.equal(fallback.surplus, 0);
  assert.equal(fallback.shortfall, 0);

  const less = settlementDeclaration({ ...base, declaredCash: 10_000 });
  assert.equal(less.ok, true);
  assert.equal(less.cashAmount, 10_000);
  assert.equal(less.shortfall, 10_000);
  assert.equal(less.surplus, 0);

  const more = settlementDeclaration({ ...base, declaredCash: 40_000 });
  assert.equal(more.ok, true);
  assert.equal(more.cashAmount, 40_000);
  assert.equal(more.surplus, 20_000, 'اضافه‌پرداخت حذف نمی‌شود');

  const mixed = settlementDeclaration({
    remaining: 20_000, walletAvailable: 50_000, requestedWallet: 10_000, declaredCash: 10_000,
  });
  assert.equal(mixed.ok, true);
  assert.equal(mixed.walletSpend, 10_000);
  assert.equal(mixed.cashAmount, 10_000);
  assert.equal(mixed.total, 20_000);

  const walletOnly = settlementDeclaration({
    remaining: 20_000, walletAvailable: 50_000, requestedWallet: 20_000, declaredCash: 0,
  });
  assert.equal(walletOnly.ok, true);
  assert.equal(walletOnly.cashAmount, 0);
});

test('P1246-F09: مبلغ نقدی نامعتبر و صفر بدون پوشش کامل رد می‌شود', () => {
  for (const bad of [-1, 1.5, Number.NaN]) {
    const result = settlementDeclaration({
      remaining: 20_000, walletAvailable: 50_000, declaredCash: bad,
    });
    assert.equal(result.ok, false, `ورودی ${String(bad)}`);
    assert.match(result.reason, /صحیح و غیرمنفی/);
  }
  const zeroPartial = settlementDeclaration({
    remaining: 20_000, walletAvailable: 50_000, requestedWallet: 5_000, declaredCash: 0,
  });
  assert.equal(zeroPartial.ok, false);
  assert.match(zeroPartial.reason, /تمام مانده را بپوشاند/);

  const overWallet = settlementDeclaration({
    remaining: 20_000, walletAvailable: 5_000, requestedWallet: 5_001,
  });
  assert.equal(overWallet.ok, false);
});

test('P1246-F10: پنجرهٔ تسویه فیلد نقدی مستقل و دکمهٔ کیف پول دارد', () => {
  const dialog = component('ProjectActionDialog.tsx');
  assert.match(dialog, /مبلغ پرداخت نقدی \(تومان\)/);
  assert.match(dialog, /id="pad-cash"/);
  // پیش‌فرض ورودی نقدی همان ماندهٔ قابل تسویه است.
  assert.match(dialog, /String\(action\.amount \?\? stageRemaining \?\? ''\)/);
  // دکمهٔ «پرداخت کل مانده از کیف پول» یک کنترل واقعی با کلاس اختصاصی است.
  assert.match(dialog, /className="pad-dialog__wallet-fill"/);
  assert.match(dialog, /پرداخت کل مانده از کیف پول/);
  // مبلغ نقدی و کیف پول جداگانه به سرور می‌روند.
  assert.match(dialog, /walletAmount: walletShare/);
  const css = read('styles/activities.css');
  assert.match(css, /\.pad-dialog__wallet-fill \{/);
  assert.match(css, /min-height: 44px/);
  assert.match(css, /\.pad-dialog__wallet-fill:disabled/);
  assert.match(css, /\.pad-dialog__wallet-fill:focus-visible/);
});
