/**
 * فاز ۱۲٫۵۱ (تکمیلی) — کلید idempotency پایدار در پنجرهٔ اقدام مالی.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(path.join(root, 'src', relative), 'utf8');
const dialog = read('components/projects/ProjectActionDialog.tsx');

test('P1252-F01: پنجره یک کلید پایدار برای هر تلاش نگه می‌دارد', () => {
  assert.match(dialog, /const submitNonce = useRef<string \| null>\(null\)/);
  assert.match(dialog, /if \(!submitNonce\.current\) submitNonce\.current = createNonce\(\);/);
  assert.match(dialog, /const clientNonce = submitNonce\.current;/);
  // پس از موفقیت، کلید آزاد می‌شود تا پنجرهٔ بعدی کلید تازه بگیرد.
  assert.match(dialog, /submitNonce\.current = null;/);
});

test('P1252-F02: هر دو مسیر پرداخت کلید را می‌فرستند', () => {
  // بدنهٔ پایه همهٔ اقدام‌ها کلید را دارد (شامل pay_from_wallet).
  assert.match(dialog, /let body: Record<string, unknown> = \{ amount: checked\.value, clientNonce \};/);
  // اعلام پرداخت هم همان کلید را می‌فرستد، نه یک کلید تازه در هر کلیک.
  const nonceSends = dialog.match(/^\s*clientNonce,\s*$/gm) ?? [];
  assert.ok(nonceSends.length >= 1, 'بدنهٔ اعلام پرداخت هم کلید را می‌فرستد');
  assert.ok(!dialog.includes('clientNonce: createNonce()'), 'کلید در هر کلیک بازتولید نشود');
});
