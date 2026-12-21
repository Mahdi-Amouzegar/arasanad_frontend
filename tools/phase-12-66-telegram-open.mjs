/**
 * فاز ۱۲٫۶۶ / بستهٔ ۲ — بازکردن چت @ArasanadBot از طریق جستوجوی Telegram Web.
 *
 * ⚠️ فقط جستوجو و کلیک؛ هیچ پیام یا فایلی ارسال نمی‌شود.
 * ⚠️ Foreground → waitReady → انتظار DOM، پیش از هر تعامل.
 */

import { connect, sleep } from './cdp.mjs';

const c = await connect(9224, { urlIncludes: 'web.telegram.org' });
await c.bringToFront();
const ready = await c.waitReady({ attempts: 40 });
if (!ready) throw new Error('Telegram Web not responsive');

const started = await c.evaluate(`(() => {
  const input = document.querySelector('.input-search-input, #telegram-search-input');
  if (!input) return false;
  input.focus();
  input.click();
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (setter) setter.call(input, 'Arasanad');
  else input.value = 'Arasanad';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);

await c.bringToFront();
await sleep(3000);

const results = await c.evaluate(`(() => {
  const items = [...document.querySelectorAll('.ListItem, .chatlist-chat, .chat-item, [data-peer-id], a')];
  return items.map((e) => ({
    text: (e.innerText || '').split('\\n').join(' | ').slice(0, 100),
    cls: String(e.className).slice(0, 70),
    peer: e.getAttribute('data-peer-id'),
  })).filter((x) => x.text.trim().length > 0).slice(0, 25);
})()`);

const clicked = await c.evaluate(`(() => {
  const items = [...document.querySelectorAll('.ListItem, .chatlist-chat, .chat-item, [data-peer-id], a')];
  const target = items.find((e) => /ArasanadBot|Arasanad|آراسند/i.test(e.innerText || ''));
  if (!target) return false;
  target.click();
  return true;
})()`);

await c.bringToFront();
await sleep(4000);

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
    .map((b) => ({ cls: String(b.className).slice(0, 80), aria: b.getAttribute('aria-label'), id: b.id })),
  tail: (document.body.innerText || '').slice(-600),
}))()`);

console.log(JSON.stringify({ ready: ready.ready, started, results, clicked, after }, null, 2));
await c.close();
process.exit(0);
