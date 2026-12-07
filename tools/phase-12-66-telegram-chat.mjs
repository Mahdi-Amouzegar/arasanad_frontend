/** بازکردن چت @ArasanadBot و یافتن ورودی فایل؛ بدون ارسال پیام. */

import { connect, sleep } from './cdp.mjs';

const c = await connect(9224, { urlIncludes: 'web.telegram.org' });
await c.bringToFront();
const ready = await c.waitReady({ attempts: 40 });
if (!ready) throw new Error('Telegram Web not responsive');

const clicked = await c.evaluate(`(() => {
  const candidates = [...document.querySelectorAll('[data-peer-id], .ListItem, .chatlist-chat, .search-result, .rp')];
  const target = candidates.find((e) => (e.innerText || '').includes('@ArasanadBot'));
  if (!target) return { ok: false, count: candidates.length };
  target.click();
  return { ok: true, text: (target.innerText || '').slice(0, 120) };
})()`);

await c.bringToFront();
await sleep(5000);

const after = await c.evaluate(`(() => ({
  url: location.href,
  visibility: document.visibilityState,
  composer: [...document.querySelectorAll('[contenteditable], .input-message-input, textarea')]
    .map((e) => ({ tag: e.tagName, cls: String(e.className).slice(0, 100), editable: e.getAttribute('contenteditable') })),
  fileInputs: [...document.querySelectorAll('input[type="file"]')]
    .map((i) => ({ id: i.id, cls: String(i.className).slice(0, 90), multiple: i.multiple, accept: i.accept })),
  attach: [...document.querySelectorAll('[class*="attach"], [aria-label*="ttach"], button')]
    .filter((e) => /attach|clip|file/i.test([e.className, e.getAttribute('aria-label'), e.title, e.id].join(' ')))
    .slice(0, 12).map((e) => ({ tag: e.tagName, cls: String(e.className).slice(0, 90), aria: e.getAttribute('aria-label'), id: e.id })),
  center: (document.querySelector('#column-center')?.innerText || '').slice(-600),
}))()`);

console.log(JSON.stringify({ ready: ready.ready, clicked, after }, null, 2));
await c.close();
process.exit(0);
