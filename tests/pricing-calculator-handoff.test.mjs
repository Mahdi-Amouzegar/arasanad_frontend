import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCalculatorOrderHref,
  buildLoginHref,
  deliveryPartsFromHours,
  parseCalculatorHandoff,
} from '../src/lib/pricing/handoff.mjs';

test('handoff keeps only real selections and never sends an amount', () => {
  const href = buildCalculatorOrderHref({
    typeId: 'table',
    languageId: 'fa',
    sourcePageCount: 12,
    deliveryHours: 48,
    urgent: false,
    estimateAmount: 999999,
  });
  assert.equal(href, '/panel/projects/new?type=table&language=fa&pages=12&hours=48');
  assert.ok(!href.includes('amount'));
  assert.ok(!href.includes('deposit'));
});

test('handoff encodes urgent and login return path safely', () => {
  const order = buildCalculatorOrderHref({
    typeId: 'simple-typing',
    languageId: 'mixed',
    sourcePageCount: 3,
    deliveryHours: 12,
    urgent: true,
  });
  assert.match(order, /urgent=1/);
  const login = buildLoginHref(order);
  assert.ok(login.startsWith('/login/?next='));
  assert.equal(decodeURIComponent(login.slice('/login/?next='.length)), order);
});

test('delivery conversion uses only order-form-valid units', () => {
  assert.deepEqual(deliveryPartsFromHours(12), { value: '12', unit: 'hour' });
  assert.deepEqual(deliveryPartsFromHours(48), { value: '2', unit: 'day' });
  assert.deepEqual(deliveryPartsFromHours(336), { value: '2', unit: 'week' });
  assert.equal(deliveryPartsFromHours(25), null);
  assert.equal(deliveryPartsFromHours(0), null);
  assert.equal(deliveryPartsFromHours(5000), null);
});

test('parse handoff rejects empty/invalid values and clamps nothing silently', () => {
  assert.equal(parseCalculatorHandoff(''), null);
  assert.deepEqual(parseCalculatorHandoff('?type=table&language=ar&pages=8&hours=24'), {
    typeId: 'table',
    languageId: 'ar',
    sourcePageCount: 8,
    deliveryHours: 24,
    urgent: false,
  });
  assert.equal(parseCalculatorHandoff('?pages=0&hours=99999'), null);
  assert.equal(parseCalculatorHandoff('?pages=0&hours=24').sourcePageCount, null);
  assert.equal(parseCalculatorHandoff('?pages=8&hours=99999').deliveryHours, null);
});

test('handoff enforces the 2000-page contract in both directions', () => {
  const atLimit = buildCalculatorOrderHref({
    typeId: 'table', languageId: 'fa', sourcePageCount: 2000, deliveryHours: 48,
  });
  assert.match(atLimit, /pages=2000/);
  const above = buildCalculatorOrderHref({
    typeId: 'table', languageId: 'fa', sourcePageCount: 2001, deliveryHours: 48,
  });
  assert.ok(!above.includes('pages=2001'));
  assert.match(above, /pages=10/);
  assert.equal(parseCalculatorHandoff('?pages=2000&hours=24').sourcePageCount, 2000);
  assert.equal(parseCalculatorHandoff('?pages=2001&hours=24').sourcePageCount, null);
});
