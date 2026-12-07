import { connect, sleep } from './cdp.mjs';
const c = await connect(9222, { urlIncludes: 'arasanad.ir' });
await c.bringToFront();
await c.navigate('https://arasanad.ir/admin/projects/');
await sleep(3000);
const r = await c.evaluate(`(async () => {
  const token = localStorage.getItem('arasanad_token');
  const get = async (p) => {
    const res = await fetch('https://api.arasanad.ir/api/v1' + p, { headers: { Authorization: 'Bearer ' + token } });
    let j = null; try { j = await res.json(); } catch {}
    return { status: res.status, data: j?.data ?? null };
  };
  const list = await get('/projects?limit=50');
  const analytics = await get('/admin/reports/analytics');
  const finance = await get('/admin/reports/finance?period=month');
  const text = JSON.stringify(list.data ?? {});
  return {
    projectsStatus: list.status,
    count: Array.isArray(list.data?.projects) ? list.data.projects.length : (Array.isArray(list.data) ? list.data.length : null),
    hasEE0CE4: text.includes('EE0CE4'),
    analyticsStatus: analytics.status,
    financeStatus: finance.status,
    uiHasCode: document.body.innerText.includes('EE0CE4'),
  };
})()`);
console.log(JSON.stringify(r, null, 1));
await c.close();
process.exit(0);
