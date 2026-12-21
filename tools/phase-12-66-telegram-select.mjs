/**
 * انتخاب فایل آزمایشی از طریق DataTransfer روی همان input واقعی Telegram Web
 * و بررسی پنجرهٔ پیش‌نمایش. فقط انتخاب؛ ارسال بعداً.
 */

import { connect, sleep } from './cdp.mjs';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const c = await connect(9224, { urlIncludes: 'web.telegram.org' });
await c.bringToFront();
const ready = await c.waitReady({ attempts: 40 });
if (!ready) throw new Error('Telegram Web not responsive');

const selected = await c.evaluate(`(() => {
  const input = [...document.querySelectorAll('input[type="file"]')].find((i) => i.multiple);
  if (!input) return { ok: false, reason: 'no-multiple-input' };
  const bytes = Uint8Array.from(atob('${PNG}'), (ch) => ch.charCodeAt(0));
  const file = new File([bytes], 'uat-photo-a.png', { type: 'image/png' });
  const dt = new DataTransfer();
  dt.items.add(file);
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return { ok: true, count: input.files.length, name: input.files[0]?.name };
})()`);

await c.bringToFront();
await sleep(3500);

const ui = await c.evaluate(`(() => ({
  popups: [...document.querySelectorAll('[class*="popup"], [class*="modal"], [class*="preview"], [class*="attach"]')]
    .filter((e) => (e.innerText || '').trim().length > 0)
    .slice(0, 12).map((e) => ({ cls: String(e.className).slice(0, 90), text: (e.innerText || '').slice(0, 180) })),
  sendButtons: [...document.querySelectorAll('button, [role="button"], .btn-primary, .btn-color-primary, [class*="send"]')]
    .filter((b) => /send|ارسال/i.test((b.innerText || '') + ' ' + (b.getAttribute('aria-label') || '') + ' ' + String(b.className)))
    .slice(0, 15).map((b) => ({ cls: String(b.className).slice(0, 90), text: (b.innerText || '').slice(0, 50), aria: b.getAttribute('aria-label') })),
  bodyTail: (document.body.innerText || '').slice(-450),
}))()`);

console.log(JSON.stringify({ ready: ready.ready, selected, ui }, null, 2));
await c.close();
process.exit(0);
