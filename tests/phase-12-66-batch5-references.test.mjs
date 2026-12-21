/** نگهبان‌های قرارداد بستهٔ ۵ / زیرفاز ۱۴ — مراجع واریز (بدون مرورگر). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CUSTOMER_EXPIRED_LABEL,
  REFERENCE_STATES,
  REFERENCE_STATE_FILTERS,
  referencePurposeLabel,
  referenceStateLabel,
  referenceStateTone,
  referenceValidityLabel,
  customerReferenceStateLabel,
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
  assert.match(pages, /'\/admin\/payment-references': \{ title: 'شناسه\u200cهای پرداخت آراسند'/);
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

test('P1266-FE-S14-05: سه مفهوم پرداخت در رابط کاربری جدا نامگذاری شدند', () => {
  const center = read('src/components/finance/PaymentCenter.tsx');
  const panel = read('src/components/finance/PaymentReferencesPanel.tsx');
  const pages = read('src/lib/panel-pages.ts');
  const nav = read('src/lib/navigation.ts');
  const explanation = 'این شناسه توسط آراسند برای شناسایی درخواست پرداخت ایجاد شده و با شماره مرجع بانکی متفاوت است. نیازی به درج آن در توضیحات واریز بانکی نیست.';

  // عنوان ثابت شناسه داخلی آراسند.
  assert.match(center, /title="شناسه پرداخت آراسند"/);
  assert.match(center, /کپی شناسه پرداخت/);
  assert.match(panel, /title="پیگیری شناسه\u200cهای پرداخت آراسند"/);
  assert.match(panel, /<th scope="col">شناسه پرداخت آراسند<\/th>/);
  assert.match(pages, /title: 'شناسه\u200cهای پرداخت آراسند'/);
  assert.match(nav, /label: 'شناسه\u200cهای پرداخت آراسند'/);
  assert.ok(center.includes(explanation));
  assert.ok(panel.includes(explanation));

  // مرجع بانکی فقط جایی است که مقدار بانکی وارد/ذخیره می‌شود.
  assert.match(center, /title="مراجع بانکی ذخیره\u200cشده"/);
  assert.match(center, /aria-label="مرجع بانکی" placeholder="مرجع بانکی"/);
  assert.match(center, /مرجع بانکی ذخیره شد/);

  // کد سفارش دست‌نخورده است و هیچ عنوان قدیمی باقی نمانده است.
  assert.match(panel, /جستجو \(شناسه پرداخت آراسند، کد سفارش، کاربر\)/);
  assert.doesNotMatch(center, /title="مرجع واریز"/);
  assert.doesNotMatch(center, /کپی مرجع/);
  assert.doesNotMatch(panel, /title="جزئیات مرجع"/);
  assert.doesNotMatch(pages, /title: 'مراجع واریز'/);
  assert.doesNotMatch(nav, /label: 'مراجع واریز'/);
});


test('P1266-A4-F02: نمای مشتری و مدیر از هم جدا و سابقهٔ فیلتر حفظ است', () => {
  assert.equal(referenceStateLabel('expired'), 'منقضی');
  assert.equal(customerReferenceStateLabel('expired', 'manual'), CUSTOMER_EXPIRED_LABEL);
  assert.equal(customerReferenceStateLabel('expired', 'online'), 'منقضی');
  assert.equal(customerReferenceStateLabel('approved', 'manual'), 'تأیید‌شده');
  assert.ok(REFERENCE_STATE_FILTERS.some((item) => item.value === 'expired'));

  const center = read('src/components/finance/PaymentCenter.tsx');
  const panel = read('src/components/finance/PaymentReferencesPanel.tsx');
  assert.match(center, /referenceNotice\(intent\.rail, intent\.expiresAt\)/);
  const helper = read('src/lib/finance/payment-center.mjs');
  assert.match(helper, /پرداخت از طریق واریز دستی است؛ مهلتی برای بررسی وجود ندارد\./);
  assert.match(center, /notice\?\.kind === 'manual'/);
  assert.doesNotMatch(center, /اعتبار تا \{new Date\(intent\.expiresAt\)/);
  assert.match(panel, /audience="customer"/);
  assert.match(panel, /مهلت نمایشی فقط یک برچسب است/);
  // فیلترExpired و وضعیت سرور تغییر نکردهاند.
  assert.match(panel, /row\.referenceState/);
  assert.match(panel, /api\.adminPaymentReferences\(applied\)/);
});
