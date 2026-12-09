/** نگهبان‌های قرارداد بستهٔ ۵ / زیرفاز ۱۴ — مراجع واریز (بدون مرورگر). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REFERENCE_STATES,
  referencePurposeLabel,
  referenceStateLabel,
  referenceStateTone,
  referenceValidityLabel,
} from '../src/lib/finance/reference-status.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

test('P1266-FE-S14-01: کلاینت مالی سه مسیر مرجع را با فیلتر سمت سرور صدا می‌زند', () => {
  const api = read('src/lib/finance/api.ts');
  assert.match(api, /myPaymentReferences\(query\?: PaymentReferenceQuery\)/);
  assert.match(api, /adminPaymentReferences\(query\?: PaymentReferenceQuery\)/);
  assert.match(api, /adminPaymentReference\(id: string\)/);
  assert.match(api, /`\/payments\/me\$\{referenceQuerySuffix\(query\)\}`/);
  assert.match(api, /`\/admin\/payment-references\$\{referenceQuerySuffix\(query\)\}`/);
  // هیچ محاسبهٔ مالی/زمانی سمت کلاینت برای وضعیت مرجع وجود ندارد.
  assert.doesNotMatch(api, /referenceState:\s*\(?\s*\(/);
  assert.match(api, /referenceState: PaymentReferenceState/);
});

test('P1266-FE-S14-02: صفحهٔ مدیر، ناوبری و عنوان در پنل ثبت شده‌اند', () => {
  const page = read('src/app/admin/[[...slug]]/page.tsx');
  assert.match(page, /AdminPaymentReferencesPanel/);
  assert.match(page, /href === '\/admin\/payment-references'/);

  const nav = read('src/lib/navigation.ts');
  assert.match(nav, /href: '\/admin\/payment-references'/);

  const pages = read('src/lib/panel-pages.ts');
  assert.match(pages, /'\/admin\/payment-references': \{ title: 'مراجع واریز'/);
});

test('P1266-FE-S14-03: فهرست مشتری در مرکز پرداخت و بدون محاسبهٔ محلی', () => {
  const center = read('src/components/finance/PaymentCenter.tsx');
  assert.match(center, /<MyPaymentReferences \/>/);

  const panel = read('src/components/finance/PaymentReferencesPanel.tsx');
  // وضعیت فقط از سرور خوانده می‌شود.
  assert.match(panel, /row\.referenceState/);
  assert.doesNotMatch(panel, /Date\.parse|new Date\(/);
  // جمع‌بندی از سرور می‌آید، نه از جمع ردیف‌های صفحه.
  assert.match(panel, /summary\.declaredTotal/);
  assert.match(panel, /summary\.approvedTotal/);
  // فیلترها به سرور می‌روند.
  assert.match(panel, /api\.adminPaymentReferences\(applied\)/);
});

test('P1266-FE-S14-04: نگاشت وضعیت مرجع کامل و امن است', () => {
  assert.deepEqual([...REFERENCE_STATES], ['open', 'expired', 'approved', 'rejected', 'failed']);
  assert.equal(referenceStateLabel('expired'), 'منقضی');
  assert.equal(referenceStateLabel('unknown'), 'نامشخص');
  assert.equal(referenceStateTone('approved'), 'success');
  assert.equal(referenceStateTone('unknown'), 'neutral');
  assert.equal(referencePurposeLabel('order_final'), 'تسویه نهایی');
  assert.equal(referencePurposeLabel('unknown'), 'نامشخص');
  assert.match(referenceValidityLabel('expired', true), /مهلت گذشته/);
  assert.match(referenceValidityLabel('open', true), /مهلت فعال/);
  assert.match(referenceValidityLabel('open', false), /بدون مهلت/);
});
