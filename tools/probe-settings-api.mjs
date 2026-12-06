import { openSession, sleep } from './uat-session.mjs';
const s = await openSession(9222, { urlIncludes: 'arasanad.ir' });
await s.page.goto('https://arasanad.ir/admin/settings/', { waitUntil: 'networkidle', timeout: 60000 });
await sleep(4000);
const out = await s.page.evaluate(async () => {
  const token = localStorage.getItem('arasanad_token');
  const call = async (path) => {
    const res = await fetch(`https://api.arasanad.ir/api/v1${path}`, { headers: { Authorization: `Bearer ${token}` } });
    let body = null; try { body = await res.json(); } catch {}
    return { status: res.status, keys: body?.data?.settings ? Object.keys(body.data.settings) : null, err: body?.error?.code ?? null };
  };
  const settings = await call('/admin/settings');
  const siteConfig = await fetch('https://api.arasanad.ir/api/v1/site/config').then(r => r.json()).catch(() => null);
  return {
    settings,
    heroMode: siteConfig?.data?.heroMode ?? null,
    order: siteConfig?.data?.order ?? null,
    domInputs: document.querySelectorAll('input,select,textarea').length,
    domFields: [...document.querySelectorAll('.field')].map(f => f.textContent?.trim()?.slice(0, 40)).slice(0, 20),
    skeletons: document.querySelectorAll('[class*="skeleton"]').length,
  };
});
console.log(JSON.stringify(out, null, 1));
await s.detach();
process.exit(0);
