import { connect, sleep } from './cdp.mjs';
const c = await connect(9222, { urlIncludes: 'arasanad.ir' });
await c.bringToFront();
const r = await c.evaluate(`(async () => {
  const token = localStorage.getItem('arasanad_token');
  const api = 'https://api.arasanad.ir/api/v1';
  const patch = (v, msg) => fetch(api + '/admin/settings', {
    method: 'PATCH',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ settings: { 'site.maintenanceMode': v, 'site.maintenanceMessage': msg } }),
  }).then((x) => x.status);
  const cfg = () => fetch(api + '/site/config').then((x) => x.json()).then((j) => j.data.maintenance);
  const write = () => fetch(api + '/projects', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'probe' }),
  }).then((x) => x.status);
  const out = { before: await cfg() };
  out.on = await patch('1', 'به‌روزرسانی کوتاه — UAT');
  out.during = await cfg();
  out.writeDuring = await write();
  out.off = await patch('0', '');
  out.after = await cfg();
  return out;
})()`);
console.log(JSON.stringify(r, null, 1));
await c.close();
process.exit(0);
