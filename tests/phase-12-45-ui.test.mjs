/**
 * فاز ۱۲٫۴۵ — تست‌های فرانت‌اند: مقصدهای تایم‌لاین تسویه، پنجرهٔ تسویه و
 * قانون خالص «سهم کیف پول / مبلغ نقدی». بدون مرورگر، بدون شبکه.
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

/* ─────────── کامپایل ماژول‌های خالص برای آزمون رفتار واقعی ─────────── */

// فاز ۱۲٫۵۳: مسیر خروجی مستقل برای هر فایل تست؛ پیش‌تر هر دو فایل روی
// `.test-build/workflow` مشترک کامپایل و بازنویسی می‌کردند و در اجرای موازی
// خروجی نیمه‌کاره/ناهم‌زمان باعث `buildOrderWorkflow is not a function` می‌شد.
const outDir = path.join(root, '.test-build', 'workflow-1245');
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
    '--rootDir', 'src', '--outDir', '.test-build/workflow-1245',
  ],
  { cwd: root, stdio: 'pipe' },
);
const compiled = path.join(outDir, 'lib', 'order-workflow.js');
writeFileSync(
  compiled,
  readFileSync(compiled, 'utf8').replace("from './status'", "from './status.js'"),
);

const { buildOrderWorkflow, isStageInteractive } = await import(pathToFileURL(compiled).href);
const { settlementFunding, maxWalletSpend } = await import(
  pathToFileURL(path.join(root, 'src', 'lib', 'finance', 'core.mjs')).href
);
const { eventMeta } = await import(
  pathToFileURL(path.join(root, 'src', 'lib', 'activities', 'core.mjs')).href
);

const DECLARED = 'act-final-declared';
const APPROVED = 'act-deposit-approved';
const SETTLEMENT = 'act-settlement-awaiting';

const project = (status, extra = {}) => ({
  id: 'p1', status, paymentMode: 'cash', updatedAt: '2026-01-01T00:00:00Z',
  deadlineAt: null, ...extra,
});
const byId = (steps, id) => steps.find((step) => step.id === id);

/* ─────────── ۱: قانون خالص کیف پول ─────────── */

test('P1245-F01: سهم کیف پول پیش‌فرض صفر است و کافی‌بودن موجودی مجوز برداشت نیست', () => {
  const zero = settlementFunding({ remaining: 100_000, walletAvailable: 500_000 });
  assert.equal(zero.ok, true);
  assert.equal(zero.walletSpend, 0, 'بدون انتخاب صریح، هیچ مبلغی از کیف پول نمی‌رود');
  assert.equal(zero.cashAmount, 100_000);

  // حتی با درخواست صفر صریح، همان نتیجه.
  const explicitZero = settlementFunding({
    remaining: 100_000, walletAvailable: 500_000, requestedWallet: 0,
  });
  assert.equal(explicitZero.walletSpend, 0);
  assert.equal(explicitZero.cashAmount, 100_000);
});

test('P1245-F02: مبلغ نقدی = مانده − سهم کیف پول، و مبلغ نقدی صفر خطا نیست', () => {
  const partial = settlementFunding({
    remaining: 120_000, walletAvailable: 40_000, requestedWallet: 30_000,
  });
  assert.equal(partial.ok, true);
  assert.equal(partial.walletSpend, 30_000);
  assert.equal(partial.cashAmount, 90_000);

  const full = settlementFunding({
    remaining: 120_000, walletAvailable: 500_000, requestedWallet: 120_000,
  });
  assert.equal(full.ok, true, 'پوشش کامل با کیف پول معتبر است');
  assert.equal(full.cashAmount, 0, 'مبلغ نقدی صفر مجاز است');
});

test('P1245-F03: سقف انتخاب = کمینهٔ موجودی آزاد و مانده؛ بیش از سقف رد می‌شود', () => {
  assert.equal(maxWalletSpend(500_000, 120_000), 120_000);
  assert.equal(maxWalletSpend(40_000, 120_000), 40_000);
  assert.equal(maxWalletSpend(0, 120_000), 0);

  const overBalance = settlementFunding({
    remaining: 120_000, walletAvailable: 40_000, requestedWallet: 40_001,
  });
  assert.equal(overBalance.ok, false);
  assert.match(overBalance.reason, /بیش از موجودی آزاد یا مانده/);

  const overRemaining = settlementFunding({
    remaining: 120_000, walletAvailable: 500_000, requestedWallet: 120_001,
  });
  assert.equal(overRemaining.ok, false);

  for (const bad of [-1, 1.5, Number.NaN, 'abc']) {
    assert.equal(
      settlementFunding({ remaining: 120_000, walletAvailable: 500_000, requestedWallet: bad }).ok,
      false,
      `ورودی نامعتبر ${String(bad)}`,
    );
  }
  assert.equal(
    settlementFunding({ remaining: 0, walletAvailable: 500_000, requestedWallet: 0 }).ok,
    false,
    'ماندهٔ صفر نباید اعلام پرداخت بسازد',
  );
});

/* ─────────── ۲: قرارداد پنجرهٔ تسویه ─────────── */

test('P1245-F04: پنجرهٔ تسویه هر دو وضعیت را پوشش می‌دهد و مبلغ صفر را مسدود نمی‌کند', () => {
  const dialog = component('ProjectActionDialog.tsx');
  assert.match(
    dialog,
    /project\.status === 'awaiting_settlement' \|\| project\.status === 'awaiting_final_payment'/,
    'تشخیص تسویه باید awaiting_final_payment را هم بگیرد',
  );
  // مبلغ نقدی از قانون خالص می‌آید، نه از ورودی آزاد.
  assert.match(dialog, /paymentDeclaration\(\{/);
  assert.match(dialog, /const cashAmount = declaration\.ok \? declaration\.cashAmount : 0/);
  // صفر بودن مبلغ نقدی مانع ثبت نیست.
  assert.doesNotMatch(dialog, /disabled=\{busy \|\| !amount\}/);
  assert.match(dialog, /disabled=\{busy \|\| \(isWalletStage \? !declaration\.ok : !amount\)\}/);
  // اعتبارسنجی مثبت‌بودن مبلغ فقط برای مسیرهای غیرتسویه.
  assert.match(dialog, /const checked = isWalletStage/);
  // سهم کیف پول همیشه صریح به سرور می‌رود.
  assert.match(dialog, /walletAmount: walletShare/);
  assert.doesNotMatch(dialog, /useWallet/);
  // هیچ محاسبهٔ خودکار «کل موجودی» بدون اقدام کاربر وجود ندارد؛ دکمهٔ صریح
  // «پرداخت کل مانده از کیف پول» (فاز ۱۲٫۴۶) همین کار را با کلیک کاربر می‌کند.
  assert.match(dialog, /پرداخت کل مانده از کیف پول/);
  assert.match(dialog, /setWalletAmount\(String\(walletCap\)\)/);
});

test('P1245-F05: اعتبارسنجی مبلغ فقط عدد صحیح مثبت است و در تسویه اعمال نمی‌شود', () => {
  const core = read('lib/finance/core.mjs');
  assert.match(core, /numeric <= 0/);
  assert.match(core, /مبلغ باید عدد صحیح مثبت باشد/);
  // قانون جدید در همان ماژول خالص و بدون وابستگی به React است.
  assert.match(core, /export function settlementFunding/);
});

/* ─────────── ۳: مقصدهای تایم‌لاین ─────────── */

test('P1245-F06: نشانگر تکمیل‌شدهٔ «پرداخت نهایی» مشتری به آخرین کارت واقعی اعلام واریز می‌رود', () => {
  for (const status of ['ready_for_delivery', 'delivered', 'completed']) {
    const wf = buildOrderWorkflow(project(status, {
      finalPaymentDeclaredActivityId: DECLARED,
      depositApprovedActivityId: APPROVED,
    }), 'customer');
    assert.equal(byId(wf.steps, 'final_payment').status, 'completed', status);
    assert.deepEqual(
      wf.targets.final_payment,
      { kind: 'operations', activityId: DECLARED },
      status,
    );
  }
});

test('P1245-F07: نشانگر تکمیل‌شدهٔ «انتظار تسویه» مدیر همان کارت را باز می‌کند', () => {
  const wf = buildOrderWorkflow(project('completed', {
    finalPaymentDeclaredActivityId: DECLARED,
    settlementAwaitingActivityId: SETTLEMENT,
  }), 'admin');
  assert.deepEqual(wf.targets.final_payment, { kind: 'operations', activityId: DECLARED });
});

test('P1245-F08: بدون کارت واقعی اعلام واریز، نشانگر غیرفعال و بدون اتصال می‌ماند', () => {
  // سناریوی تسویهٔ خودکار: هیچ «اعلام واریز» واقعی وجود ندارد.
  for (const role of ['admin', 'customer']) {
    const wf = buildOrderWorkflow(project('completed', {
      depositApprovedActivityId: APPROVED,
      settlementAwaitingActivityId: SETTLEMENT,
    }), role);
    const step = byId(wf.steps, 'final_payment');
    assert.equal(step.status, 'completed', role);
    assert.deepEqual(wf.targets.final_payment, { kind: 'anchor', id: 'prj-actions' }, role);
    assert.ok(!JSON.stringify(wf.targets).includes('undefined'), role);
  }
});

test('P1245-F09: نشانگر جاری «تأیید تسویه» مشتری به کارت اعلام واریز می‌رود', () => {
  const wf = buildOrderWorkflow(project('awaiting_settlement_confirmation', {
    finalPaymentDeclaredActivityId: DECLARED,
    pendingPaymentStage: 'final',
    pendingActivityId: DECLARED,
  }), 'customer');
  const step = byId(wf.steps, 'settlement_confirmation');
  assert.equal(step.status, 'current');
  assert.equal(step.disabled, false);
  assert.deepEqual(wf.targets.settlement_confirmation, {
    kind: 'operations', activityId: DECLARED,
  });
  assert.ok(isStageInteractive(step));

  // بدون هیچ کارت واقعی: غیرفعال و بدون اتصال.
  const empty = buildOrderWorkflow(project('awaiting_settlement_confirmation'), 'customer');
  const emptyStep = byId(empty.steps, 'settlement_confirmation');
  assert.deepEqual(empty.targets.settlement_confirmation, { kind: 'none' });
  assert.equal(emptyStep.disabled, true);
  assert.equal(isStageInteractive(emptyStep), false);
});

test('P1245-F10: نشانگر جاری «تأیید تسویه» مدیر به پنجرهٔ تأیید سرورمحور وصل می‌شود', () => {
  const wf = buildOrderWorkflow(project('awaiting_settlement_confirmation', {
    finalPaymentDeclaredActivityId: DECLARED,
    finance: { pendingPayment: { paymentRequestId: 'pr-1', stage: 'final', activityId: DECLARED } },
  }), 'admin');
  const step = byId(wf.steps, 'settlement_confirmation');
  assert.equal(step.status, 'current');
  assert.equal(step.disabled, false);
  assert.deepEqual(wf.targets.settlement_confirmation, {
    kind: 'approve', paymentRequestId: 'pr-1',
  });

  // بدون درخواست در انتظار، هیچ پنجره‌ای باز نمی‌شود.
  const none = buildOrderWorkflow(project('awaiting_settlement_confirmation', {
    finalPaymentDeclaredActivityId: DECLARED,
  }), 'admin');
  assert.deepEqual(none.targets.settlement_confirmation, { kind: 'none' });
  assert.equal(byId(none.steps, 'settlement_confirmation').disabled, true);
});

test('P1245-F11: مقصد approve همان اقدام واقعی approve_payment صفحه را باز می‌کند', () => {
  const detail = component('ProjectDetail.tsx');
  assert.match(detail, /if \(target\?\.kind === 'approve'\)/);
  assert.match(detail, /item\.kind === 'button' && item\.intent === 'approve_payment'/);
  assert.match(detail, /setActiveAction\(approveAction\)/);
  // هیچ پنجره یا اعتبارسنجی تازه‌ای در تایم‌لاین ساخته نشده است.
  assert.doesNotMatch(detail, /<ApprovePaymentDialog/);
  // Timeline فقط پنجرهٔ موجود را می‌شناسد.
  const timeline = component('OrderTimeline.tsx');
  assert.match(timeline, /if \(target\.kind === 'approve'\)/);
  assert.doesNotMatch(timeline, /approvePayment|ApprovePaymentDialog/);
});

test('P1245-F12: رویدادهای تازهٔ سیستمی برچسب واقعی دارند', () => {
  for (const [eventType, label] of [
    ['settlement.auto', 'تسویه خودکار از بیعانه'],
    ['payment.rejected', 'رد اعلام واریز'],
    ['project.auto_completed', 'تکمیل خودکار سفارش'],
  ]) {
    assert.equal(eventMeta(eventType).label, label, eventType);
  }
  // شناسهٔ کارت اعلام واریز نهایی از سرور خوانده می‌شود، نه ساخته می‌شود.
  assert.match(read('lib/projects/api.ts'), /finalPaymentDeclaredActivityId\?: string \| null/);
});
