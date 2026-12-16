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

test('calculator keeps the last valid quote and protects request order', () => {
  const source = read('src/app/pricing/PricingCalculator.tsx');
  assert.ok(source.includes('AbortController'));
  assert.ok(source.includes('requestRef.current !== ticket'));
  assert.ok(source.includes('setStale(true)'));
  assert.ok(!source.includes('setResult(null)'), 'previous valid amount must stay mounted');
  assert.ok(source.includes('setQuoteError(null)'));
  assert.ok(source.includes('handoffLockRef'));
  assert.ok(source.includes('aria-busy'));
});

test('calculator caps source pages at 2000 in UI, handoff and order form', () => {
  const calc = read('src/app/pricing/PricingCalculator.tsx');
  assert.ok(calc.includes('const MAX_PAGES = 2000;'));
  assert.ok(calc.includes('تعداد صفحه باید عددی بین ۱ تا ۲٬۰۰۰ باشد'));
  assert.ok(calc.includes('<span>۱</span><span>۲٬۰۰۰</span>'));
  const handoff = read('src/lib/pricing/handoff.mjs');
  assert.ok(handoff.includes('const MAX_PAGES = 2000;'));
  assert.equal(read('src/lib/tizpa/core.mjs').includes('maxPages: 2000,'), true);
  assert.equal(read('src/lib/projects/core.mjs').includes('MAX_SOURCE_PAGES = 2000'), true);
});

test('calculator implements glow, continuous counter and reduced-motion fallbacks', () => {
  const source = read('src/app/pricing/PricingCalculator.tsx');
  assert.ok(source.includes('<AnimatedMoney value={result.estimateAmount}'));
  assert.ok(source.includes('pc-summary__update-flash'));
  const money = read('src/components/ui/AnimatedMoney.tsx');
  assert.ok(money.includes('const MIN_MS = 500;'));
  assert.ok(money.includes('const MAX_MS = 800;'));
  assert.ok(money.includes('easeInOutCubic'));
  assert.ok(money.includes('pc-money--appear'));
  const css = read('src/styles/public.css');
  assert.ok(css.includes('@keyframes pc-glow-breathe'));
  assert.ok(css.includes('@keyframes pc-update-flash'));
  assert.ok(css.includes('@keyframes pc-section-enter'));
  assert.ok(css.includes('.pc-language-card[data-selected='));
  assert.ok(css.includes('@container (max-width: 760px)'));
});

test('calculator has responsive layouts and reduced-motion safeguards', () => {
  const css = read('src/styles/public.css');
  assert.ok(css.includes('.pc-layout'));
  assert.ok(css.includes('@media (max-width: 1120px)'));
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
