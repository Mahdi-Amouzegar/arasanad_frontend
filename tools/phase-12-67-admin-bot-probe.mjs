/**
 * فاز ۱۲٫۶۷ — کاوش فقط‌خواندنی ربات تلگرام مدیر (بدون کلیک، بدون Reset).
 *
 * ⚠️ این ابزار هیچ دکمه‌ای نمی‌زند و هیچ پیامی نمی‌فرستد؛ فقط متن و دکمه‌های
 *    نمای فعلی را می‌خواند تا شواهد «چه چیزی در ربات هست» ثبت شود.
 *
 * استفاده: node tools/phase-12-67-admin-bot-probe.mjs <port> <label>
 */
import { writeFileSync } from 'node:fs';
import { connect } from './cdp.mjs';

const port = Number(process.argv[2] ?? 9222);
const label = process.argv[3] ?? 'probe';
const shots = new URL('../docs/ui-ux-review/shots/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

const browser = await connect(port, { urlIncludes: 'web.telegram.org' });
await browser.bringToFront();
await browser.waitReady({ requireVisible: true }).catch(() => {});

const probe = await browser.evaluate(`(() => {
  const q = (s) => Array.from(document.querySelectorAll(s));
  const txt = (el) => (el?.innerText ?? '').trim();
  const bubbles = q('.message, .Message, .bubble, [class*="message-content"]');
  const last = bubbles.slice(-14).map((el) => txt(el).slice(0, 400)).filter(Boolean);
  const buttons = q('button.reply-markup-button, .reply-markup button, [class*="reply-markup"] button, .inline-bot-buttons button, button[class*="Button"]')
    .map((el) => txt(el)).filter((t) => t && t.length < 60);
  return {
    url: location.href,
    title: document.title,
    hasComposer: !!document.querySelector('[contenteditable="true"]'),
    bubbleCount: bubbles.length,
    lastMessages: last,
    buttons: Array.from(new Set(buttons)),
  };
})()`);

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const jsonPath = `${shots}${label}.json`;
writeFileSync(jsonPath, JSON.stringify({ label, at: new Date().toISOString(), port, probe }, null, 2), 'utf8');

const pngPath = `${shots}${label}.png`;
await browser.screenshot(pngPath);

console.log(JSON.stringify({ jsonPath, pngPath, bubbleCount: probe.bubbleCount, buttons: probe.buttons.length }, null, 2));
await browser.close();
