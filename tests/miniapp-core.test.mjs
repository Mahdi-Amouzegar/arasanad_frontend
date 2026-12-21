/**
 * Stage 10 / Subphase 19 — Mini App core helpers + static UI contracts.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseInitDataFromHash,
  resolveInitData,
  parseThemeFromHash,
  looksLikeInitData,
  formatPercentFa,
  buildAnalyticsQuery,
  barWidthPercent,
  clampPeriodIndex,
  metricLabel,
} from '../src/lib/miniapp/core.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(join(root, relative), 'utf8');

test('P1266-S10-FE01: parseInitDataFromHash فقط tgWebAppData را از Hash می‌خواند', () => {
  const initData = 'auth_date=1700000000&query_id=abc&user=%7B%22id%22%3A1%7D&hash=' + 'a'.repeat(64);
  const hash = `#tgWebAppData=${encodeURIComponent(initData)}&tgWebAppVersion=7.0&tgWebAppPlatform=ios`;
  assert.equal(parseInitDataFromHash(hash), initData);
  assert.equal(parseInitDataFromHash(''), null);
  assert.equal(parseInitDataFromHash('#tgWebAppVersion=7.0'), null);
  assert.equal(parseInitDataFromHash(null), null);
  // Query string is not accepted as an identity source.
  assert.equal(parseInitDataFromHash('?tgWebAppData=abc'), null);
});

test('P1266-S10-FE02: resolveInitData اولویت SDK سپس Hash', () => {
  const fromHash = parseInitDataFromHash(`#tgWebAppData=${encodeURIComponent('auth_date=1&user=x&hash=' + 'b'.repeat(64))}`);
  assert.ok(fromHash);
  assert.equal(resolveInitData('sdk-value', '#tgWebAppData=x'), 'sdk-value');
  assert.equal(resolveInitData('', `#tgWebAppData=${encodeURIComponent(fromHash)}`), fromHash);
  assert.equal(resolveInitData(undefined, ''), null);
});

test('P1266-S10-FE03: parseThemeFromHash فقط رنگ‌های امن hex را نگه می‌دارد', () => {
  const params = new URLSearchParams({
    tgWebAppThemeParams: JSON.stringify({
      bg_color: '#ffffff',
      text_color: '#172033',
      evil: 'javascript:alert(1)',
      short: '#fff',
    }),
  });
  const theme = parseThemeFromHash(`#${params.toString()}`);
  assert.deepEqual(theme, { bg_color: '#ffffff', text_color: '#172033' });
  assert.equal(parseThemeFromHash('#x=1'), null);
});

test('P1266-S10-FE04: looksLikeInitData ورودی نامعتبر را رد می‌کند', () => {
  assert.equal(looksLikeInitData(''), false);
  assert.equal(looksLikeInitData('auth_date=1&user=x'), false);
  assert.equal(looksLikeInitData(null), false);
  const valid = `auth_date=1700000000&user=${encodeURIComponent('{"id":1}')}&hash=${'a'.repeat(64)}`;
  assert.equal(looksLikeInitData(valid), true);
});

test('P1266-S10-FE05: کمکی‌های نمایش و نمودار', () => {
  assert.equal(formatPercentFa(12.34), '+۱۲٫۳٪');
  assert.equal(formatPercentFa(-4), '−۴٪');
  assert.equal(formatPercentFa(0), '۰٪');
  assert.equal(formatPercentFa(null), '—');
  assert.equal(metricLabel('payments'), 'پرداخت قطعی');
  assert.equal(metricLabel('unknown'), 'پرداخت قطعی');

  const query = buildAnalyticsQuery({ metric: 'orders', from: '2026-03-21', to: '2027-03-20', customerIds: ['a', 'b'] });
  assert.match(query, /metric=orders/);
  assert.match(query, /from=2026-03-21/);
  assert.match(query, /customerIds=a%2Cb/);

  assert.equal(barWidthPercent(0, 100), 0);
  assert.equal(barWidthPercent(50, 100), 50);
  assert.equal(barWidthPercent(500, 100), 100);
  assert.equal(barWidthPercent(1, 1000), 2);
  assert.equal(clampPeriodIndex(-3, 4), 0);
  assert.equal(clampPeriodIndex(9, 4), 3);
  assert.equal(clampPeriodIndex(2, 4), 2);
});

test('P1266-S10-FE06: صفحهٔ Mini App فقط‌خواندنی، بدون Storage و بدون وابستگی خارجی است', () => {
  const page = read('src/app/telegram/page.tsx');
  const app = read('src/components/miniapp/TelegramMiniApp.tsx');
  const css = read('src/styles/miniapp.css');

  assert.match(page, /robots: \{ index: false, follow: false \}/);
  assert.match(page, /TelegramMiniApp/);

  // Token lives in memory only — no browser persistent storage.
  assert.doesNotMatch(app, /localStorage|sessionStorage/);
  // No external Telegram SDK script or icon library.
  assert.doesNotMatch(app, /telegram-web-app\.js|cdn\.|unpkg|jsdelivr/);

  // Only read endpoints plus the session exchange and logout.
  const paths = [...app.matchAll(/request<[^>]+>\(\s*[`'"]([^`'"]+)/g)].map((m) => m[1]);
  assert.ok(paths.length > 0);
  for (const path of paths) {
    assert.ok(
      path.startsWith('/admin/reports') || path.startsWith('/admin/finance/overview'),
      `unexpected endpoint: ${path}`,
    );
  }
  assert.match(app, /'\/telegram\/miniapp\/session'/);
  assert.match(app, /'\/auth\/logout'/);
  // No financial mutation calls.
  assert.doesNotMatch(app, /\/payment-requests|\/accounting-corrections|\/rate-corrections|\/refunds|\/opening-balances/);

  // Design system reuse + RTL + reduced motion + safe area.
  assert.match(app, /semantic="/);
  assert.match(app, /<Money /);
  assert.match(app, /dir="rtl"/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /safe-area-inset-bottom/);
  assert.match(css, /overflow-x: hidden/);
  assert.match(css, /min-height: 44px/);
});
