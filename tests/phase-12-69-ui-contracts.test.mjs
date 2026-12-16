import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

test('P1269-FE01: Hero demo keeps five rows, stable keys and reduced-motion animation', () => {
  const hero = read('src/components/public/HeroOrders.tsx');
  assert.ok(hero.includes('/site/hero-demo'));
  assert.ok(hero.includes('next.slice(0, 5)'));
  assert.ok(hero.includes('key={row.ref}'));
  assert.ok(hero.includes("data-fresh={fresh === row.ref ? 'true' : 'false'}"));
  assert.ok(!hero.includes('localStorage'), 'زمان‌بندی دمو نباید در مرورگر ذخیره/تولید شود');
  const css = read('src/styles/public.css');
  assert.ok(css.includes('.hero-mock__row[data-fresh=\'true\']'));
  const reduced = css.split('@media (prefers-reduced-motion: reduce)').slice(1).join('\n');
  assert.ok(reduced.includes('.hero-mock__row[data-fresh=\'true\']'));
});

test('P1269-FE02: dashboard shows نامشخص instead of deposit/zero when order value is unknown', () => {
  const api = read('src/lib/panel/api.ts');
  assert.ok(api.includes('numOrNull'));
  assert.ok(api.includes('amount: numOrNull(action.amount)'));
  assert.ok(api.includes('estimate: numOrNull(row.estimate)'));
  const dash = read('src/components/panel/CustomerDashboard.tsx');
  assert.ok(dash.includes('نامشخص'));
  assert.ok(dash.includes('action.amount === null'));
  assert.ok(dash.includes('project.estimate === null'));
});

test('P1269-FE03: finance report components handle nullable order value safely', () => {
  const admin = read('src/components/finance/AdminReportsPanel.tsx');
  const customer = read('src/components/finance/CustomerFinanceReport.tsx');
  for (const source of [admin, customer]) {
    assert.ok(source.includes('value: number | null'));
    assert.ok(source.includes('value === null ? \'نامشخص\''));
    assert.ok(source.includes('orderValue === null ? \'نامشخص\''));
    assert.ok(source.includes('openBalance === null ? \'نامشخص\''));
    assert.ok(source.includes('remainingAfter === null'));
  }
  const types = read('src/lib/finance/api.ts');
  assert.ok(types.includes('orderValue: number | null'));
  assert.ok(types.includes('openBalance: number | null'));
  assert.ok(types.includes('remainingAfter: number | null'));
});
