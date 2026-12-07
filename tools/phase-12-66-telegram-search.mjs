/** جستوجوی هدفمند ربات در Telegram Web؛ فقط خواندن DOM و تایپ در کادر جستوجو. */

import { connect, sleep } from './cdp.mjs';

const c = await connect(9224, { urlIncludes: 'web.telegram.org' });
await c.bringToFront();
const ready = await c.waitReady({ attempts: 40 });
if (!ready) throw new Error('Telegram Web not responsive');

// بستن لایهٔ Tips و پخشکنندهٔ صوتی مزاحم (کلیک بیکلیک، بدون ارسال پیام).
await c.evaluate(`(() => {
  const tips = [...document.querySelectorAll('button, [class*="toggleButton"]')]
    .filter((e) => /Tips/i.test(e.getAttribute('aria-label') || ''));
  tips.forEach((e) => e.click());
  return tips.length;
})()`);

const typed = await c.evaluate(`(() => {
  const input = document.querySelector('.input-search-input');
  if (!input) return false;
  input.focus();
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (setter) setter.call(input, 'ArasanadBot');
  else input.value = 'ArasanadBot';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
})()`);

await c.bringToFront();
await sleep(4500);

const info = await c.evaluate(`(() => {
  const all = [...document.querySelectorAll('*')];
  const arasanad = all.filter((e) => /Arasanad|آراسند/i.test((e.innerText || '').slice(0, 160)))
    .slice(-18).map((e) => ({ tag: e.tagName, cls: String(e.className).slice(0, 95), text: (e.innerText || '').split('\\n').join(' | ').slice(0, 110), peer: e.getAttribute('data-peer-id') }));
  const containers = [...document.querySelectorAll('[class*="search"], #column-left, .sidebar')]
    .slice(0, 6).map((e) => ({ cls: String(e.className).slice(0, 80), text: (e.innerText || '').slice(0, 350) }));
  return { typedValue: document.querySelector('.input-search-input')?.value, arasanad, containers, bodyTail: (document.body.innerText || '').slice(-300) };
})()`);

console.log(JSON.stringify({ ready: ready.ready, typed, ...info }, null, 2));
await c.close();
process.exit(0);
