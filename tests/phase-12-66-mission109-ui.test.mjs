/**
 * مأموریت ۱۰۹ — نگهبان‌های رابط کاربری و قراردادهای مالی اصلاح‌شده.
 * فقط قرارداد منبع را قفل می‌کند؛ جای UAT مرورگری را نمی‌گیرد.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(path.join(root, 'src', relative), 'utf8');

const paymentCenter = read('components/finance/PaymentCenter.tsx');
const approveDialog = read('components/projects/ApprovePaymentDialog.tsx');
const api = read('lib/finance/api.ts');
const labels = read('lib/admin/labels.ts');
const reports = read('components/finance/AdminReportsPanel.tsx');
const glossary = read('components/finance/FinanceGlossary.tsx');

test('P1266-M109-UI01: سفارش awaiting_settlement در فهرست انتخاب سفارش مرکز پرداخت دیده می‌شود', () => {
  assert.match(paymentCenter, /project\.status === 'awaiting_deposit'[\s\S]*?project\.status === 'awaiting_final_payment'[\s\S]*?project\.status === 'awaiting_settlement'/);
  // انتخاب خودکار/دستی این وضعیت را مرحلهٔ «تسویه نهایی» می‌کند.
  assert.match(paymentCenter, /only\.status === 'awaiting_final_payment' \|\| only\.status === 'awaiting_settlement'[\s\S]*?'final'/);
  assert.match(paymentCenter, /next\?\.status === 'awaiting_final_payment' \|\| next\?\.status === 'awaiting_settlement'[\s\S]*?'final'/);
});

test('P1266-M109-UI02: تأیید مبلغ بیشتر از اعلام‌شده هشدار صریح و قابل‌دسترس نمایش می‌دهد', () => {
  assert.match(approveDialog, /approvedNow > declaredCash/);
  assert.match(approveDialog, /data-testid="approve-over-declared-warning"/);
  assert.match(approveDialog, /role="alert"/);
  assert.match(approveDialog, /هشدار: مبلغ تأیید‌شده/);
  assert.match(approveDialog, /مازاد تأیید‌شده طبق قواعد سرور/);
});

test('P1266-M109-UI03: درخواست رد پرداخت بدنهٔ صریح (receivedAmount) می‌فرستد نه بدنهٔ خالی', () => {
  assert.match(api, /rejectPayment\(\s*id: string,\s*input\?: \{ receivedAmount\?: number; note\?: string \},?\s*\): Promise<unknown>/s);
  assert.match(api, /receivedAmount = Math\.max\(0, Math\.floor\(Number\(input\?\.receivedAmount \?\? 0\) \|\| 0\)\)/);
  assert.match(api, /body: \{\s*receivedAmount,\s*\.\.\.\(note \? \{ note \} : \{\}\),\s*\}/s);
  // دیگر بدنهٔ خالی `{}` برای reject ارسال نمی‌شود.
  assert.doesNotMatch(api, /\/reject`,\s*\{\s*method: 'POST',\s*body: \{\},/);
});

test('P1266-M109-UI04: برچسب‌ها ناخالص/مؤثر و منبع درآمد دفترکل را از هم جدا می‌کنند', () => {
  assert.match(labels, /approvedTotal: 'مجموع واریزهای ناخالص تأیید‌شده'/);
  assert.match(labels, /revenueTotal: 'وجه تسویه‌شدهٔ امانی \(جزء معادلهٔ تراز\)'/);
  assert.match(reports, /پرداخت مؤثر/);
  assert.match(reports, /درآمد تحقق‌یافته \(دفترکل\)/);
  assert.match(reports, /ledger_entries\.account=revenue|account=revenue/);
  assert.match(glossary, /title: 'درآمد تحقق‌یافته \(دفترکل\)'/);
  assert.match(glossary, /ledger_entries\.account=revenue/);
});
