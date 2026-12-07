/** بازکردن منوی پیوست ربات؛ بدون ارسال فایل. */

import { connect, sleep } from './cdp.mjs';

const c = await connect(9224, { urlIncludes: 'web.telegram.org' });
await c.bringToFront();
const ready = await c.waitReady({ attempts: 40 });
if (!ready) throw new Error('Telegram Web not responsive');

const target = await c.evaluate(`(() => {
  const el = document.querySelector('.attach-file, [class*="attach-file"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), cls: String(el.className) };
})()`);

if (target) {
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: target.x, y: target.y, button: 'left', clickCount: 1 });
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: target.x, y: target.y, button: 'left', clickCount: 1 });
}
await c.bringToFront();
await sleep(1800);

const menu = await c.evaluate(`(() => ({
  menus: [...document.querySelectorAll('[class*="menu"], [class*="popup"], [role="menu"]')]
    .filter((e) => (e.innerText || '').trim().length > 0 && e.getBoundingClientRect().width > 60)
    .slice(-8).map((e) => ({ cls: String(e.className).slice(0, 90), text: (e.innerText || '').slice(0, 300) })),
  rows: [...document.querySelectorAll('.rp, .btn-menu-item, [class*="menu-item"]')]
    .filter((e) => /photo|file|gallery|document|poll|عکس|فایل/i.test((e.innerText || '') + ' ' + (e.getAttribute('aria-label') || '')))
    .slice(0, 12).map((e) => ({ cls: String(e.className).slice(0, 80), text: (e.innerText || '').slice(0, 60) })),
  fileInputs: [...document.querySelectorAll('input[type="file"]')].map((i) => ({ cls: String(i.className), multiple: i.multiple, accept: i.accept })),
  bodyTail: (document.body.innerText || '').slice(-300),
}))()`);

console.log(JSON.stringify({ ready: ready.ready, target, menu }, null, 2));
await c.close();
process.exit(0);
