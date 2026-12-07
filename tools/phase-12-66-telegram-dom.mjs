/** کاوش عمیقتر DOM چت ربات (فقط خواندن؛ بدون ارسال پیام یا فایل). */

import { connect, sleep } from './cdp.mjs';

const c = await connect(9224, { urlIncludes: 'web.telegram.org' });
await c.bringToFront();
const ready = await c.waitReady({ attempts: 40 });
if (!ready) throw new Error('Telegram Web not responsive');
await sleep(1200);

const info = await c.evaluate(`(() => {
  const all = [...document.querySelectorAll('*')];
  const byClass = (needle) => all.filter((e) => String(e.className || '').includes(needle))
    .slice(0, 8).map((e) => ({
      tag: e.tagName, cls: String(e.className).slice(0, 110),
      aria: e.getAttribute('aria-label'), title: e.title, id: e.id,
    }));
  const center = document.querySelector('#column-center, .chat-container, .bubbles');
  return {
    url: location.href,
    visibility: document.visibilityState,
    contentEditable: [...document.querySelectorAll('[contenteditable]')]
      .map((e) => ({ tag: e.tagName, cls: String(e.className).slice(0, 100), value: (e.innerText || '').slice(0, 60) })),
    fileInputs: [...document.querySelectorAll('input[type="file"]')]
      .map((i) => ({ id: i.id, cls: String(i.className).slice(0, 80), multiple: i.multiple })),
    inputMessage: byClass('input-message'),
    composer: byClass('composer'),
    attach: byClass('attach'),
    btnIcon: byClass('btn-icon').slice(0, 14),
    centerText: (center?.innerText || '').slice(-900),
    bodyTail: (document.body.innerText || '').slice(-400),
    buttons: [...document.querySelectorAll('button')].slice(0, 20)
      .map((b) => ({ cls: String(b.className).slice(0, 70), text: (b.innerText || '').slice(0, 40), aria: b.getAttribute('aria-label') })),
  };
})()`);

console.log(JSON.stringify({ ready: ready.ready, ...info }, null, 2));
await c.close();
process.exit(0);
