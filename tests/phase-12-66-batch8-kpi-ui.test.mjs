/**
 * Batch 8 / زیرفاز ۲۲ — آزمون‌های ساختاری پنل KPIهای عملیاتی غیرمالی.
 * ⚠️ هیچ محاسبهٔ مالی یا KPI وابسته به D1 نباید در کلاینت یا قرارداد باشد.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

const api = read('src/lib/admin/api.ts');
const panel = read('src/components/admin/AdminPanels.tsx');

test('B8-KPIUI-01: کلاینت API مسیر و قرارداد KPI غیرمالی را دارد', () => {
  assert.match(api, /export interface OperationsKpis \{/);
  assert.match(api, /activeCustomers: number;/);
  assert.match(api, /awaitingReviewOrders: number;/);
  assert.match(api, /notifications30d: number;/);
  assert.match(api, /reminders24h: \{ sent: number; failed: number; queued: number \};/);
  assert.match(api, /files30d: number;/);
  assert.match(api, /operationsKpis\(\): Promise<OperationsKpis>/);
  assert.match(api, /operationsKpis: \(\) => request\('\/admin\/dashboard\/operations'\)/);
});

test('B8-KPIUI-02: قرارداد KPI هیچ فیلد مالی وابسته به D1 ندارد', () => {
  const start = api.indexOf('export interface OperationsKpis');
  const end = api.indexOf('}', start);
  const contract = api.slice(start, end);
  for (const forbidden of ['revenue', 'gross', 'effective', 'surplus', 'wallet', 'escrow', 'ledger']) {
    assert.equal(contract.includes(forbidden), false, `«${forbidden}» نباید در قرارداد KPI غیرمالی باشد`);
  }
});

test('B8-KPIUI-03: داشبورد مدیر KPIها را سرورمحور و با آیکن معنایی نمایش می‌دهد', () => {
  assert.match(panel, /api\.operationsKpis\(\)\.catch\(\(\) => null\)/);
  assert.match(panel, /setOperations\(ops\)/);
  assert.match(panel, /import \{ StatCard \} from '@\/components\/ui\/StatCard'/);

  const start = panel.indexOf('title="شاخص‌های عملیاتی (غیرمالی)"');
  assert.ok(start > 0, 'کارت شاخص‌های عملیاتی پیدا نشد');
  const end = panel.indexOf('title="صف‌های کاری"', start);
  assert.ok(end > start, 'پایان کارت شاخص‌های عملیاتی پیدا نشد');
  const block = panel.slice(start, end);

  for (const key of [
    'users.customer',
    'status.awaitingReview',
    'notifications.alert',
    'finance.reminder',
    'files.document',
  ]) {
    assert.ok(block.includes(`semantic="${key}"`), `آیکن معنایی ${key} در کارت نیست`);
  }
  assert.match(block, /operations\.activeCustomers\.toLocaleString\('fa-IR'\)/);
  assert.match(block, /operations\.reminders24h\.failed\.toLocaleString\('fa-IR'\)/);
  assert.match(block, /<EmptyState/);
  assert.match(block, /<Skeleton/);

  // هیچ فیلد مالی وابسته به D1 و هیچ محاسبهٔ مالی در کلاینت نباشد.
  for (const forbidden of ['revenueTotal', 'gross', 'effective', 'surplus', 'ledger_entries', 'payment_allocations']) {
    assert.equal(block.includes(forbidden), false, `«${forbidden}» نباید در کارت غیرمالی باشد`);
  }
  assert.equal(/reduce\(|Math\.round\(|Number\(/.test(block), false, 'محاسبهٔ عددی در کلاینت مجاز نیست');
});

test('B8-KPIUI-04: خطای دریافت KPIهای عملیاتی داشبورد را از کار نمی‌اندازد', () => {
  assert.match(panel, /api\.operationsKpis\(\)\.catch\(\(\) => null\)/);
  assert.match(panel, /!operations \?/);
  assert.match(panel, /شاخص‌های عملیاتی در دسترس نیست/);
});
