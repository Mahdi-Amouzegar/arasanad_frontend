/**
 * فاز ۱۲٫۴۷ — تست‌های فرانت‌اند پنجرهٔ تأیید مدیر:
 * سه تصمیم مستقل (انصراف/تأیید/عدم تأیید)، نمایش زمینهٔ مالی، ثبت دریافت
 * واقعی و قانون سقف مبلغ دریافت‌شده. بدون مرورگر و بدون شبکه.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(path.join(root, 'src', relative), 'utf8');
const dialog = read('components/projects/ApprovePaymentDialog.tsx');
const actionDialog = read('components/projects/ProjectActionDialog.tsx');
const operations = read('components/activities/ProjectOperations.tsx');

const { decisionAmount } = await import(
  pathToFileURL(path.join(root, 'src', 'lib', 'finance', 'core.mjs')).href
);

/* ───────── ۱: سه تصمیم مستقل ───────── */

test('P1247-F01: پنجره سه اقدام مستقل دارد و «عدم تأیید» ارسال فوری نمی‌کند', () => {
  assert.match(dialog, />\s*انصراف\s*</);
  assert.match(dialog, />\s*عدم تأیید\s*</);
  assert.match(dialog, /'تأیید مبلغ'/);
  // «عدم تأیید» ابتدا پنل توضیح را باز می‌کند، نه این‌که بی‌درنگ رد کند.
  assert.match(dialog, /setDecision\('reject'\)/);
  assert.match(dialog, /setDecision\('approve'\)/);
  assert.match(dialog, /type Decision = 'approve' \| 'reject'/);
});

test('P1247-F02: زمینهٔ مالی تصمیم (موردنیاز، تأیید‌شده، کل، کیف پول، نقد، مانده) نمایش داده می‌شود', () => {
  for (const label of [
    'مبلغ موردنیاز این مرحله',
    'جمع تأیید‌شده تا این لحظه',
    'مبلغ کل اعلام‌شده',
    'سهم کیف پول سفارش‌دهنده',
    'مبلغ واریز نقدی ادعاشده',
    'ماندهٔ قابل پرداخت',
    'مانده پس از این تأیید',
  ]) {
    assert.ok(dialog.includes(label), label);
  }
  assert.match(dialog, /context\?\.requiredAmount/);
  assert.match(dialog, /context\?\.approvedSoFar/);
  assert.match(dialog, /context\?\.walletShare/);
  assert.match(dialog, /context\?\.remaining/);
});

test('P1247-F03: پنل عدم تأیید مبلغ واقعی دریافت‌شده را جدا می‌فرستد', () => {
  assert.match(dialog, /مبلغ واقعی دریافت‌شده \(تومان\)/);
  assert.match(dialog, /id="reject-received"/);
  assert.match(dialog, /\/payment-requests\/\$\{encodeURIComponent\(paymentRequestId\)\}\/reject/);
  assert.match(dialog, /body: \{ receivedAmount: receiptCheck\.amount, note: note\.trim\(\) \}/);
  // صفر مجاز است: «هیچ مبلغی دریافت نشده».
  assert.match(dialog, /allowZero: true/);
});

/* ───────── ۲: قانون سقف دریافت ───────── */

test('P1247-F04: قانون decisionAmount صفر را مجاز و بیشتر از اعلام را رد می‌کند', () => {
  assert.deepEqual(decisionAmount({ declared: 10_000, value: '0', allowZero: true }), {
    ok: true, amount: 0, reason: null,
  });
  assert.equal(decisionAmount({ declared: 10_000, value: '4000', allowZero: true }).amount, 4_000);
  assert.equal(decisionAmount({ declared: 10_000, value: '10000', allowZero: true }).ok, true);

  for (const value of ['10001', '-1', '1.5', 'abc']) {
    const result = decisionAmount({ declared: 10_000, value, allowZero: true });
    assert.equal(result.ok, false, String(value));
  }
  assert.match(
    decisionAmount({ declared: 10_000, value: '10001', allowZero: true }).reason,
    /از مبلغ اعلام‌شده بیشتر/,
  );
  // صفر در مسیر تأیید مجاز نیست.
  assert.equal(decisionAmount({ declared: 10_000, value: '0', allowZero: false }).ok, false);
});

test('P1247-F05: مسیر تأیید همچنان مبلغ بیشتر از اعلام را می‌پذیرد (قرارداد فاز ۱۰)', () => {
  // هیچ محدودیت «بیشتر از اعلام» در submit تأیید وجود ندارد.
  assert.ok(!dialog.includes('مبلغ تأیید‌شده نمی‌تواند از مبلغ اعلام‌شده بیشتر باشد'));
  // اما تفاوت شفاف توضیح داده می‌شود و هشدار صریح (alert) نیز نمایش داده می‌شود.
  assert.match(dialog, /این مبلغ از مبلغ نقدی اعلام‌شده بیشتر است/);
  assert.match(dialog, /مازاد تأیید‌شده در تسویه به کیف پول برمی‌گردد/);
  assert.match(dialog, /data-testid="approve-over-declared-warning"/);
  assert.match(dialog, /role="alert"/);
  assert.match(dialog, /هشدار: مبلغ تأیید‌شده/);
});

/* ───────── ۳: اتصال و عدم برداشت خودکار ───────── */

test('P1247-F06: هر دو محل فراخوانی زمینهٔ تصمیم را به پنجره می‌دهند', () => {
  assert.match(actionDialog, /context=\{project\.finance\?\.pendingPayment \?\? null\}/);
  assert.match(operations, /context=\{pendingPayment\}/);
});

test('P1247-F07: پنجره هیچ مبلغی را خودکار از کیف پول برنمی‌دارد', () => {
  assert.ok(!/setWalletAmount|useWallet|walletAmount:/.test(dialog));
  // سهم کیف پول فقط خوانده و نمایش داده می‌شود.
  assert.match(dialog, /const walletShare = Math\.max\(0, Math\.floor\(Number\(context\?\.walletShare \?\? 0\)\)\)/);
});

test('P1247-F08: نتیجهٔ تصمیم برای وضعیت سفارش صریح بیان می‌شود', () => {
  assert.match(dialog, /مبلغ موردنیاز مرحله تکمیل می‌شود و سفارش به مرحلهٔ بعد می‌رود/);
  assert.match(dialog, /سفارش در انتظار اعلام واریز مانده می‌ماند/);
  assert.match(dialog, /اعلام فعلی رد می‌شود، هیچ مبلغی ثبت نمی‌شود/);
  assert.match(dialog, /دریافت جزئی مستقل در حساب واسط ثبت می‌شود/);
});

test('P1247-F09: دکمهٔ ثبت عدم تأیید با دریافت نامعتبر غیرفعال است', () => {
  assert.match(dialog, /disabled=\{busy \|\| !receiptCheck\.ok\}/);
  assert.match(dialog, /!receiptCheck\.ok \? \(/);
});

test('P1247-F10: نوع pendingPayment زمینهٔ تازه را در هر دو API اعلام می‌کند', () => {
  for (const file of ['lib/projects/api.ts', 'lib/activities/api.ts']) {
    const source = read(file);
    assert.match(source, /walletShare\?: number/, file);
    assert.match(source, /requiredAmount\?: number/, file);
    assert.match(source, /approvedSoFar\?: number/, file);
    assert.match(source, /remaining\?: number/, file);
  }
});

/* ───────── ۴: تفکیک نقد از کیف پول (فاز ۱۲٫۴۸) ───────── */

test('P1247-F11: مثال ۱۰۰۰ = ۴۰۰ کیف پول + ۶۰۰ نقد به سه مقدار جدا تفکیک می‌شود', () => {
  // کل اعلام از جمع دو مقدار سروری ساخته می‌شود، نه از یک عدد مستقل.
  assert.match(dialog, /const declaredTotal = declaredCash \+ walletShare;/);
  assert.match(dialog, /const declaredCash = Math\.max\(0, Math\.floor\(Number\(defaultAmount \?\? 0\)\)\)/);
  // مبلغ نقدی همان چیزی است که مدیر باید در بانک جست‌وجو کند.
  assert.match(dialog, /در حساب بانکی، مبلغ <Money value=\{declaredCash\} \/> را جست‌وجو کنید/);
  assert.match(dialog, /نه مبلغ کل\s+اعلام‌شده/);
  // سهم کیف پول هیچ‌جا از روی مبلغ کل محاسبه نمی‌شود.
  assert.ok(!/walletShare\s*=\s*[^;]*declared(Total|Cash)\s*-/.test(dialog), 'سهم کیف پول از کل کم نمی‌شود');
  // فیلد تأیید صریحاً «نقدی» نامیده می‌شود.
  assert.match(dialog, /مبلغ نقدی تأیید‌شده \(تومان\)/);
});

test('P1247-F12: پنل عدم تأیید، آزاد شدن سهم کیف پول را به مدیر اعلام می‌کند', () => {
  assert.match(dialog, /سهم کیف پول سفارش‌دهنده \(\<Money value=\{walletShare\} \/>\) فقط رزرو شده است/);
  assert.match(dialog, /با ثبت\s+این عدم تأیید آزاد می‌شود/);
  assert.match(dialog, /هیچ مبلغی\s+از کیف پول قطعی کسر نمی‌شود/);
  // نتیجهٔ تصمیم هم همین را تکرار می‌کند.
  assert.match(dialog, /const walletNote = walletShare > 0/);
  assert.match(dialog, /سهم کیف پول سفارش‌دهنده آزاد می‌شود/);
});
