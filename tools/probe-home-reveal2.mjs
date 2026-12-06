import { openSession, sleep } from './uat-session.mjs';
const s = await openSession(9222, { urlIncludes: 'arasanad.ir' });
const page = s.page;
await page.goto('https://arasanad.ir/', { waitUntil: 'networkidle', timeout: 90000 });
await sleep(1500);
const before = await page.evaluate(() => [...document.querySelectorAll('[data-reveal]')].map((el, i) => ({
  i, tag: el.tagName.toLowerCase(), cls: (el.className || '').slice(0, 30),
  variant: el.getAttribute('data-reveal'), revealed: el.dataset.revealed ?? null,
  top: Math.round(el.getBoundingClientRect().top + window.scrollY),
  h: Math.round(el.getBoundingClientRect().height),
  op: getComputedStyle(el).opacity,
})));
await page.evaluate(async () => {
  const step = window.innerHeight * 0.5;
  for (let y = 0; y < document.body.scrollHeight; y += step) {
    window.scrollTo({ top: y, behavior: 'instant' });
    await new Promise((r) => setTimeout(r, 220));
  }
  await new Promise((r) => setTimeout(r, 600));
});
const after = await page.evaluate(() => [...document.querySelectorAll('[data-reveal]')].map((el, i) => ({
  i, revealed: el.dataset.revealed ?? null, op: getComputedStyle(el).opacity,
})));
console.log(JSON.stringify({ before, after }, null, 1));
await s.detach();
process.exit(0);
