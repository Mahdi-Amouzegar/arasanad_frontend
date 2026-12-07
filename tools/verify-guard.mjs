import { connect, sleep } from './cdp.mjs';
const out = {};
// مدیر: باید صفحه باز شود
const admin = await connect(9222, { urlIncludes: 'arasanad.ir' });
await admin.bringToFront();
await admin.navigate('https://arasanad.ir/admin/settings/');
await sleep(2800);
out.admin = await admin.evaluate(`(() => ({
  hasFormatCard: document.body.innerText.includes('فرمت پیش‌فرض خروجی سفارش'),
  denied: document.body.innerText.includes('فقط برای مدیر سامانه'),
}))()`);
await admin.close();

// مشتری: نباید محتوای مدیریتی ببیند
const customer = await connect(9224, { urlIncludes: 'arasanad.ir' });
await customer.bringToFront();
await customer.navigate('https://arasanad.ir/admin/settings/');
await sleep(3000);
out.customer = await customer.evaluate(`(() => ({
  denied: document.body.innerText.includes('فقط برای مدیر سامانه'),
  hasFormatCard: document.body.innerText.includes('فرمت پیش‌فرض خروجی سفارش'),
  hasHeroCard: document.body.innerText.includes('نمایش سفارش‌ها در صفحهٔ اصلی'),
  backLink: Boolean([...document.querySelectorAll('a')].find((a) => a.getAttribute('href') === '/panel/')),
  url: location.pathname,
}))()`);
console.log(JSON.stringify(out, null, 1));
await customer.close();
process.exit(0);
