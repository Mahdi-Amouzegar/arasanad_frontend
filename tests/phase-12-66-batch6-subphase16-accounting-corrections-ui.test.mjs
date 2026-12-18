/**
 * فاز ۱۲٫۶۶ — بستهٔ ۶ / زیرفاز ۱۶: نگهبان رابط کاربری «اصلاح حسابداری پس از تسویه».
 *
 * ⚠️ این تست فقط قرارداد منبع را قفل می‌کند؛ جای UAT مرورگری را نمی‌گیرد.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(path.join(root, 'src', relative), 'utf8');

const panel = read('components/finance/AccountingCorrectionPanel.tsx');
/** فقط کد بدون توضیحات؛ توضیحات قرارداد را نام می‌برند ولی کد نباید آن را بسازد. */
const panelCode = panel.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const api = read('lib/finance/api.ts');
const detail = read('components/projects/ProjectDetail.tsx');

test('P1266-S16UI01: کارت اصلاح حسابداری از مسیرهای سرور استفاده می‌کند', () => {
  assert.match(panel, /createFinanceApi\(/);
  assert.match(panel, /api\.accountingCorrections\(projectId\)/);
  assert.match(panel, /api\.correctAccounting\(projectId, input\)/);
  assert.match(api, /accountingCorrections\(projectId: string\): Promise<AccountingCorrectionHistory>/);
  assert.match(api, /correctAccounting\(projectId: string, input: AccountingCorrectionInput\)/);
  assert.match(api, /\/projects\/\$\{encodeURIComponent\(projectId\)\}\/accounting-corrections/);
  // مسیر ثبت با متد POST و بدنهٔ ورودی کاربر.
  assert.match(api, /correctAccounting\(projectId, input\) \{\s*return request\(`\/projects\/\$\{encodeURIComponent\(projectId\)\}\/accounting-corrections`, \{\s*method: 'POST',\s*body: input,/);
});

test('P1266-S16UI02: فرانت هیچ محاسبهٔ مالی موازی انجام نمی‌دهد و فقط مبلغ/دلیل/کلید را می‌فرستد', () => {
  // ورودی فقط سه فیلد دارد؛ جهت، مبلغ اختلاف، بدهی و اثر کیف پول را سرور تعیین می‌کند.
  assert.match(panelCode, /afterAmount: amountValue,/);
  assert.match(panelCode, /reason: reason\.trim\(\),/);
  assert.match(panelCode, /clientNonce: nonceRef\.current,/);
  assert.doesNotMatch(panelCode, /direction\s*[:=]/);
  assert.doesNotMatch(panelCode, /arDelta\s*[:=]/);
  assert.doesNotMatch(panelCode, /walletDelta\s*[:=]/);
  assert.doesNotMatch(panelCode, /customer_credit/);
  // تنها تبدیل مجاز: جداکردن رقم‌ها از ورودی کاربر.
  assert.match(panelCode, /replace\(\/\[\^\\d\]\/g, ''\)/);
});

test('P1266-S16UI03: دلیل اجباری است و دکمه تا آماده‌نشدن غیرفعال می‌ماند', () => {
  assert.match(panel, /reason\.trim\(\)\.length >= 3/);
  assert.match(panel, /amountValue !== null/);
  assert.match(panel, /disabled=\{!canSubmit\}/);
  assert.match(panel, /required/);
  assert.match(panel, /حسابرسی/);
});

test('P1266-S16UI04: فرم فقط برای مدیر رندر می‌شود و کلید یکتای تلاش مدیریت می‌شود', () => {
  assert.match(panel, /canCorrect \? \(/);
  assert.match(panel, /if \(!nonceRef\.current\) nonceRef\.current = createNonce\(\)/);
  assert.match(panel, /nonceRef\.current = null;/);
  assert.match(detail, /<AccountingCorrectionPanel/);
  assert.match(detail, /canCorrect=\{isAdmin && !isCancelled\}/);
});

test('P1266-S16UI05: تاریخچه شمسی و بدون دلیل/هویت برای مشتری رندر می‌شود', () => {
  assert.match(panel, /aria-label="تاریخچهٔ اصلاح حسابداری"/);
  assert.match(panel, /<JalaliDate value=\{row\.createdAt\}/);
  // شرطی بودن فیلدهای مدیر: اگر سرور نفرستد، رندر نمی‌شوند.
  assert.match(panel, /row\.reason \?/);
  assert.match(panel, /row\.actor \?/);
  assert.match(panel, /row\.arDelta !== undefined \?/);
  assert.match(panel, /row\.walletDelta !== undefined \?/);
  assert.match(panel, /اصلاح حسابداری ثبت نشده است/);
});

test('P1266-S16UI06: کارت در صفحهٔ سفارش سوار شده و پس از اصلاح داده را تازه می‌کند', () => {
  assert.match(detail, /<AccountingCorrectionPanel[\s\S]*?projectId=\{project\.id\}[\s\S]*?onChanged=\{\(\) => \{ void load\(\); \}\}/);
});
