import { connect, sleep } from './cdp.mjs';
const c = await connect(9222, { urlIncludes: 'arasanad.ir' });
await c.bringToFront();
await c.navigate('https://arasanad.ir/admin/settings/');
await sleep(3000);
const r = await c.evaluate(`(async () => {
  // رهگیری پاسخ PATCH تنظیمات
  const seen = [];
  const orig = window.fetch;
  window.fetch = async (...args) => {
    const res = await orig(...args);
    try {
      const url = String(args[0]);
      if (url.includes('/admin/settings')) {
        const clone = res.clone();
        let body = null; try { body = await clone.json(); } catch {}
        seen.push({ url, status: res.status, err: body?.error?.message ?? null, mode: body?.data?.settings?.['site.heroMode'] ?? null });
      }
    } catch {}
    return res;
  };
  const live = [...document.querySelectorAll('[aria-labelledby="hero-mode-label"] button')]
    .find((b) => b.textContent.includes('واقعی'));
  live.click();
  await new Promise((r) => setTimeout(r, 300));
  const submit = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'ذخیره تنظیمات');
  submit.click();
  await new Promise((r) => setTimeout(r, 3000));
  const bodyText = document.body.innerText;
  const alert = document.querySelector('.prj-alert')?.textContent?.trim() ?? null;
  window.fetch = orig;
  return { seen, alert, hasSuccess: bodyText.includes('به‌روز شد') };
})()`);
console.log(JSON.stringify(r, null, 1));
await c.close();
process.exit(0);
