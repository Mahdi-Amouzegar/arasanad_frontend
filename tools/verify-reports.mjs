import { connect, sleep } from './cdp.mjs';
const c = await connect(9222, { urlIncludes: 'arasanad.ir' });
await c.bringToFront();
const r = await c.evaluate(`(async () => {
  const token = localStorage.getItem('arasanad_token');
  const get = async (p) => {
    const res = await fetch('https://api.arasanad.ir/api/v1' + p, { headers: { Authorization: 'Bearer ' + token } });
    return res.status;
  };
  return {
    overview: await get('/admin/reports/overview'),
    orders: await get('/admin/reports/orders'),
    projects: await get('/admin/reports/projects'),
    customers: await get('/admin/reports/customers'),
    analytics: await get('/admin/reports/analytics'),
  };
})()`);
console.log(JSON.stringify(r));
await c.close();
process.exit(0);
