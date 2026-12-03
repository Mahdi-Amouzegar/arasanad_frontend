/**
 * فاز ۱۲٫۵۳ — صفحهٔ گزارش‌های مالی مدیر و Drill-down.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (r) => readFileSync(path.join(root, 'src', r), 'utf8');
const panel = read('components/finance/AdminReportsPanel.tsx');
const page = read('app/admin/[[...slug]]/page.tsx');
const api = read('lib/finance/api.ts');
const nav = read('lib/navigation.ts');

test('P1253-RP01: سه نمای Drill-down وجود دارد', () => {
  assert.match(panel, /name: 'customers'/);
  assert.match(panel, /name: 'customer'/);
  assert.match(panel, /name: 'ledger'/);
  assert.match(panel, /reportCustomers\(\)/);
  assert.match(panel, /reportCustomer\(view\.id\)/);
  assert.match(panel, /reportLedger\(view\.id\)/);
});

test('P1253-RP02: محاسبهٔ مالی در فرانت انجام نمی‌شود', () => {
  // هیچ جمع/تفریق مالی روی اعداد سرور وجود ندارد.
  assert.ok(!panel.includes('effectivePaid -'), 'تفریق دستی مجاز نیست');
  assert.ok(!panel.includes('orderValue -'), 'محاسبهٔ مانده در فرانت مجاز نیست');
  assert.match(panel, /همهٔ اعداد از/);
});

test('P1253-RP03: کیفیت داده و ماندهٔ نامعلوم نمایش داده می‌شود', () => {
  assert.match(panel, /dataQuality !== 'verified'/);
  assert.match(panel, /remainingAfter < 0 \? '—'/);
});

test('P1253-RP04: مسیر و منو ثبت شده و کلاینت API کامل است', () => {
  assert.match(page, /href === '\/admin\/reports'/);
  assert.match(nav, /href: '\/admin\/reports'/);
  assert.match(api, /reportCustomers\(\): Promise<ReportCustomerSummary\[\]>/);
  assert.match(api, /reportLedger\(projectId: string\): Promise<ReportLedger>/);
});
