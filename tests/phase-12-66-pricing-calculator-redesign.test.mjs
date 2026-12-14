import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

test('calculator uses the real pricing catalog and server quote only', () => {
  const source = read('src/app/pricing/PricingCalculator.tsx');
  assert.ok(source.includes('getPricingCatalog('));
  assert.ok(source.includes('getPricingQuote('));
  assert.ok(source.includes('estimateAmount') && source.includes('depositAmount'));
  for (const forbidden of [
    'calculateEstimate',
    'calculateDeposit',
    'getPricingRules',
    'SERVICE_TYPES',
  ]) {
    assert.ok(!source.includes(forbidden), `local pricing logic remains: ${forbidden}`);
  }
});

test('calculator uses both real backgrounds and the transparent illustration', () => {
  const source = read('src/app/pricing/PricingCalculator.tsx');
  assert.ok(source.includes('calculator-page-bg.webp'));
  assert.ok(source.includes('summary-card-bg.webp'));
  assert.ok(source.includes('pricing-document-calculator-illustration-transparent.webp'));
  assert.ok(source.includes('pc-summary__art'));
  assert.ok(source.includes('width={700}') && source.includes('height={579}'));
  assert.ok(existsSync(path.join(
    ROOT,
    'public/images/pricing-calculator/pricing-document-calculator-illustration-transparent.webp',
  )));
});

test('calculator preserves all real selection dimensions and explicit order handoff', () => {
  const source = read('src/app/pricing/PricingCalculator.tsx');
  assert.ok(source.includes('activeTypes'));
  assert.ok(source.includes('activeLanguages'));
  assert.ok(source.includes('MAX_PAGES'));
  assert.ok(source.includes('deliveryMode'));
  assert.ok(source.includes('buildCalculatorOrderHref'));
  assert.ok(source.includes('buildLoginHref'));
  assert.ok(source.includes('ثبت سفارش'));
  assert.ok(!source.includes('createProject('));
  assert.ok(!source.includes('sessionStorage'));
});

test('calculator clears stale quote on input change and protects request order', () => {
  const source = read('src/app/pricing/PricingCalculator.tsx');
  assert.ok(source.includes('AbortController'));
  assert.ok(source.includes('requestRef.current !== ticket'));
  assert.ok(source.includes('setResult(null)'));
  assert.ok(source.includes('setQuoteError(null)'));
});

test('calculator has responsive layouts and reduced-motion safeguards', () => {
  const css = read('src/styles/public.css');
  assert.ok(css.includes('.pc-layout'));
  assert.ok(css.includes('@media (max-width: 1024px)'));
  assert.ok(css.includes('@media (max-width: 768px)'));
  assert.ok(css.includes('@media (max-width: 390px)'));
  assert.ok(css.includes('prefers-reduced-motion'));
  assert.ok(css.includes('.pc-summary__art'));
  assert.ok(css.includes('background-image:') && css.includes('var(--pc-summary-bg)'));
});

test('homepage mounts the calculator and keeps the public guest boundary', () => {
  const home = read('src/app/page.tsx');
  assert.ok(home.includes('<PricingCalculator'));
  assert.ok(!home.includes('createProject('));
  assert.ok(!home.includes('sessionStorage'));
  const form = read('src/components/projects/ProjectNewForm.tsx');
  assert.ok(form.includes('parseCalculatorHandoff'));
  assert.ok(form.includes('deliveryPartsFromHours'));
});
