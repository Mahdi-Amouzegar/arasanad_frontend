/**
 * فاز ۱۲٫۴۹ — تست‌های فرانت‌اند پوستهٔ مشترک پنجره‌های مالی و پرداخت بیعانه
 * با کیف پول. بدون مرورگر و بدون شبکه.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(path.join(root, 'src', relative), 'utf8');
const shell = read('components/projects/FinancialDialog.tsx');
const action = read('components/projects/ProjectActionDialog.tsx');
const approve = read('components/projects/ApprovePaymentDialog.tsx');
const css = read('styles/activities.css');

const { paymentDeclaration, settlementDeclaration } = await import(
  pathToFileURL(path.join(root, 'src', 'lib', 'finance', 'core.mjs')).href
);

/* ───────── ۱: پوستهٔ مشترک ───────── */

test('P1249-F01: هر دو پنجرهٔ مالی از یک پوسته با سربرگ، بدنهٔ اسکرول‌شو و فوتر ثابت استفاده می‌کنند', () => {
  for (const source of [action, approve]) {
    assert.match(source, /from '\.\/FinancialDialog'/, 'پوستهٔ مشترک ایمپورت شده');
    assert.match(source, /<FinancialDialog/);
    assert.match(source, /footer=\{footer\}/);
  }
  // سه ناحیهٔ مستقل با کلاس‌های مشترک.
  assert.match(shell, /className="fin-dialog__head"/);
  assert.match(shell, /className="fin-dialog__body"/);
  assert.match(shell, /className="fin-dialog__footer"/);
});

test('P1249-F02: ارتفاع پنجره با viewport پویا محدود و بدنه اسکرول می‌شود', () => {
  assert.match(css, /\.fin-dialog \{[\s\S]*?max-height: min\(92dvh, 760px\)/);
  assert.match(css, /\.fin-dialog__body \{[\s\S]*?overflow-y: auto/);
  assert.match(css, /\.fin-dialog__body \{[\s\S]*?overscroll-behavior: contain/);
  // موبایل: تمام‌صفحه بدون حاشیه و با ارتفاع viewport پویا.
  assert.match(css, /@media \(max-width: 480px\)/);
  assert.match(css, /max-height: 100dvh/);
  // فوتر همیشه پایین می‌ماند و جداکننده دارد.
  assert.match(css, /\.fin-dialog__footer \{[\s\S]*?border-top: 1px solid/);
  assert.match(css, /\.fin-dialog__footer \{[\s\S]*?env\(safe-area-inset-bottom/);
});

test('P1249-F03: اسکرول صفحهٔ پشت هنگام باز بودن پنجره قفل می‌شود', () => {
  assert.match(shell, /document\.body\.style\.overflow = 'hidden'/);
  assert.match(shell, /scrollLocks/);
  // قفل شمارنده‌ای: بستن یک پنجره، قفل پنجرهٔ دیگر را باز نمی‌کند.
  assert.match(shell, /scrollLocks = Math\.max\(0, scrollLocks - 1\)/);
});

test('P1249-F04: دکمه‌های تصمیم بیرون از فرم و در فوتر ثابت هستند', () => {
  // دکمهٔ ثبت با ویژگی `form` به فرم بدنه وصل می‌شود تا در فوتر بماند.
  assert.match(action, /form="project-action-form"/);
  assert.match(action, /<form id="project-action-form"/);
  assert.match(approve, /form="approve-payment-form"/);
  assert.match(approve, /<form id="approve-payment-form"/);
  // دکمه‌های انصراف/عدم تأیید همچنان در همان ردیف اقدام‌ها هستند.
  for (const source of [action, approve]) {
    assert.match(source, /className="pad-dialog__actions"/);
    assert.match(source, />\s*انصراف\s*</);
  }
});

/* ───────── ۲: بخش جزئیات جمع‌شونده ───────── */

test('P1249-F05: جزئیات اختیاری در بخش جمع‌شونده است و فیلدهای مبلغ بیرون آن می‌مانند', () => {
  assert.match(shell, /<details className="fin-details"/);
  assert.match(action, /<DialogDetails summary="جزئیات مالی سفارش">/);
  assert.match(approve, /<DialogDetails summary="توضیح و پیوست رسید \(اختیاری\)">/);

  // فیلدهای اصلی مبلغ هرگز داخل بخش جمع‌شونده نیستند.
  const detailsBlocks = [...action.matchAll(/<DialogDetails[\s\S]*?<\/DialogDetails>/g)]
    .map((match) => match[0]);
  assert.ok(detailsBlocks.length > 0);
  for (const block of detailsBlocks) {
    assert.ok(!block.includes('id="pad-cash"'), 'فیلد نقدی نباید پنهان شود');
    assert.ok(!block.includes('id="pad-wallet"'), 'فیلد کیف پول نباید پنهان شود');
  }
  const approveDetails = approve.match(/<DialogDetails[\s\S]*?<\/DialogDetails>/)?.[0] ?? '';
  assert.ok(!approveDetails.includes('id="approve-amount"'));
  assert.ok(!approveDetails.includes('id="reject-received"'));
});

/* ───────── ۳: پرداخت بیعانه با کیف پول ───────── */

test('P1249-F06: مرحلهٔ بیعانه هم مثل تسویه کیف پول و پرداخت ترکیبی دارد', () => {
  assert.match(action, /project\.status === 'awaiting_deposit'/);
  assert.match(action, /const isWalletStage = paymentStage !== null/);
  // همان قانون خالص سرور برای هر دو مرحله.
  assert.match(action, /paymentDeclaration\(\{/);
  assert.ok(!action.includes('settlementDeclaration('), 'منطق مالی تکراری نمانده است');
  // سهم کیف پول در هر دو مرحله صریح به سرور می‌رود.
  assert.match(action, /walletAmount: walletShare/);
  assert.match(action, /\.\.\.\(isWalletStage \? \{ walletAmount: walletShare \} : \{\}\)/);
});

test('P1249-F07: مبلغ نقدی صفر در پوشش کامل کیف پول مانع ثبت نیست', () => {
  assert.match(action, /disabled=\{busy \|\| \(isWalletStage \? !declaration\.ok : !amount\)\}/);
  assert.match(action, /amount\.trim\(\) === ''/);
  // دکمهٔ صریح پرکردن کل مانده از کیف پول.
  assert.match(action, /پرداخت کل مانده از کیف پول/);
  assert.match(action, /setWalletAmount\(String\(walletCap\)\)/);
});

test('P1249-F08: عنوان و متن‌ها با مرحله تغییر می‌کنند، نه با کد تکراری', () => {
  assert.match(action, /paymentStage === 'deposit'/);
  assert.match(action, /'اعلام واریز بیعانه'/);
  assert.match(action, /'اعلام تسویه'/);
  assert.match(action, /'ماندهٔ بیعانه'/);
  assert.match(action, /'ماندهٔ قابل تسویه'/);
});

test('P1249-F09: قانون خالص پرداخت برای هر دو مرحله یکسان است', () => {
  assert.equal(paymentDeclaration, settlementDeclaration, 'همان تابع مشترک');
  const result = paymentDeclaration({
    remaining: 200_000,
    walletAvailable: 500_000,
    requestedWallet: 80_000,
    declaredCash: 120_000,
  });
  assert.equal(result.ok, true);
  assert.equal(result.walletSpend, 80_000);
  assert.equal(result.cashAmount, 120_000);
  assert.equal(result.total, 200_000);
  assert.equal(result.surplus, 0);
  assert.equal(result.shortfall, 0);

  // پرداخت کامل از کیف پول: نقد صفر مجاز است.
  const walletOnly = paymentDeclaration({
    remaining: 100_000,
    walletAvailable: 100_000,
    requestedWallet: 100_000,
    declaredCash: 0,
  });
  assert.equal(walletOnly.ok, true);
  assert.equal(walletOnly.cashAmount, 0);
});

/* ───────── ۴: پنجرهٔ مدیر ───────── */

test('P1249-F10: پنجرهٔ مدیر همان پوسته و تفکیک نقد/کیف پول را حفظ می‌کند', () => {
  assert.match(approve, /مبلغ کل اعلام‌شده/);
  assert.match(approve, /مبلغ واریز نقدی ادعاشده/);
  assert.match(approve, /سهم کیف پول سفارش‌دهنده/);
  assert.match(approve, /const declaredTotal = declaredCash \+ walletShare;/);
  assert.match(approve, /<FinancialDialog/);
  // دکمهٔ «عدم تأیید» همچنان پنل مستقل باز می‌کند.
  assert.match(approve, /setDecision\('reject'\)/);
});
