import { connect, sleep } from './cdp.mjs';
const c = await connect(9222, { urlIncludes: 'arasanad.ir' });
await c.bringToFront();
const r = await c.evaluate(`(async () => {
  const token = localStorage.getItem('arasanad_token');
  const p = await fetch('https://api.arasanad.ir/api/v1/admin/settings', {
    method: 'PATCH',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ settings: { 'site.maintenanceMode': '0', 'site.maintenanceMessage': '' } }),
  }).then((x) => x.status);
  const cfg = await fetch('https://api.arasanad.ir/api/v1/site/config').then((x) => x.json());
  return { patch: p, maintenance: cfg.data.maintenance, heroMode: cfg.data.heroMode };
})()`);
console.log(JSON.stringify(r));
await c.close();
process.exit(0);
