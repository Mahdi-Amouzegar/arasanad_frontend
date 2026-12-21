/** پاک‌سازی فیلتر جستوجو و یافتن چت ربات؛ فقط کاوش DOM. */

import { connect, sleep } from './cdp.mjs';

const c = await connect(9224, { urlIncludes: 'web.telegram.org' });
await c.bringToFront();
const ready = await c.waitReady({ attempts: 40 });
if (!ready) throw new Error('Telegram Web not responsive');

const cleared = await c.evaluate(`(() => {
  const remove = [...document.querySelectorAll('button, [class*="selector"], [aria-label]')]
    .filter((e) => /Remove filter/i.test((e.innerText || '') + ' ' + (e.getAttribute('aria-label') || '')));
  remove.slice(0, 2).forEach((e) => e.click());
  const input = document.querySelector('.input-search-input');
  if (input) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    if (setter) setter.call(input, '');
    else input.value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  return remove.length;
})()`);
await sleep(1200);

await c.evaluate(`(() => {
  const input = document.querySelector('.input-search-input');
  if (!input) return false;
  input.focus();
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (setter) setter.call(input, 'Arasanad');
  else input.value = 'Arasanad';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
})()`);
await c.bringToFront();
await sleep(5000);

const info = await c.evaluate(`(() => {
  const rows = [...document.querySelectorAll('[data-peer-id], .ListItem, .chatlist-chat, .search-result')]
    .map((e) => ({
      text: (e.innerText || '').split('\\n').join(' | ').slice(0, 100),
      cls: String(e.className).slice(0, 75), peer: e.getAttribute('data-peer-id'),
    }))
    .filter((x) => x.text.trim().length > 0);
  return {
    searchValue: document.querySelector('.input-search-input')?.value,
    rows: rows.slice(0, 30),
    sidebar: (document.querySelector('.sidebar-left')?.innerText || '').slice(0, 500),
  };
})()`);

console.log(JSON.stringify({ ready: ready.ready, cleared, ...info }, null, 2));
await c.close();
process.exit(0);
