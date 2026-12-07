import { connect, sleep } from './cdp.mjs';
const admin = await connect(9222, { urlIncludes: 'arasanad.ir' });
await admin.bringToFront();
const set = (v) => admin.evaluate(`(async () => {
  const token = localStorage.getItem('arasanad_token');
  const r = await fetch('https://api.arasanad.ir/api/v1/admin/settings', {
    method: 'PATCH',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ settings: { 'site.maintenanceMode': '${v}', 'site.maintenanceMessage': 'به‌روزرسانی کوتاه؛ تا یک ساعت آینده برمی‌گردیم.' } }),
  });
  return r.status;
})()`);
console.log('on', await set('1'));
await sleep(800);
await admin.navigate('https://arasanad.ir/faq/');
await sleep(2600);
const state = await admin.evaluate(`(() => ({
  screen: Boolean(document.querySelector('.maintenance-screen')),
  banner: Boolean(document.querySelector('.maintenance-banner')),
  text: document.querySelector('.maintenance-card')?.innerText?.slice(0, 120) ?? null,
}))()`);
await admin.screenshot('./docs/ui-ux-review/shots/maintenance_admin.png');
// نشست مشتری: صفحهٔ نگهداری
const customer = await connect(9224, { urlIncludes: 'arasanad.ir' });
await customer.bringToFront();
await customer.navigate('https://arasanad.ir/faq/');
await sleep(2600);
const custState = await customer.evaluate(`(() => ({
  screen: Boolean(document.querySelector('.maintenance-screen')),
  banner: Boolean(document.querySelector('.maintenance-banner')),
  text: document.querySelector('.maintenance-title')?.textContent ?? null,
}))()`);
await customer.screenshot('./docs/ui-ux-review/shots/maintenance_customer.png');
console.log(JSON.stringify({ admin: state, customer: custState }, null, 1));
console.log('off', await set('0'));
await sleep(600);
const after = await admin.evaluate(`fetch('https://api.arasanad.ir/api/v1/site/config').then(r=>r.json()).then(j=>j.data.maintenance)`);
console.log('final', JSON.stringify(after));
await customer.close();
await admin.close();
process.exit(0);
