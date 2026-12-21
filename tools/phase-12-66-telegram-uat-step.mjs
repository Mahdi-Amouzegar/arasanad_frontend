/**
 * فاز ۱۲٫۶۶ / بستهٔ ۲ — یک گام UAT واقعی تلگرام (انتخاب و ارسال فایل).
 *
 * استفاده:
 *   node tools/phase-12-66-telegram-uat-step.mjs <label> <photo|document> <file1[,file2...]>
 *
 * ⚠️ مجوز مالک برای پیام‌ها و فایل‌های آزمایشی از پیش صادر شده است.
 * ⚠️ ترتیبی: Foreground → waitReady → منو → chooser → پیش‌نمایش → ارسال →
 *    انتظار پاسخ ربات. هیچ دستور هم‌زمان یا Build موازی اجرا نمی‌شود.
 */

import { connect, sleep } from './cdp.mjs';
import { writeFileSync } from 'node:fs';

const [label = 'step', mode = 'photo', list = ''] = process.argv.slice(2);
const FILES = list.split(',').map((x) => x.trim()).filter(Boolean);
const SHOTS = 'E:/programming-projects/React/arasanad/arasanad_frontend/docs/ui-ux-review/shots/';

if (!FILES.length) throw new Error('at least one file is required');

const c = await connect(9224, { urlIncludes: 'web.telegram.org' });
await c.bringToFront();
const ready = await c.waitReady({ attempts: 40 });
if (!ready) throw new Error('Telegram Web not responsive');

await c.send('Page.enable');
await c.send('DOM.enable');
await c.send('Page.setInterceptFileChooserDialog', { enabled: true });

let resolveChooser;
const chooser = new Promise((resolve) => { resolveChooser = resolve; });
const off = c.on('Page.fileChooserOpened', (params) => { off(); resolveChooser(params); });

async function clickAt(point) {
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', clickCount: 1 });
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', clickCount: 1 });
}

// ۱) منوی پیوست
const attach = await c.evaluate(`(() => {
  const el = document.querySelector('.attach-file');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
})()`);
if (!attach) throw new Error('attach button not found');
await clickAt(attach);
await sleep(1300);

// ۲) گزینهٔ Photo/Document
const itemText = mode === 'document' ? 'Document' : 'Photo or Video';
const item = await c.evaluate(`(() => {
  const items = [...document.querySelectorAll('.btn-menu-item')];
  const el = items.find((e) => (e.innerText || '').includes(${JSON.stringify(itemText)}));
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), text: (el.innerText || '').trim() };
})()`);
if (!item) throw new Error(`menu item for ${mode} not found`);
await clickAt(item);

const params = await Promise.race([
  chooser,
  new Promise((_, reject) => setTimeout(() => reject(new Error('file chooser not opened')), 15000)),
]);
await c.send('DOM.setFileInputFiles', { files: FILES, backendNodeId: params.backendNodeId });
await c.bringToFront();
await sleep(3200);

// ۳) پیش‌نمایش و دکمهٔ ارسال
const preview = await c.evaluate(`(() => {
  const popup = document.querySelector('.popup-send-photo.active, .popup-new-media.active, .popup-send-file.active, .popup.active');
  const btn = (popup ?? document).querySelector('.simple-message-input-confirm, [aria-label="Send"]');
  if (!btn) return { open: Boolean(popup), title: popup?.querySelector('.popup-title')?.innerText ?? null, text: (popup?.innerText || '').slice(0, 200) };
  const r = btn.getBoundingClientRect();
  return { open: true, title: popup?.querySelector('.popup-title')?.innerText ?? null,
    text: (popup?.innerText || '').slice(0, 200),
    x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
})()`);
if (typeof preview.x !== 'number') throw new Error(`send button missing: ${JSON.stringify(preview)}`);
const beforeTail = await c.evaluate(`(() => (document.querySelector('#column-center')?.innerText || '').slice(-400))()`);
await clickAt({ x: preview.x, y: preview.y });
await c.bringToFront();

// ۴) انتظار پاسخ تازهٔ ربات (نه متن قدیمی چت)
let tail = '';
for (let i = 0; i < 30; i += 1) {
  await sleep(1000);
  tail = await c.evaluate(`(() => (document.querySelector('#column-center')?.innerText || document.body.innerText || '').slice(-1000))()`, { timeoutMs: 8000 }).catch(() => '');
  const changed = tail.slice(-400) !== beforeTail;
  if (changed && /پیش‌نویس|فایل در پیش‌نویس|فرایند حساس|فرمت فایل مجاز|دریافت نشد|ذخیره‌سازی فایل ناموفق|حداکثر/.test(tail.slice(-700))) break;
}

const info = await c.evaluate(`(() => ({
  centerTail: (document.querySelector('#column-center')?.innerText || '').slice(-1100),
  buttons: [...document.querySelectorAll('.reply-markup-button')].slice(-6).map((b) => (b.innerText || '').trim()),
}))()`);

const shot = `${SHOTS}telegram_${label}_after.png`;
await c.screenshot(shot);
const result = {
  label, mode, files: FILES.map((f) => f.split(/[\\/]/).pop()),
  ready: ready.ready, chooserMode: params.mode, preview, info, shot,
  at: new Date().toISOString(),
};
writeFileSync(`${SHOTS}telegram-${label}.json`, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
await c.close();
process.exit(0);
