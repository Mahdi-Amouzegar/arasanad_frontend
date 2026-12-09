/**
 * فاز ۱۲٫۶۷ — درایور ترتیبی UAT روی نشست‌های موجود تلگرام (بدون Restart/Reset).
 * استفاده: node tools/phase-12-67-telegram-uat.mjs <9222|9224> <label> <click|text|start|tail> [متن]
 * ⛔ کلیک روی «تأیید و ثبت»، «اعلام پرداخت» و گزینه‌های مالی عمداً مسدود است.
 */
import { writeFileSync } from 'node:fs';
import { connect, sleep } from './cdp.mjs';

const [portArg, label = 'step', mode = 'tail', value = ''] = process.argv.slice(2);
const port = Number(portArg);
if (![9222, 9224].includes(port)) throw new Error('فقط پورت‌های 9222 و 9224 مجازند');
if (mode === 'click' && /تأیید و ثبت|اعلام پرداخت|تأیید پرداخت|رد پرداخت/.test(value)) {
  throw new Error('این اکشن در مأموریت ۱۲٫۶۷ ممنوع است');
}
const SHOTS = 'E:/programming-projects/React/arasanad/arasanad_frontend/docs/ui-ux-review/shots/';
const c = await connect(port, { urlIncludes: 'web.telegram.org' });
await c.bringToFront();
const ready = await c.waitReady({ attempts: 40 });
if (!ready) throw new Error('Telegram Web آماده نیست');
const read = () => c.evaluate(`(() => ({
  tail: (document.querySelector('#column-center')?.innerText || document.body.innerText || '').slice(-3200),
  buttons: [...document.querySelectorAll('.reply-markup-button')].slice(-30).map((b) => (b.innerText || '').trim()).filter(Boolean),
  url: location.href, ready: document.readyState, visibility: document.visibilityState,
}))()`);
const before = await read();
let action = { mode, value };
if (mode === 'openchat') {
  const target = await c.evaluate(`(() => {
    const el = [...document.querySelectorAll('.chatlist-chat')]
      .find((e) => /ArasanadBot|Arasanad|آراسند/.test(e.innerText || ''))
      ?? [...document.querySelectorAll('.ListItem, [data-peer-id]')]
        .find((e) => /ArasanadBot|Arasanad|آراسند/.test(e.innerText || ''));
    if (!el) return { ok: false };
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { ok: true, text: (el.innerText || '').slice(0, 100), x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
  })()`);
  action.target = target;
  if (!target.ok) throw new Error('چت آراسند در نتایج جست‌وجو پیدا نشد');
  for (const type of ['mousePressed', 'mouseReleased']) {
    await c.send('Input.dispatchMouseEvent', { type, x: target.x, y: target.y, button: 'left', clickCount: 1 });
  }
} else if (mode === 'click') {
  const target = await c.evaluate(`(() => {
    const raw = ${JSON.stringify(value)};
    const exact = raw.startsWith('=');
    const needle = exact ? raw.slice(1) : raw;
    const all = [...document.querySelectorAll('.reply-markup-button, .btn-menu-item, button')];
    const matches = all.filter((e) => {
      const text = (e.innerText || '').trim();
      return exact ? text === needle : text.includes(needle);
    });
    const el = matches.at(-1);
    if (!el) return { ok: false, seen: all.slice(-20).map((e) => (e.innerText || '').trim().slice(0, 60)) };
    const r = el.getBoundingClientRect();
    return { ok: true, text: (el.innerText || '').trim(), x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
  })()`);
  action.target = target;
  if (!target.ok) throw new Error(`دکمه پیدا نشد: ${JSON.stringify(target)}`);
  for (const type of ['mousePressed', 'mouseReleased']) {
    await c.send('Input.dispatchMouseEvent', { type, x: target.x, y: target.y, button: 'left', clickCount: 1 });
  }
} else if (mode === 'text' || mode === 'start' || mode === 'reports' || mode === 'dashboard') {
  const text = mode === 'start' ? '/start' : mode === 'reports' ? '/reports' : mode === 'dashboard' ? '/dashboard' : value;
  const focused = await c.evaluate(`(() => {
    const el = document.querySelector('.input-message-input[contenteditable], [contenteditable="true"].input-message-input, .composer [contenteditable]');
    if (!el) return false; el.focus(); return true;
  })()`);
  if (!focused) throw new Error('کادر پیام پیدا نشد');
  await c.send('Input.insertText', { text });
  await sleep(300);
  for (const type of ['keyDown', 'keyUp']) {
    await c.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
  }
}
let after = before;
if (mode !== 'tail') {
  let stable = 0;
  for (let i = 0; i < 30; i += 1) {
    await sleep(1000);
    const next = await read();
    stable = next.tail === after.tail ? stable + 1 : 0;
    after = next;
    // پیام خود کاربر بلافاصله ظاهر می‌شود؛ بنابراین تا رسیدن/پایدارشدن
    // پاسخ ربات صبر می‌کنیم، نه فقط تا اولین تغییر DOM.
    if (i >= 5 && stable >= 2) break;
  }
}
await c.bringToFront();
const shot = `${SHOTS}telegram-1267-${label}.png`;
await c.screenshot(shot);
const evidence = { label, port, at: new Date().toISOString(), ready, action, before, after, shot, safe: true };
writeFileSync(`${SHOTS}telegram-1267-${label}.json`, JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ label, port, ready: ready.ready, action, buttons: after.buttons, tail: after.tail.slice(-1800), shot }, null, 2));
await c.close();
process.exit(0);
