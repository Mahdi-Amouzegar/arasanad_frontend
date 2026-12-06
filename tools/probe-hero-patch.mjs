import { connect, sleep } from './cdp.mjs';
const c = await connect(9222, { urlIncludes: 'arasanad.ir' });
await c.bringToFront();
await c.navigate('https://arasanad.ir/admin/settings/');
await sleep(2500);
const r = await c.evaluate(`(async () => {
  const token = localStorage.getItem('arasanad_token');
  const call = async (method, body) => {
    const res = await fetch('https://api.arasanad.ir/api/v1/admin/settings', {
      method,
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    let j = null; try { j = await res.json(); } catch {}
    return { status: res.status, err: j?.error?.message ?? null, mode: j?.data?.settings?.['site.heroMode'] ?? null };
  };
  const minimal = await call('PATCH', { settings: { 'site.heroMode': 'live' } });
  const afterMin = await call('GET');
  const back = await call('PATCH', { settings: { 'site.heroMode': 'demo' } });
  const full = await call('PATCH', { settings: { 'site.heroMode': 'live', 'site.heroDemoPaused': '' } });
  const afterFull = await call('GET');
  await call('PATCH', { settings: { 'site.heroMode': 'demo', 'site.heroDemoPaused': '' } });
  return { minimal, modeAfterMinimal: afterMin.mode, back, full, modeAfterFull: afterFull.mode };
})()`);
console.log(JSON.stringify(r, null, 1));
await c.close();
process.exit(0);
