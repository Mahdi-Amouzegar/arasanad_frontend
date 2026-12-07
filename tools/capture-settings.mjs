import { connect, sleep } from './cdp.mjs';
const c = await connect(9222, { urlIncludes: 'arasanad.ir' });
await c.bringToFront();
await c.navigate('https://arasanad.ir/admin/settings/');
await sleep(3200);
const info = await c.evaluate(`(() => ({
  cards: [...document.querySelectorAll('.card')].map(x => x.querySelector('.card__title, .card__head, h2, h3')?.textContent?.trim()).filter(Boolean),
  hasMaintenance: document.body.innerText.includes('وضعیت کلی سایت (حالت نگهداری)'),
  hasStorageLink: Boolean(document.querySelector('a[href="/admin/storage/"]')),
  hasDangerLink: Boolean(document.querySelector('a[href="/admin/danger/"]')),
}))()`);
await c.evaluate(`(() => { const el = [...document.querySelectorAll('.card')].find(x => x.innerText.includes('حالت نگهداری')); el?.scrollIntoView({block:'center'}); return true; })()`);
await sleep(600);
await c.screenshot('./docs/ui-ux-review/shots/admin-settings_maintenance.png');
console.log(JSON.stringify(info, null, 1));
await c.close();
process.exit(0);
