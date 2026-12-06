import { openSession, sleep } from './uat-session.mjs';
const s = await openSession(9222, { urlIncludes: 'arasanad.ir' });
const page = s.page;
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
page.on('pageerror', (e) => errors.push('pageerror: ' + String(e).slice(0, 160)));
await page.goto('https://arasanad.ir/', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (const t of [300, 1200, 3000, 5000]) {
  await sleep(t === 300 ? 300 : t - (t === 1200 ? 300 : t === 3000 ? 1200 : 3000));
  const snap = await page.evaluate(() => ({
    cls: document.documentElement.className,
    ready: Boolean(window.__arasanadRevealReady),
    total: document.querySelectorAll('[data-reveal]').length,
    revealed: document.querySelectorAll('[data-revealed="true"]').length,
    hidden: [...document.querySelectorAll('[data-reveal]')].filter(e => getComputedStyle(e).opacity === '0').length,
    scripts: document.querySelectorAll('.public-shell > script').length,
  }));
  console.log(t + 'ms', JSON.stringify(snap));
}
console.log('errors', JSON.stringify(errors.slice(0, 5)));
await s.detach();
process.exit(0);
