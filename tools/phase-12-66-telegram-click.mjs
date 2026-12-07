/** کلیک واقعی ماوس (CDP Input) روی نتیجهٔ جستوجوی ربات. */

import { connect, sleep } from './cdp.mjs';

const c = await connect(9224, { urlIncludes: 'web.telegram.org' });
await c.bringToFront();
const ready = await c.waitReady({ attempts: 40 });
if (!ready) throw new Error('Telegram Web not responsive');

const target = await c.evaluate(`(() => {
  const candidates = [...document.querySelectorAll('[data-peer-id], .ListItem, .chatlist-chat, .search-result, .rp')];
  const el = candidates.find((e) => (e.innerText || '').includes('@ArasanadBot'));
  if (!el) return null;
  el.scrollIntoView({ block: 'center' });
  const r = el.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + Math.min(r.height / 2, 40)),
    text: (el.innerText || '').slice(0, 120), cls: String(el.className).slice(0, 90) };
})()`);

if (!target) {
  console.log(JSON.stringify({ clicked: false, reason: 'no result row' }));
  await c.close(); process.exit(0);
}

await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: target.x, y: target.y, button: 'left', clickCount: 1 });
await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: target.x, y: target.y, button: 'left', clickCount: 1 });
await c.bringToFront();
await sleep(5500);

const after = await c.evaluate(`(() => ({
  url: location.href,
  composer: [...document.querySelectorAll('[contenteditable], .input-message-input, textarea')]
    .map((e) => ({ tag: e.tagName, cls: String(e.className).slice(0, 100), editable: e.getAttribute('contenteditable') })),
  fileInputs: [...document.querySelectorAll('input[type="file"]')]
    .map((i) => ({ id: i.id, cls: String(i.className).slice(0, 90), multiple: i.multiple, accept: i.accept })),
  center: (document.querySelector('#column-center')?.innerText || '').slice(-700),
  bodyTail: (document.body.innerText || '').slice(-500),
}))()`);

console.log(JSON.stringify({ ready: ready.ready, target, after }, null, 2));
await c.close();
process.exit(0);
