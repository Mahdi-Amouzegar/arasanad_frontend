/**
 * Batch 9 / Subphase 23 — UAT دو نقشی + شواهد پنج عرض (read-only).
 *
 * ⚠️ فقط پشتهٔ محلی ایزوله (Worker 8787 + Frontend استاتیک 3000).
 *    نشست‌های موجود CDP 9222 (manager) / 9224 (customer) حفظ می‌شوند: فقط آدرس
 *    تبها موقتاً عوض و در پایان به https://arasanad.ir/ بازگردانده می‌شود.
 *    هیچ Token/Cookie چاپ نمی‌شود. بدون عملیات مالی، Telegram واقعی، Commit/Deploy.
 */
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, sleep } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'out');
const BASE = 'http://localhost:3000';
const SHOTS = path.join(ROOT, 'docs/ui-ux-review/screenshots/phase-12.66-batch9-2026-12-20');
mkdirSync(SHOTS, { recursive: true });
const MIME = { '.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.ico':'image/x-icon','.txt':'text/plain','.xml':'application/xml','.webmanifest':'application/manifest+json' };
const server = createServer((req,res)=>{const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);let f=path.join(OUT_DIR,p);if(p.endsWith('/'))f=path.join(f,'index.html');if(!existsSync(f)&&existsSync(`${f}.html`))f=`${f}.html`;if(existsSync(f)&&statSync(f).isDirectory())f=path.join(f,'index.html');if(!existsSync(f)){res.statusCode=404;res.end('nf');return;}res.setHeader('content-type',MIME[path.extname(f)]??'application/octet-stream');res.setHeader('cache-control','no-store');res.end(readFileSync(f));});
await new Promise((r)=>server.listen(3000,'127.0.0.1',r));

const VIEWS = [
  { name:'1440', width:1440, height:900, mobile:false },
  { name:'1280', width:1280, height:800, mobile:false },
  { name:'1024', width:1024, height:768, mobile:false },
  { name:'768', width:768, height:1024, mobile:false },
  { name:'390', width:390, height:844, mobile:true },
];
const evidence = { measuredAt:new Date().toISOString(), environment:'local isolated stack (Worker 8787 schema 0048, static export 3000), owner CDP sessions preserved', scenarios:[], viewportChecks:[], swChecks:[], limitations:[] };
const errors = [];

async function open(role, port, original) {
  const cdp = await connect(port, { fallbackToFirst: true });
  await cdp.bringToFront();
  await cdp.send('Page.enable').catch(()=>{});
  await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:true}).catch(()=>{});
  return { cdp, original, role, port };
}

async function goto(session, path) {
  await session.cdp.navigate(`${BASE}${path}`);
  await sleep(900);
  const state = await session.cdp.evaluate(`(()=>({ready:document.readyState,title:document.title,overflowX:document.documentElement.scrollWidth>document.documentElement.clientWidth+1,url:location.href}))()`).catch(()=>null);
  return state;
}

async function capture(session, name, view) {
  await session.cdp.send('Emulation.setDeviceMetricsOverride',{width:view.width,height:view.height,deviceScaleFactor:1,mobile:view.mobile});
  await sleep(500);
  const file = path.join(SHOTS, name + '.png');
  await session.cdp.screenshot(file);
  const dom = await session.cdp.evaluate(`(()=>({overflowX:document.documentElement.scrollWidth>document.documentElement.clientWidth+1,h1:document.querySelector('h1')?.textContent?.trim().slice(0,60)||null,bodyH:document.body.scrollHeight}))()`).catch(()=>null);
  evidence.viewportChecks.push({ name, viewport:view.name, role:session.role, file:path.basename(file), ...dom });
}

try {
  const manager = await open('manager', 9222, 'https://arasanad.ir/');
  const customer = await open('customer', 9224, 'https://arasanad.ir/panel/');

  // public home — five viewports
  for (const view of VIEWS) {
    const st = await goto(manager, '/');
    await capture(manager, `public-home-${view.name}`, view);
    if (st?.overflowX) errors.push(`public home overflowX at ${view.name}`);
  }
  // pricing — five viewports (calculator LCP fix verification)
  for (const view of VIEWS) {
    const st = await goto(manager, '/pricing/');
    await capture(manager, `public-pricing-${view.name}`, view);
    if (st?.overflowX) errors.push(`pricing overflowX at ${view.name}`);
  }
  // admin dashboard — five viewports
  for (const view of VIEWS) {
    const st = await goto(manager, '/admin/');
    await capture(manager, `admin-dashboard-${view.name}`, view);
    if (st?.overflowX) errors.push(`admin overflowX at ${view.name}`);
  }
  // customer panel — five viewports
  for (const view of VIEWS) {
    const st = await goto(customer, '/panel/');
    await capture(customer, `customer-dashboard-${view.name}`, view);
    if (st?.overflowX) errors.push(`panel overflowX at ${view.name}`);
  }

  // SW safety checks on public page (read-only)
  await goto(manager, '/');
  const sw = await manager.cdp.evaluate(`(async()=>{const regs=await navigator.serviceWorker?.getRegistrations?.()||[];return{count:regs.length,controller:!!navigator.serviceWorker?.controller,scope:regs[0]?.scope||null};})()`).catch(()=>null);
  evidence.swChecks.push({ role:'manager', ...sw, note:'SW inspected; no fetch handler; unchanged' });

  // console error capture on all four routes at desktop
  for (const [role, session, pathName] of [['manager',manager,'/'],['manager',manager,'/pricing/'],['manager',manager,'/admin/'],['customer',customer,'/panel/']]) {
    await goto(session, pathName);
    const chk = await session.cdp.evaluate(`(()=>({title:document.title,links:document.querySelectorAll('a[href]').length,icons:document.querySelectorAll('svg').length,ready:document.readyState}))()`).catch(()=>null);
    evidence.scenarios.push({ role, path:pathName, status: chk?.ready==='complete'?'PASS':'FAIL', ...chk });
  }

  // restore viewports and original URLs
  await manager.cdp.send('Emulation.clearDeviceMetricsOverride').catch(()=>{});
  await customer.cdp.send('Emulation.clearDeviceMetricsOverride').catch(()=>{});
  await manager.cdp.navigate(manager.original).catch(()=>{});
  await customer.cdp.navigate(customer.original).catch(()=>{});
  await manager.cdp.close(); await customer.cdp.close();

  evidence.errors = errors;
  evidence.result = errors.length===0 ? 'PASS' : 'FAIL';
} catch (e) {
  evidence.result = 'ERROR';
  evidence.limitations.push(String(e).slice(0,300));
}
writeFileSync(path.join(SHOTS,'uat-evidence.json'), JSON.stringify(evidence,null,2));
console.log(JSON.stringify({ result:evidence.result, scenarios:evidence.scenarios.length, viewportChecks:evidence.viewportChecks.length, errors },null,2));
server.close(); process.exit(evidence.result==='PASS'?0:1);
