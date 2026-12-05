/**
 * فهرست سفارش‌های قابل پرداخت هر نشست UAT — بدون چاپ توکن.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(
  'C:/Users/any/.workbuddy-ai/binaries/node/versions/22.22.2-6/node_modules/@playwright/cli/node_modules/playwright-core',
);

const ports = process.argv.slice(2).length ? process.argv.slice(2) : ['9222', '9224'];

for (const port of ports) {
  let browser;
  try {
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 60000 });
  } catch (error) {
    console.log(port, 'connect-failed', String(error).slice(0, 120));
    continue;
  }
  const context = browser.contexts()[0];
  const page = context.pages().find((p) => p.url().startsWith('https://arasanad.ir')) || context.pages()[0];
  if (!page) { console.log(port, 'no-page'); continue; }

  const out = await page.evaluate(async () => {
    const token = localStorage.getItem('arasanad_token');
    if (!token) return { auth: false };
    const call = async (path) => {
      const res = await fetch(`https://api.arasanad.ir/api/v1${path}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return { status: res.status, body: await res.json().catch(() => null) };
    };
    const me = await call('/auth/me');
    const projects = await call('/projects?limit=100');
    const list = projects.body?.data?.projects || projects.body?.data || [];
    return {
      auth: true,
      role: me.body?.data?.user?.role || me.body?.data?.role || null,
      status: projects.status,
      total: Array.isArray(list) ? list.length : null,
      payable: Array.isArray(list)
        ? list
            .filter((p) => ['awaiting_deposit', 'awaiting_final_payment'].includes(p.status))
            .map((p) => ({ id: p.id, code: p.code, status: p.status, title: p.title }))
        : null,
      statuses: Array.isArray(list) ? [...new Set(list.map((p) => p.status))] : null,
    };
  });
  console.log(port, JSON.stringify(out));
}
process.exit(0);
