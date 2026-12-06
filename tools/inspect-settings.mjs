import { openSession, waitForSelector, sleep } from './uat-session.mjs';
const s = await openSession(9222, { urlIncludes: 'arasanad.ir' });
await s.page.goto('https://arasanad.ir/admin/settings/', { waitUntil: 'domcontentloaded', timeout: 60000 });
await waitForSelector(s.page, 'form', 25000);
await sleep(2500);
const out = await s.page.evaluate(() => {
  const cards = [...document.querySelectorAll('.card, .prj-card')].map((c) => ({
    title: c.querySelector('.card__title, h2, h3')?.textContent?.trim()?.slice(0, 60) ?? null,
  }));
  const inputs = [...document.querySelectorAll('input, select, textarea')].map((i) => ({
    tag: i.tagName.toLowerCase(),
    type: i.getAttribute('type'),
    label: i.closest('label, .field')?.textContent?.trim()?.slice(0, 45) ?? null,
    value: (i.value || '').slice(0, 30),
  }));
  const text = document.body.innerText;
  return {
    cards,
    inputs,
    hasOutputFormat: /فرمت|outputFormat|خروجی/.test(text),
    hasHeroMode: /heroMode|هیرو|نمایش سفارش/.test(text),
    bodySnippet: text.slice(0, 700),
  };
});
console.log(JSON.stringify(out, null, 1));
await s.detach();
process.exit(0);
