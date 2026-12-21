/**
 * انتخاب فایل از طریق منوی واقعی Telegram Web و FileChooser CDP.
 * ⚠️ فقط تا پیش‌نمایش؛ ارسال در گام بعد انجام می‌شود.
 */

import { connect, sleep } from './cdp.mjs';

const FILE = process.argv[2]
  ?? 'E:/programming-projects/React/arasanad/.uat-tmp/uat-photo-a.png';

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

// منوی پیوست: اگر از قبل باز نیست، با کلیک واقعی باز می‌شود.
const menuState = await c.evaluate(`(() => {
  const item = [...document.querySelectorAll('.btn-menu-item')]
    .find((e) => /Photo or Video|Document/i.test(e.innerText || ''));
  const attach = document.querySelector('.attach-file');
  if (item && item.getBoundingClientRect().width > 0) {
    const r = item.getBoundingClientRect();
    return { open: true, x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2),
      text: (item.innerText || '').trim() };
  }
  if (!attach) return { open: false, reason: 'no-attach-button' };
  const r = attach.getBoundingClientRect();
  return { open: false, x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
})()`);

if (!menuState.open) {
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: menuState.x, y: menuState.y, button: 'left', clickCount: 1 });
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: menuState.x, y: menuState.y, button: 'left', clickCount: 1 });
  await sleep(1200);
}

const itemRect = await c.evaluate(`(() => {
  const item = [...document.querySelectorAll('.btn-menu-item')]
    .find((e) => /Photo or Video/i.test(e.innerText || ''));
  if (!item) return null;
  const r = item.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), text: (item.innerText || '').trim() };
})()`);

if (!itemRect) throw new Error('Photo or Video menu item not found');
await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: itemRect.x, y: itemRect.y, button: 'left', clickCount: 1 });
await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: itemRect.x, y: itemRect.y, button: 'left', clickCount: 1 });

const params = await Promise.race([
  chooser,
  new Promise((_, reject) => setTimeout(() => reject(new Error('file chooser not opened')), 15000)),
]);
await c.send('DOM.setFileInputFiles', { files: [FILE], backendNodeId: params.backendNodeId });
await c.bringToFront();
await sleep(3500);

const ui = await c.evaluate(`(() => ({
  popups: [...document.querySelectorAll('[class*="popup"], [class*="modal"], [class*="preview"], [class*="attach"]')]
    .filter((e) => (e.innerText || '').trim().length > 0 && e.getBoundingClientRect().width > 100)
    .slice(-8).map((e) => ({ cls: String(e.className).slice(0, 90), text: (e.innerText || '').slice(0, 200) })),
  buttons: [...document.querySelectorAll('button, [role="button"], .btn-primary, .btn-color-primary')]
    .map((b) => ({ cls: String(b.className).slice(0, 90), text: (b.innerText || '').trim().slice(0, 50), aria: b.getAttribute('aria-label') }))
    .filter((b) => /send|ارسال|Send/i.test(b.text + ' ' + (b.aria || '') + ' ' + b.cls))
    .slice(-12),
  bodyTail: (document.body.innerText || '').slice(-500),
}))()`);

console.log(JSON.stringify({ ready: ready.ready, menuState, itemRect, chooserMode: params.mode, ui }, null, 2));
await c.close();
process.exit(0);
