/**
 * فاز ۱۲٫۶۶ / بستهٔ ۲ — تنظیم فایل آزمایشی روی ورودی Telegram Web.
 * ⚠️ فقط انتخاب فایل؛ ارسال در مرحلهٔ بعد انجام می‌شود.
 */

import { connect, sleep } from './cdp.mjs';

const FILE = 'E:/programming-projects/React/arasanad/.uat-tmp/uat-photo-a.png';

const c = await connect(9224, { urlIncludes: 'web.telegram.org' });
await c.bringToFront();
const ready = await c.waitReady({ attempts: 40 });
if (!ready) throw new Error('Telegram Web not responsive');

await c.send('DOM.enable');
const { root } = await c.send('DOM.getDocument', { depth: -1 });
const { nodeIds } = await c.send('DOM.querySelectorAll', {
  nodeId: root.nodeId, selector: 'input[type="file"][multiple]',
});
if (!nodeIds?.length) throw new Error('multiple file input not found');
await c.send('DOM.setFileInputFiles', { files: [FILE], nodeId: nodeIds[0] });
await c.bringToFront();
await sleep(3000);

const info = await c.evaluate(`(() => ({
  dialogs: [...document.querySelectorAll('[class*="popup"], [class*="modal"], [class*="attach"], [class*="preview"]')]
    .filter((e) => (e.innerText || '').trim().length > 0)
    .slice(0, 10).map((e) => ({ cls: String(e.className).slice(0, 90), text: (e.innerText || '').slice(0, 220) })),
  buttons: [...document.querySelectorAll('button, [role="button"], .btn-primary, .btn-color-primary')]
    .map((b) => ({ cls: String(b.className).slice(0, 90), text: (b.innerText || '').slice(0, 60), aria: b.getAttribute('aria-label') }))
    .filter((b) => b.text.trim() || b.aria).slice(-25),
  bodyTail: (document.body.innerText || '').slice(-600),
}))()`);

console.log(JSON.stringify({ ready: ready.ready, nodeId: nodeIds[0], ...info }, null, 2));
await c.close();
process.exit(0);
