/**
 * فاز ۱۲٫۶۶ / بستهٔ ۲ — کاوش نشست Telegram Web مشتری.
 *
 * ⚠️ فقط خواندن DOM و یک کلیک برای بازکردن چت ربات؛ هیچ پیام/فایلی ارسال
 *    نمی‌کند. پیش از هر تعامل: Foreground → waitReady → انتظار عنصر هدف.
 */

import { connect, sleep } from './cdp.mjs';

const c = await connect(9224, { urlIncludes: 'web.telegram.org' });
await c.bringToFront();
const ready = await c.waitReady({ attempts: 40 });
if (!ready) throw new Error('Telegram Web not responsive');

const before = await c.evaluate(`(() => {
  const items = [...document.querySelectorAll('.ListItem, .chatlist-chat, .chat-item, [data-peer-id]')];
  return {
    count: items.length,
    matches: items.filter((e) => /Arasanad|آراسند/i.test(e.innerText || ''))
      .slice(0, 8)
      .map((e) => ({
        text: (e.innerText || '').split('\\n').join(' | ').slice(0, 90),
        cls: String(e.className).slice(0, 70),
        peer: e.getAttribute('data-peer-id'),
      })),
    sample: items.slice(0, 8).map((e) => (e.innerText || '').split('\\n').join(' | ').slice(0, 55)),
    inputs: [...document.querySelectorAll('input')].map((i) => ({
      id: i.id, cls: String(i.className).slice(0, 60), placeholder: i.placeholder,
    })),
  };
})()`);

const clicked = await c.evaluate(`(() => {
  const items = [...document.querySelectorAll('.ListItem, .chatlist-chat, .chat-item, [data-peer-id]')];
  const target = items.find((e) => /Arasanad|آراسند/i.test(e.innerText || ''));
  if (!target) return false;
  target.click();
  return true;
})()`);

await c.bringToFront();
await sleep(3500);

const after = await c.evaluate(`(() => ({
  url: location.href,
  composer: Boolean(document.querySelector('.input-message-input, #editable-message-text, [contenteditable="true"]')),
  composerCls: [...document.querySelectorAll('[contenteditable="true"], .input-message-input')]
    .map((e) => String(e.className).slice(0, 90)).slice(0, 5),
  fileInputs: [...document.querySelectorAll('input[type="file"]')].map((i) => ({
    id: i.id, cls: String(i.className).slice(0, 80), multiple: i.multiple, accept: i.accept,
  })),
  attachCandidates: [...document.querySelectorAll('button, .btn-icon, [class*="attach"], [aria-label]')]
    .filter((b) => /attach|paperclip|file|clip/i.test(
      [b.className, b.getAttribute('aria-label'), b.title, b.id].join(' '),
    ))
    .slice(0, 10)
    .map((b) => ({
      cls: String(b.className).slice(0, 80), aria: b.getAttribute('aria-label'),
      title: b.title, id: b.id,
    })),
  tail: (document.body.innerText || '').slice(-450),
}))()`);

console.log(JSON.stringify({ ready: ready.ready, visibility: ready.visibility, before, clicked, after }, null, 2));
await c.close();
process.exit(0);
