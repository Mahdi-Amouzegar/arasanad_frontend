/**
 * فاز ۱۲٫۵۱ — نمایش وضعیت اثبات‌شدهٔ تراز مالی در پنل مدیر.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(path.join(root, 'src', relative), 'utf8');
const panels = read('components/finance/FinancePanels.tsx');
const api = read('lib/finance/api.ts');
const css = read('styles/activities.css');

test('P1251-F01: نوع تطبیق، verdict و خلاصهٔ ممیزی را اعلام می‌کند', () => {
  assert.match(api, /verdict\?: 'balanced' \| 'imbalanced' \| 'unverified'/);
  assert.match(api, /export interface ReconciliationAuditSummary/);
  assert.match(api, /imbalancedProjects: number/);
  assert.match(api, /unverifiedProjects: number/);
});

test('P1251-F02: پنل مدیر وضعیت را با برچسب و رنگ نشان می‌دهد', () => {
  assert.match(panels, /function verdictLabel\(/);
  assert.match(panels, /function verdictTone\(/);
  assert.match(panels, /تراز اثبات‌شده/);
  assert.match(panels, /ناسازگاری مالی — نیازمند بررسی/);
  assert.match(panels, /اثبات‌نشده — دادهٔ تاریخی یا ناقص/);
  assert.match(panels, /className=\{`fin-verdict fin-verdict--\$\{verdictTone\(view\.verdict\)\}`\}/);
  assert.match(panels, /view\.audit\.legacyProjects/);
});

test('P1251-F03: سبز بودن فقط برای balanced است', () => {
  assert.match(panels, /if \(verdict === 'balanced'\) return 'ok';/);
  assert.match(panels, /if \(verdict === 'imbalanced'\) return 'bad';/);
  assert.match(css, /\.fin-verdict--ok \{/);
  assert.match(css, /\.fin-verdict--warn \{/);
  assert.match(css, /\.fin-verdict--bad \{/);
});
