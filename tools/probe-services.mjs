import { openSession, sleep } from './uat-session.mjs';
const s = await openSession(9222, { urlIncludes: 'arasanad.ir' });
const page = s.page;
await page.goto('https://arasanad.ir/services/', { waitUntil: 'networkidle', timeout: 90000 });
await sleep(1200);
const before = await page.evaluate(() => [...document.querySelectorAll('[data-reveal]')].map((el,i)=>({
  i, tag: el.tagName.toLowerCase(), variant: el.getAttribute('data-reveal'),
  top: Math.round(el.getBoundingClientRect().top + scrollY), h: Math.round(el.getBoundingClientRect().height),
  revealed: el.dataset.revealed ?? null, op: getComputedStyle(el).opacity,
})));
await page.evaluate(async () => {
  const step = innerHeight * 0.75;
  for (let y=0; y<document.body.scrollHeight; y+=step) { scrollTo({top:y,behavior:'instant'}); await new Promise(r=>setTimeout(r,110)); }
  scrollTo({top:0,behavior:'instant'}); await new Promise(r=>setTimeout(r,400));
});
const after = await page.evaluate(() => [...document.querySelectorAll('[data-reveal]')].map((el,i)=>({
  i, revealed: el.dataset.revealed ?? null, op: getComputedStyle(el).opacity,
  top: Math.round(el.getBoundingClientRect().top + scrollY), h: Math.round(el.getBoundingClientRect().height),
})));
console.log(JSON.stringify({docH: await page.evaluate(()=>document.body.scrollHeight), before, after}, null, 1));
await s.detach();
process.exit(0);
