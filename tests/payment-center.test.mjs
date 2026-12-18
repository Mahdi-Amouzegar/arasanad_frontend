/**
 * فاز ۱۰٫۵ — تست هسته‌ی مرکز پرداخت در فرانت‌اند.
 * هیچ شبکه و هیچ DOMای لازم نیست؛ فقط قرارداد ماتریس و لینک‌های عمیق.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PAYMENT_MATRIX,
  PURPOSE_LABELS,
  RAIL_LABELS,
  orderPaymentHref,
  parsePaymentQuery,
  railEnabled,
  MANUAL_REFERENCE_NOTICE,
  referenceNotice,
  resultStateFromStatus,
  RESULT_LABELS,
} from '../src/lib/finance/payment-center.mjs';

test('P105-F01: مرکز پرداخت سه مقصد و دو ریل را پوشش می‌دهد', () => {
  assert.equal(PAYMENT_MATRIX.length, 6);
  assert.equal(PURPOSE_LABELS.wallet_topup, 'شارژ کیف پول مجازی');
  assert.equal(RAIL_LABELS.manual, 'واریز دستی / اعلام واریز');
  assert.ok(PAYMENT_MATRIX.some((item) => item.purpose === 'order_final' && item.rail === 'online'));
});

test('P105-F02: لینک‌های عمیق wallet و order به درستی تجزیه می‌شوند', () => {
  assert.deepEqual(parsePaymentQuery('?purpose=wallet'), {
    purpose: 'wallet_topup', projectId: null, stage: null,
  });
  assert.deepEqual(parsePaymentQuery('?purpose=order&projectId=p1&stage=final'), {
    purpose: 'order_final', projectId: 'p1', stage: 'final',
  });
  assert.deepEqual(parsePaymentQuery('?purpose=order&projectId=p1'), {
    purpose: 'order_deposit', projectId: 'p1', stage: null,
  });
  assert.equal(parsePaymentQuery('').purpose, null);
});

test('P1239-F01: سازندهٔ پرداخت سفارش همان مسیر موجود را با projectId پویا می\u200cسازد', () => {
  assert.equal(
    orderPaymentHref('p-1239', 'deposit'),
    '/panel/pay/?purpose=order&projectId=p-1239&stage=deposit',
  );
  assert.equal(
    orderPaymentHref('p-1239', 'final'),
    '/panel/pay/?purpose=order&projectId=p-1239&stage=final',
  );
  const deepLink = orderPaymentHref('پروژه/۱۲۳۹');
  assert.deepEqual(
    parsePaymentQuery(new URL(deepLink, 'https://arasanad.local').search),
    { purpose: 'order_deposit', projectId: 'پروژه/۱۲۳۹', stage: 'deposit' },
  );
  assert.match(orderPaymentHref('p 1'), /projectId=p%201/);
});

test('P105-F03: ریل آنلاین خاموش دکمه بی‌اثر نمی‌شود', () => {
  assert.equal(railEnabled('manual', false), true);
  assert.equal(railEnabled('online', false), false);
  assert.equal(railEnabled('online', true), true);
});

test('P105-F04: سه حالت نتیجه از وضعیت سرور مشتق می‌شوند', () => {
  assert.equal(resultStateFromStatus('approved'), 'success');
  assert.equal(resultStateFromStatus('pending'), 'pending');
  assert.equal(resultStateFromStatus('failed'), 'failed');
  assert.equal(resultStateFromStatus('rejected'), 'failed');
  assert.equal(RESULT_LABELS.pending, 'در انتظار تأیید مدیر');
});


test('P1266-A4-F01: پیام مرجع فقط از ریل ذخیره‌شده و مهلت سرور مشتق می‌شود', () => {
  const expiry = '2026-12-17T13:00:00.000Z';
  const manual = referenceNotice('manual', expiry);
  assert.deepEqual(manual, { kind: 'manual', text: MANUAL_REFERENCE_NOTICE, expiresAt: null });
  assert.equal(manual.text, 'پرداخت از طریق واریز دستی است؛ مهلتی برای بررسی وجود ندارد.');

  // intent قدیمی دستی که مهلتی هم ندارد، همان متن جایگزین را می‌گیرد.
  assert.equal(referenceNotice('manual', null).kind, 'manual');
  assert.equal(referenceNotice(null, expiry).kind, 'manual');

  const online = referenceNotice('online', expiry);
  assert.deepEqual(online, { kind: 'expiry', text: '', expiresAt: expiry });

  // intent آنلاین قدیمی بدون مهلت ذخیره‌شده، پیام مهلت دروغین نشان نمی‌دهد.
  assert.equal(referenceNotice('online', null).kind, 'none');
  assert.equal(referenceNotice('online', '').kind, 'none');
});
