import { openSession, sleep } from './uat-session.mjs';
import { writeFileSync } from 'node:fs';
const s = await openSession(9222, { urlIncludes: 'arasanad.ir' });
const page = s.page;
const runs = [];
for (const settle of [400, 1200]) {
  await page.goto('https://arasanad.ir/services/', { waitUntil: 'networkidle', timeout: 90000 });
  await sleep(1000);
  await page.evaluate(async (ms) => {
    const step = innerHeight * 0.75;
    for (let y=0; y<document.body.scrollHeight; y+=step) { scrollTo({top:y,behavior:'instant'}); await new Promise(r=>setTimeout(r,110)); }
    scrollTo({top:0,behavior:'instant'}); await new Promise(r=>setTimeout(r,ms));
  }, settle);
  const state = await page.evaluate(() => [...document.querySelectorAll('[data-reveal]')].map((el,i)=>({
    i, revealed: el.dataset.revealed ?? null, op: getComputedStyle(el).opacity,
  })));
  runs.push({ settle, state });
}
writeFileSync('./services-probe.json', JSON.stringify(runs, null, 1));
console.log('written');
await s.detach();
process.exit(0);
