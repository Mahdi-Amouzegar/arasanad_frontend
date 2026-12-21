/**
 * Stage 10 — Production read-only UAT with the existing owner sessions.
 *
 * ⚠️ Read-only: navigates existing tabs, captures screenshots, restores URLs.
 *    No browser reset/restart, no token/cookie printed, no financial mutation,
 *    no real Telegram message.
 * ⚠️ The Mini App page is opened WITHOUT a Telegram launch hash, which is the
 *    expected production state for a normal browser tab: it must show the
 *    "open from Telegram" gate and must not call any data endpoint.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, sleep } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'docs/ui-ux-review/screenshots/phase-12.66-stage10-2026-12-21');
mkdirSync(SHOTS, { recursive: true });

const evidence = {
  measuredAt: new Date().toISOString(),
  environment: 'production https://arasanad.ir (read-only, existing owner sessions)',
  scenarios: [],
  limitations: [
    'Production Mini App was opened in a normal browser tab without Telegram launch initData; a real Telegram WebView launch requires opening the bot Mini App button inside Telegram, which was not performed in this mission.',
  ],
  errors: [],
};
const errors = [];

async function open(role, port) {
  const cdp = await connect(port, { fallbackToFirst: true });
  await cdp.bringToFront();
  await cdp.send('Page.enable').catch(() => {});
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
  const current = await cdp.evaluate('location.href').catch(() => null);
  const original = typeof current === 'string' && current.startsWith('https://arasanad.ir/') ? current : 'https://arasanad.ir/';
  return { cdp, original, role, port };
}

async function waitText(cdp, needle, timeout = 15000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const text = await cdp.evaluate('document.body?.innerText || ""').catch(() => '');
    if (text.includes(needle)) return true;
    await sleep(250);
  }
  return false;
}

try {
  const manager = await open('manager', 9222);
  const customer = await open('customer', 9224);

  // 1. Mini App gate on production — manager
  await manager.cdp.navigate('https://arasanad.ir/telegram/');
  const managerGate = await waitText(manager.cdp, 'فقط از داخل تلگرام');
  const mShot = path.join(SHOTS, 'prod-miniapp-gate-manager.png');
  await manager.cdp.screenshot(mShot);
  evidence.scenarios.push({ role: 'manager', path: '/telegram/', expect: 'gate', status: managerGate ? 'PASS' : 'FAIL', file: path.basename(mShot) });
  if (!managerGate) errors.push('production manager gate missing');

  // 2. Mini App gate on production — customer
  await customer.cdp.navigate('https://arasanad.ir/telegram/');
  const customerGate = await waitText(customer.cdp, 'فقط از داخل تلگرام');
  const cShot = path.join(SHOTS, 'prod-miniapp-gate-customer.png');
  await customer.cdp.screenshot(cShot);
  evidence.scenarios.push({ role: 'customer', path: '/telegram/', expect: 'gate', status: customerGate ? 'PASS' : 'FAIL', file: path.basename(cShot) });
  if (!customerGate) errors.push('production customer gate missing');

  // 3. Existing website flows remain functional (read-only)
  await manager.cdp.navigate('https://arasanad.ir/admin/');
  let adminState = null;
  for (let i = 0; i < 40; i++) {
    adminState = await manager.cdp.evaluate(`(() => ({ ready: document.readyState, title: document.title, hasNav: document.querySelectorAll('nav a, .sidebar a, aside a').length, hasContent: (document.body.innerText || '').length }))()`).catch(() => null);
    if (adminState?.ready === 'complete' && adminState?.hasContent > 200) break;
    await sleep(400);
  }
  evidence.scenarios.push({ role: 'manager', path: '/admin/', expect: 'website admin loads', status: adminState?.ready === 'complete' && adminState?.hasContent > 200 ? 'PASS' : 'FAIL', ...adminState });
  if (!(adminState?.ready === 'complete' && adminState?.hasContent > 200)) errors.push('production admin page failed');

  await customer.cdp.navigate('https://arasanad.ir/panel/');
  let panelState = null;
  for (let i = 0; i < 40; i++) {
    panelState = await customer.cdp.evaluate(`(() => ({ ready: document.readyState, title: document.title, hasContent: (document.body.innerText || '').length }))()`).catch(() => null);
    if (panelState?.ready === 'complete' && panelState?.hasContent > 200) break;
    await sleep(400);
  }
  evidence.scenarios.push({ role: 'customer', path: '/panel/', expect: 'website panel loads', status: panelState?.ready === 'complete' && panelState?.hasContent > 200 ? 'PASS' : 'FAIL', ...panelState });
  if (!(panelState?.ready === 'complete' && panelState?.hasContent > 200)) errors.push('production panel page failed');

  // restore original URLs
  await manager.cdp.navigate(manager.original).catch(() => {});
  await customer.cdp.navigate(customer.original).catch(() => {});
  await manager.cdp.close();
  await customer.cdp.close();

  evidence.errors = errors;
  evidence.result = errors.length === 0 ? 'PASS' : 'FAIL';
} catch (error) {
  evidence.result = 'ERROR';
  evidence.limitations.push(String(error).slice(0, 400));
}

writeFileSync(path.join(SHOTS, 'uat-production-evidence.json'), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ result: evidence.result, scenarios: evidence.scenarios.length, errors }, null, 2));
process.exit(evidence.result === 'PASS' ? 0 : 1);
