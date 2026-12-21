/**
 * فاز ۱۲٫۶۶ / بستهٔ ۲ — ارسال واقعی فایل آزمایشی از حساب مشتری به ربات.
 *
 * ⚠️ مجوز مالک برای پیام/فایل آزمایشی از پیش صادر شده است.
 * ⚠️ Foreground → waitReady → انتظار عنصر → کلیک → انتظار پاسخ ربات.
 */

import { connect, sleep } from './cdp.mjs';
import { writeFileSync } from 'node:fs';

const LABEL = process.argv[2] ?? 'photo-direct';
const SHOTS = 'E:/programming-projects/React/arasanad/arasanad_frontend/docs/ui-ux-review/shots/';

const c = await connect(9224, { urlIncludes: 'web.telegram.org' });
await c.bringToFront();
const ready = await c.waitReady({ attempts: 40 });
if (!ready) throw new Error('Telegram Web not responsive');

const button = await c.evaluate(`(() => {
  const popup = document.querySelector('.popup-send-photo.active, .popup-new-media.active');
  const btn = (popup ?? document).querySelector('.simple-message-input-confirm, [aria-label="Send"]');
  if (!btn) return null;
  const r = btn.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2),
    cls: String(btn.className).slice(0, 100), popup: Boolean(popup) };
})()`);

if (!button) throw new Error('send button not found');

await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: button.x, y: button.y, button: 'left', clickCount: 1 });
await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: button.x, y: button.y, button: 'left', clickCount: 1 });
await c.bringToFront();

// انتظار پاسخ ربات؛ دستورات ترتیبی و با فاصله برای سیستم ۴GB.
let tail = '';
for (let i = 0; i < 24; i += 1) {
  await sleep(1000);
  tail = await c.evaluate(`(() => (document.querySelector('#column-center')?.innerText || document.body.innerText || '').slice(-900))()`, { timeoutMs: 8000 }).catch(() => '');
  if (/پیش‌نویس|فایل در پیش‌نویس|فرایند حساس|فرمت فایل مجاز|دریافت نشد|ذخیره‌سازی فایل ناموفق/.test(tail)) break;
}

const info = await c.evaluate(`(() => ({
  popupOpen: Boolean(document.querySelector('.popup-send-photo.active, .popup-new-media.active')),
  centerTail: (document.querySelector('#column-center')?.innerText || '').slice(-1000),
  buttons: [...document.querySelectorAll('.reply-markup-button')].slice(-6).map((b) => (b.innerText || '').trim()),
}))()`);

const shot = `${SHOTS}telegram_${LABEL}_after.png`;
await c.screenshot(shot);
const result = { label: LABEL, ready: ready.ready, button, info, shot, at: new Date().toISOString() };
writeFileSync(`${SHOTS}telegram-${LABEL}.json`, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
await c.close();
process.exit(0);
