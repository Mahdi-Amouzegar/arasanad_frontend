/**
 * فاز ۱۲٫۶۶ بستهٔ ۷ — نگهبان‌های قرارداد UI برای زیرفازهای ۱۷ و ۱۸.
 * این تست‌ها فقط قرارداد منبع را قفل می‌کنند؛ جای UAT مرورگری را نمی‌گیرند.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(path.join(root, 'src', relative), 'utf8');

test('P1266-B7-UI01: تب سوم تسویه مانده حساب در مرکز پرداخت و بدون انتخاب سفارش', () => {
  const center = read('components/finance/PaymentCenter.tsx');
  const panel = read('components/finance/CreditSettlementPanel.tsx');
  assert.match(center, /CreditSettlementPanel/);
  assert.match(center, /تسویه مانده حساب/);
  assert.match(center, /tab === 'settlement'/);
  assert.match(center, /\/credit\/me\/settlement/);
  assert.match(panel, /\/credit\/me\/settlement\/payments/);
  // مبلغ دلخواه: هیچ محدودیتی آن را به پرداخت کامل تبدیل نمی‌کند
  assert.match(panel, /AmountInput id="cs-cash"/);
  assert.match(panel, /AmountInput id="cs-wallet"/);
  assert.match(panel, /کمتر، مساوی یا بیشتر از بدهی/);
  // کیف پول صریح و پیش‌فرض صفر
  assert.match(panel, /useState\('0'\)/);
  assert.match(panel, /کسر خودکار از کیف پول انجام نمی‌شود/);
  // تفکیک بدهی و کیف پول
  assert.match(panel, /بدهی شما <Money value=\{debt\} \/> است/);
  assert.match(panel, /موجودی کیف پول شما <Money value=\{walletAvailable\} \/> است/);
  // بدون سبد انتخاب سفارش
  assert.doesNotMatch(panel, /paymentDeclaration|selectedInvoice|سبد پرداخت/);
  // گزارش دوره‌ای و دوره‌های قبلی در دسترس است
  assert.match(panel, /SettlementReportPanel/);
});

test('P1266-B7-UI02: گزارش از آخرین تسویه با دکمه‌های غیرفعال در مرز دوره‌ها', () => {
  const panel = read('components/finance/SettlementReportPanel.tsx');
  assert.match(panel, /disabled=\{!report\.canPrev\}/);
  assert.match(panel, /disabled=\{!report\.canNext\}/);
  assert.match(panel, /دوره تسویه قبلی/);
  assert.match(panel, /دوره تسویه بعدی/);
  assert.match(panel, /از آخرین تسویه/);
  assert.match(panel, /این گزارش فقط سفارش‌های اعتباری را نشان می‌دهد/);
  // واحد مبالغ از Money و تنظیم مدیر می‌آید
  assert.match(panel, /<Money value=/);
  assert.doesNotMatch(panel, /تومان/);
});

test('P1266-B7-UI03: دکمه پرداخت بدهی سفارش نقدی اصلاح‌شده فقط با بدهی مثبت و قابل پرداخت', () => {
  const panel = read('components/finance/OrderOutstandingPanel.tsx');
  const detail = read('components/projects/ProjectDetail.tsx');
  assert.match(detail, /OrderOutstandingPanel/);
  assert.match(panel, /\/outstanding-balance/);
  assert.match(panel, /\/outstanding-payments/);
  assert.match(panel, /info\.paymentMode === 'credit'\) return null/);
  assert.match(panel, /info\.outstanding <= 0 && !info\.pendingRequest/);
  assert.match(panel, /canAct && info\.canPay/);
  assert.match(panel, /پرداخت بدهی این سفارش/);
  assert.match(panel, /با بدهی یا سفارش دیگری ادغام نمی‌شود/);
  // نباید به تب تسویه اعتباری متصل شود
  assert.doesNotMatch(panel, /\/panel\/pay/);
});

test('P1266-B7-UI04: پنل مدیر یادآوری مانده حساب — پیش‌نمایش، تأیید، کانال و سابقه', () => {
  const panel = read('components/finance/AdminBalanceRemindersPanel.tsx');
  assert.match(panel, /\/admin\/balance-reminders\/customers/);
  assert.match(panel, /\/admin\/balance-reminders\/\$\{encodeURIComponent\(customerId\)\}\/preview/);
  assert.match(panel, /\/admin\/balance-reminders\/\$\{encodeURIComponent\(preview\.customer\.id\)\}\/send/);
  assert.match(panel, /confirm: true/);
  assert.match(panel, /channel/);
  assert.match(panel, /inapp/);
  assert.match(panel, /telegram/);
  assert.match(panel, /history\?customerId=/);
  assert.match(panel, /مانده بدهی \(محاسبهٔ سرور\)/);
  // مبلغ بدهی ورودی دستی ندارد
  assert.doesNotMatch(panel, /id="[^"]*debt/i);
  assert.doesNotMatch(panel, /<AmountInput/);
  assert.match(panel, /\/admin\/notification-policy/);
});

test('P1266-B7-UI05: مسیرهای مدیر و ناوبری بدون منوی تکراری', () => {
  const nav = read('lib/navigation.ts');
  const pages = read('lib/panel-pages.ts');
  const admin = read('app/admin/[[...slug]]/page.tsx');
  assert.match(nav, /href: '\/admin\/ledger'/);
  assert.match(nav, /href: '\/admin\/balance-reminders'/);
  assert.match(pages, /'\/admin\/ledger'/);
  assert.match(pages, /'\/admin\/balance-reminders'/);
  assert.match(admin, /AdminLedgerReportsPanel/);
  assert.match(admin, /AdminBalanceRemindersPanel/);
  // عنوان‌های یکتا و بدون عبارت قدیمی «مشتری» در فایل‌های ناوبری/صفحات
  assert.doesNotMatch(nav, /مشتری/);
  assert.doesNotMatch(pages, /مشتری/);
});

test('P1266-B7-UI06: گزارش‌های پنج‌گانه و اسناد افتتاحیه در پنل مدیر و خروجی سرورساز', () => {
  const panel = read('components/finance/AdminLedgerReportsPanel.tsx');
  assert.match(panel, /\/admin\/reports\/balances/);
  assert.match(panel, /\/admin\/reports\/orders\//);
  assert.match(panel, /\/admin\/reports\/payments/);
  assert.match(panel, /\/admin\/reports\/opening-balances/);
  assert.match(panel, /AccountLedgerPanel adminCustomerId/);
  assert.match(panel, /SettlementReportPanel adminCustomerId/);
  assert.match(panel, /\/admin\/opening-balances/);
  assert.match(panel, /\/correct/);
  assert.match(panel, /downloadAuthorizedReport/);
  assert.match(panel, /format=\$\{format\}/);
  // سند افتتاحیه قابل حذف/ویرایش نیست: هیچ دکمه حذف/ویرایش برای آن وجود ندارد
  assert.doesNotMatch(panel, /method: 'DELETE'/);
  assert.doesNotMatch(panel, /opening-balances\/\$\{[^}]+\}`,\s*\{\s*method: 'PATCH'/);
});

test('P1266-B7-UI07: خروجی‌ها فقط با توکن و از Backend دریافت می‌شوند و مبلغ محلی محاسبه نمی‌شود', () => {
  const download = read('lib/reports/download.ts');
  assert.match(download, /Authorization: `Bearer \$\{token\}`/);
  assert.match(download, /DEFAULT_API_BASE_URL/);
  const ledger = read('components/finance/AccountLedgerPanel.tsx');
  assert.match(ledger, /exportReport\('csv'\)/);
  assert.match(ledger, /exportReport\('xlsx'\)/);
  assert.match(ledger, /\/reports\/me\/account-ledger/);
  assert.match(ledger, /\/admin\/reports\/account-ledger\//);
  // مشتری نمی‌تواند customerId دلخواه به مسیر خودش بدهد
  assert.doesNotMatch(ledger, /customerId=/);
});
