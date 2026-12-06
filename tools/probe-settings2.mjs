import { connect, sleep } from './cdp.mjs';
const c = await connect(9222, { urlIncludes: 'arasanad.ir' });
await c.bringToFront();
await c.navigate('https://arasanad.ir/admin/settings/');
await sleep(3000);
const info = await c.evaluate(`(() => {
  const t = document.body.innerText;
  return {
    hasFormatCard: t.includes('فرمت پیش‌فرض خروجی سفارش'),
    hasHeroCard: t.includes('نمایش سفارش‌ها در صفحهٔ اصلی'),
    groups: [...document.querySelectorAll('[role=group]')].map(g => g.getAttribute('aria-labelledby')),
    buttons: [...document.querySelectorAll('button')].map(b => b.textContent.trim()).filter(Boolean).slice(0, 25),
    selects: [...document.querySelectorAll('select')].length,
    cards: [...document.querySelectorAll('.card')].length,
    snippet: t.slice(t.indexOf('فرمت') - 50, t.indexOf('فرمت') + 300),
  };
})()`);
console.log(JSON.stringify(info, null, 1));
await c.close();
process.exit(0);
