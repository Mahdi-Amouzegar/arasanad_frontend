/**
 * فاز ۱۲٫۶۶ / بستهٔ ۳ — درایور UAT ترتیبی تلگرام (نشست واقعی مشتری).
 *
 * استفاده:
 *   node tools/phase-12-66-telegram-b3.mjs <label> click "<متن دکمه>"
 *   node tools/phase-12-66-telegram-b3.mjs <label> text "<متن آزاد>"
 *   node tools/phase-12-66-telegram-b3.mjs <label> tail
 *
 * ⚠️ تنها تا پیش از «تأیید و ثبت» پیش می‌رود؛ هیچ سفارش Production ثبت
 *    نمی‌کند، هیچ عملیات مالی انجام نمی‌دهد و هیچ پیامی به شخص ثالث نمی‌فرستد.
 * ⚠️ Foreground → waitReady → عنصر هدف → کلیک/ورود → انتظار پاسخ تازه.
 *    مرورگر Reset/Reload نمی‌شود و نشست‌های CDP حفظ می‌گردند.
 */

import { connect, sleep } from './cdp.mjs';
import { writeFileSync } from 'node:fs';

const [label = 'step', mode = 'tail', value = ''] = process.argv.slice(2);
const SHOTS = 'E:/programming-projects/React/arasanad/arasanad_frontend/docs/ui-ux-review/shots/';

const c = await connect(9224, { urlIncludes: 'web.telegram.org' });
await c.bringToFront();
const ready = await c.waitReady({ attempts: 40 });
if (!ready) throw new Error('Telegram Web not responsive');

const readTail = () => c.evaluate(`(() => ({
  tail: (document.querySelector('#column-center')?.innerText || document.body.innerText || '').slice(-2600),
  buttons: [...document.querySelectorAll('.reply-markup-button')].slice(-14)
    .map((b) => (b.innerText || '').trim()).filter(Boolean),
  visibility: document.visibilityState,
}))()`);

const before = await readTail();

async function clickAt(point) {
  await c.send('Input.dispatchMouseEvent', {
    type: 'mousePressed', x: point.x, y: point.y, button: 'left', clickCount: 1,
  });
  await c.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased', x: point.x, y: point.y, button: 'left', clickCount: 1,
  });
}

let action = { mode, value };
if (mode === 'click') {
  const target = await c.evaluate(`(() => {
    const raw = ${JSON.stringify(value)};
    const exact = raw.startsWith('=');
    const needle = exact ? raw.slice(1) : raw;
    const all = [...document.querySelectorAll('.reply-markup-button, .btn-menu-item, button')];
    const el = all.filter((e) => {
      const text = (e.innerText || '').trim();
      return exact ? text === needle : text.includes(needle);
    }).pop();
    if (!el) return { ok: false, seen: all.slice(-12).map((e) => (e.innerText || '').trim().slice(0, 40)) };
    const r = el.getBoundingClientRect();
    return { ok: true, text: (el.innerText || '').trim().slice(0, 80),
      x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
  })()`);
  action.target = target;
  if (!target.ok) throw new Error(`button not found: ${JSON.stringify(target)}`);
  await clickAt({ x: target.x, y: target.y });
} else if (mode === 'text' || mode === 'start') {
  // حالت start متن را داخل اسکریپت می‌سازد تا تبدیل مسار MSYS/Git Bash
  // روی آرگومان «/start» اعمال نشود.
  const text = mode === 'start' ? '/start' : value;
  action.sent = text;
  const focused = await c.evaluate(`(() => {
    const el = document.querySelector('.input-message-input[contenteditable], [contenteditable="true"].input-message-input, .composer [contenteditable]');
    if (!el) return null;
    el.focus();
    return { tag: el.tagName, cls: String(el.className).slice(0, 90) };
  })()`);
  action.focused = focused;
  if (!focused) throw new Error('composer not found');
  await c.send('Input.insertText', { text });
  await sleep(400);
  for (const type of ['keyDown', 'keyUp']) {
    await c.send('Input.dispatchKeyEvent', {
      type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13,
    });
  }
}

// انتظار پاسخ تازهٔ ربات (DOM ممکن است دیرتر از پردازش سرور به‌روز شود).
let info = before;
for (let i = 0; i < 28; i += 1) {
  await sleep(1000);
  info = await readTail();
  if (mode !== 'tail' && info.tail !== before.tail) break;
  if (mode === 'tail') break;
}
await c.bringToFront();
const shot = `${SHOTS}telegram_b3_${label}.png`;
await c.screenshot(shot);
const result = {
  label, at: new Date().toISOString(), ready: ready?.ready, action, before, after: info, shot,
  // هرگز شناسهٔ نشست، توکن یا کوکی ثبت نمی‌شود.
  safe: true,
};
writeFileSync(`${SHOTS}telegram-b3-${label}.json`, JSON.stringify(result, null, 2));
console.log(JSON.stringify({
  label, ready: ready?.ready, action,
  buttons: info.buttons, tail: info.tail.slice(-1300), shot,
}, null, 2));
await c.close();
process.exit(0);
