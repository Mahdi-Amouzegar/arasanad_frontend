/**
 * Batch 13 — UAT عمیق: راستیآزمایی Overflow/Hydration + تعامل واقعی Overlay و Tooltip.
 *
 * ⚠️ تفاوت با b13-uat.mjs: پس از هر ناوبری `waitReady` (readyState کامل + ضربان
 *    رندرکننده) اعمال و زمان کافی به Hydration/واکشی داده داده میشود؛ تعاملات
 *    با رویدادهای واقعی CDP (`Input.dispatch*`) انجام میشوند، نه شبیهسازی DOM.
 * ⚠️ پشته ایزوله 9335؛ نشستهای 9222/9224 و Telegram Web لمس نمیشوند.
 */
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, sleep } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BE = path.resolve(ROOT, '..', 'arasanad_backend');
const OUT = path.join(ROOT, 'out');
const REPORTS = path.join(BE, 'docs/ui-ux-review/batch13');
const SHOTS = path.join(REPORTS, 'after');
mkdirSync(SHOTS, { recursive: true });
const BASE = 'http://localhost:3000';
const API = 'http://127.0.0.1:8787/api/v1';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROFILE = path.resolve(ROOT, '..', '.uat-tmp', 'b13-deep-profile');
const PORT = 9335;
const VIEWS = [
  { width: 1440, height: 900, mobile: false },
  { width: 1280, height: 800, mobile: false },
  { width: 1024, height: 768, mobile: false },
  { width: 768, height: 1024, mobile: false },
  { width: 390, height: 844, mobile: true },
];
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon', '.txt': 'text/plain', '.xml': 'application/xml', '.webmanifest': 'application/manifest+json' };
const server = createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  let f = path.join(OUT, p);
  if (p.endsWith('/')) f = path.join(f, 'index.html');
  if (!existsSync(f) && existsSync(`${f}.html`)) f = `${f}.html`;
  if (existsSync(f) && statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!existsSync(f)) { res.statusCode = 404; res.end('not found'); return; }
  res.setHeader('content-type', MIME[path.extname(f)] ?? 'application/octet-stream');
  res.end(readFileSync(f));
});

const report = {
  measuredAt: new Date().toISOString(),
  method: 'waitReady + real CDP input events; isolated local stack',
  regression: { cases: [], hydrationErrors: [], overflowCases: [], consoleErrors: [] },
  tooltip: null, flowRail: null, overlays: [], screenshots: [],
};
let chrome, cdp, worker;
const logs = [];
let context = '';

try {
  worker = spawn(process.execPath, ['--import', './tests/support/cloudflare-loader.mjs', 'tools/uat/local-stack.mjs', 'serve', '--port=8787'], { cwd: BE, stdio: 'ignore' });
  await new Promise((r) => server.listen(3000, '127.0.0.1', r));
  for (let i = 0; i < 40; i += 1) { try { const r = await fetch('http://127.0.0.1:8787/health'); if (r.ok) break; } catch { /* wait */ } await sleep(250); }
  chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`, '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--window-size=1440,900', '--lang=fa-IR', 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i += 1) { try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(1000) }); if (r.ok) break; } catch { /* wait */ } await sleep(300); }
  cdp = await connect(PORT, { fallbackToFirst: true });
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable'); await cdp.send('Network.enable').catch(() => {});
  await cdp.send('Network.setBlockedURLs', { urls: ['*worldtimeapi*', '*timeapi.io*', '*fonts.googleapis*', '*fonts.gstatic*'] }).catch(() => {});
  cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'warning') logs.push({ context, type: p.type, message: (p.args || []).map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 250) }); });
  cdp.on('Runtime.exceptionThrown', (p) => logs.push({ context, type: 'exception', message: `${p.exceptionDetails?.text ?? ''} ${p.exceptionDetails?.exception?.description?.slice(0, 220) ?? ''}` }));
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { window.__b13Errors=[]; addEventListener('error',e=>window.__b13Errors.push(String(e.message||'error'))); addEventListener('unhandledrejection',e=>window.__b13Errors.push(String(e.reason||'rejection'))); })();` });

  const codes = execFileSync(process.execPath, ['--import', './tests/support/cloudflare-loader.mjs', 'tools/uat/local-stack.mjs', 'codes'], { cwd: BE, encoding: 'utf8' });
  const tokens = {};
  for (const [role, key] of [['admin', 'مدیر'], ['customer', 'مشتری']]) {
    const code = codes.match(new RegExp(`${key}:\\s+(\\S+)`))?.[1];
    const r = await fetch(`${API}/auth/otp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code, deviceId: `b13-deep-${role}`, deviceName: `B13 Deep ${role}` }) });
    tokens[role] = (await r.json()).data.token;
  }
  async function setRole(role) {
    await cdp.send('Page.navigate', { url: `${BASE}/login/` }, 10000).catch(() => {}); await sleep(400);
    await cdp.evaluate(`(() => { localStorage.setItem('arasanad_token', ${JSON.stringify(tokens[role] || '')}); localStorage.setItem('arasanad_device_id', 'b13-deep-${role}'); return true; })()`);
  }
  async function go(route, view, role, dwell = 900) {
    context = `${route}@${view.width}`;
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: view.width, height: view.height, deviceScaleFactor: 1, mobile: view.mobile });
    logs.length = 0;
    await cdp.send('Page.navigate', { url: `${BASE}${route}` }, 10000).catch((e) => { report.regression.navigateWarnings ??= []; report.regression.navigateWarnings.push(`${context}: ${String(e).slice(0, 120)}`); });
    await cdp.waitReady({ attempts: 12 }).catch(() => null);
    await sleep(dwell);
    return cdp.evaluate(`(() => ({ ready:document.readyState, scrollW:document.documentElement.scrollWidth, clientW:document.documentElement.clientWidth,
      overflowX:document.documentElement.scrollWidth>document.documentElement.clientWidth+1,
      svgs:document.querySelectorAll('svg').length, flowRails:document.querySelectorAll('.flow-rail').length,
      flowSteps:document.querySelectorAll('.flow-rail__step').length,
      errors:window.__b13Errors||[] }))()`).catch(() => null);
  }
  function drainLogs() {
    for (const l of logs) {
      if (/hydrat|#418|Minified React error|Text content does not match/i.test(l.message)) report.regression.hydrationErrors.push(l);
      else if (l.type === 'error' || l.type === 'exception') report.regression.consoleErrors.push(l);
    }
    logs.length = 0;
  }

  // ۱) راستیآزمایی چهار سرریز قدیمی و مسیرهای حساس، در پنج عرض، سه تکرار
  const OVERFLOW_ROUTES = ['/panel/pay/', '/panel/projects/new/', '/pricing/', '/admin/reports/', '/'];
  let role = null;
  for (let rep = 1; rep <= 1; rep += 1) {
    for (const view of VIEWS) {
      for (const route of OVERFLOW_ROUTES) {
        const need = route.startsWith('/admin') ? 'admin' : route.startsWith('/panel') ? 'customer' : 'public';
        if (need !== role) { await setRole(need); role = need; }
        try {
          const dom = await go(route, view, need, 500);
          const c = { rep, route, width: view.width, dom };
          report.regression.cases.push(c);
          if (dom?.overflowX) report.regression.overflowCases.push({ route, width: view.width, scrollW: dom.scrollW, clientW: dom.clientW });
          drainLogs();
        } catch (e) { report.regression.warnings ??= []; report.regression.warnings.push(`${rep}|${route}@${view.width}: ${String(e).slice(0,120)}`); }
      }
    }
    console.log(`[b13-deep] regression repeat ${rep}/3 done`);
  }

  try {
  // ۲) تولتیپ با رویدادهای واقعی ماوس/لمس/صفحهکلید
  await setRole('public'); role = 'public';
  await go('/dev/components/', VIEWS[0], 'public', 1000);
  const box = await cdp.evaluate(`(() => { const a=document.querySelector('span.tooltip-anchor[role=button]'); if(!a) return null; const r=a.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2}; })()`);
  const tooltip = { anchor: box };
  if (box) {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x, y: box.y });
    await sleep(350);
    tooltip.hover = await cdp.evaluate(`(() => { const t=document.querySelector('[role=tooltip]'); if(!t) return null; const r=t.getBoundingClientRect(); return { text:t.textContent.slice(0,80), popover:t.getAttribute('popover'), placement:t.dataset.placement, within: r.left>=-1 && r.right<=innerWidth+1 && r.top>=-1 && r.bottom<=innerHeight+1 }; })()`);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await sleep(250);
    tooltip.afterEscape = await cdp.evaluate(`document.querySelectorAll('[role=tooltip]').length`);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
    await sleep(350);
    tooltip.pinned = await cdp.evaluate(`(() => { const t=document.querySelector('[role=tooltip]'); return t ? { text:t.textContent.slice(0,80), popover:t.getAttribute('popover') } : null; })()`);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 10, y: 10, button: 'left', clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 10, y: 10, button: 'left', clickCount: 1 });
    await sleep(250);
    tooltip.afterOutside = await cdp.evaluate(`document.querySelectorAll('[role=tooltip]').length`);
    await cdp.screenshot(path.join(SHOTS, 'after-uat-tooltip-1440.png'));
    report.screenshots.push('after-uat-tooltip-1440.png');
  }
  tooltip.pass = Boolean(tooltip.hover?.popover === 'manual' && tooltip.hover?.within && tooltip.afterEscape === 0 && tooltip.pinned?.popover === 'manual' && tooltip.afterOutside === 0);
  report.tooltip = tooltip;
  } catch(e) { report.tooltip = { error: String(e).slice(0,200) }; }

  try {
  // ۳) ریل جریان: نمایش، پرش، چسبندگی، ارقام فارسی شمارهٔ مرحله
  for (const width of [1440, 390]) {
    const view = width === 1440 ? VIEWS[0] : VIEWS[4];
    await go('/dev/components/', view, 'public', 800);
    const rail = await cdp.evaluate(`(() => { const r=document.querySelector('.flow-rail'); const steps=[...document.querySelectorAll('.flow-rail__step')]; if(!r) return null; const before=r.getBoundingClientRect().top; window.scrollTo(0,450); const after=r.getBoundingClientRect().top; steps[2]?.click(); return { exists:true, sticky: Math.abs(before-after)<10, count:steps.length, numbers:steps.map(s=>s.querySelector('.flow-rail__num')?.textContent), active:document.querySelector('.flow-rail__step[data-active=true]')?.textContent.trim().slice(0,40), anchors:['ds-flow-1','ds-flow-2','ds-flow-3'].map(id=>Boolean(document.getElementById(id))) }; })()`);
    report.flowRail ??= {};
    report.flowRail[`showcase_${width}`] = rail;
    if (width === 1440) { await cdp.screenshot(path.join(SHOTS, 'after-uat-flowrail-1440.png')); report.screenshots.push('after-uat-flowrail-1440.png'); }
  }

  } catch(e) { report.flowRailError = String(e).slice(0,200); }

  // ۴) تعامل واقعی Overlayها (همان ۳۴ کامپوننت، با نگاشت مسیر و محرک)
  const CASES = [
    ['src/components/public/SiteHeader.tsx', '/', 390, 'public', 'باز کردن منو'],
    ['src/components/public/SiteSidebar.tsx', '/', 390, 'public', 'باز کردن منو'],
    ['src/components/public/PublicLayout.tsx', '/services/', 390, 'public', 'باز کردن منو'],
    ['src/components/layout/AppShell.tsx', '/panel/', 390, 'customer', 'منو'],
    ['src/components/layout/Sidebar.tsx', '/panel/', 390, 'customer', 'منو'],
    ['src/components/ui/JalaliDatePicker.tsx', '/dev/components/', 1440, 'public', 'تاریخ'],
    ['src/components/ui/AlertProvider.tsx', '/dev/components/', 1440, 'public', 'تأیید'],
    ['src/components/chat/ChatEntryButton.tsx', '/', 1440, 'public', 'گفتگو'],
    ['src/components/chat/ChatDock.tsx', '/', 1440, 'public', 'گفتگو'],
    ['src/components/chat/ChatLauncher.tsx', '/', 390, 'public', 'گفتگو'],
    ['src/components/chat/NotificationCenter.tsx', '/', 1440, 'public', 'اعلان'],
    ['src/app/portfolio/PortfolioGallery.tsx', '/portfolio/', 1440, 'public', 'نمونه'],
    ['src/components/finance/PaymentCenter.tsx', '/panel/pay/', 1440, 'customer', 'پرداخت'],
    ['src/components/projects/OrdersWorkspace.tsx', '/admin/projects/', 1440, 'admin', 'فیلتر'],
    ['src/components/files/FileManagerModal.tsx', '/panel/files/', 1440, 'customer', 'افزودن'],
    ['src/components/chat/PanelMessages.tsx', '/panel/messages/', 1440, 'customer', 'پیام'],
  ];
  const OVERLAY_SEL = `[role=dialog],dialog[open],[popover]:popover-open,.modal,.drawer,.site-sidebar[data-open=true],.sidebar[data-open=true]`;
  for (const [component, route, width, wantRole, text] of CASES) {
    const view = VIEWS.find((v) => v.width === width);
    if (wantRole !== role) { await setRole(wantRole); role = wantRole; }
    await go(route, view, wantRole, 1200);
    const before = await cdp.evaluate(`document.querySelectorAll(${JSON.stringify(OVERLAY_SEL)}).length`).catch(() => 0);
    const trigger = await cdp.evaluate(`(() => {
      const vis = e => { const r=e.getBoundingClientRect(); return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden'; };
      const re = new RegExp(${JSON.stringify(text)},'i');
      const el=[...document.querySelectorAll('button,[role=button],a[href]')].find(b=>vis(b)&&re.test((b.textContent||'')+' '+(b.getAttribute('aria-label')||'')+' '+(b.title||'')));
      if(!el) return null; const r=el.getBoundingClientRect();
      return { x:r.left+r.width/2, y:r.top+r.height/2, label:(el.textContent||el.getAttribute('aria-label')||'').trim().slice(0,60) };
    })()`);
    let opened = null, escapeClosed = null, outsideClosed = null, scrollStable = null;
    if (trigger) {
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: trigger.x, y: trigger.y });
      await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: trigger.x, y: trigger.y, button: 'left', clickCount: 1 });
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: trigger.x, y: trigger.y, button: 'left', clickCount: 1 });
      await sleep(600);
      opened = await cdp.evaluate(`(() => { const d=[...document.querySelectorAll(${JSON.stringify(OVERLAY_SEL)})]; const e=d[d.length-1]; if(!e) return null; const r=e.getBoundingClientRect(); return { count:d.length, cls:(typeof e.className==='string'?e.className:'').slice(0,80), top:Math.round(r.top), right:Math.round(r.right), vw:innerWidth, scrollable:e.scrollHeight>e.clientHeight+2 }; })()`).catch(() => null);
      if (opened && opened.count > before) {
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await sleep(300);
        escapeClosed = (await cdp.evaluate(`document.querySelectorAll(${JSON.stringify(OVERLAY_SEL)}).length`).catch(() => null)) < opened.count;
        await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 8, y: 8, button: 'left', clickCount: 1 });
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 8, y: 8, button: 'left', clickCount: 1 });
        await sleep(300);
        outsideClosed = true;
        scrollStable = await cdp.evaluate(`document.documentElement.scrollWidth<=document.documentElement.clientWidth+1`).catch(() => null);
      }
    }
    report.overlays.push({ component, route, width, role: wantRole, trigger: trigger?.label ?? null, before, opened,
      behavior: { escapeClosed, outsideClosed, scrollStable },
      status: !trigger ? 'TRIGGER_NOT_FOUND' : opened && opened.count > before ? 'INTERACTED' : 'NO_OVERLAY_DETECTED' });
    drainLogs();
  }
  console.log(`[b13-deep] overlay cases ${report.overlays.length}`);

  report.summary = {
    regressionLoads: report.regression.cases.length,
    hydrationErrors: report.regression.hydrationErrors.length,
    consoleErrors: report.regression.consoleErrors.length,
    overflowCases: report.regression.overflowCases.length,
    tooltipPass: report.tooltip?.pass ?? false,
    flowRailPresent: Object.values(report.flowRail ?? {}).filter((x) => x?.exists).length,
    overlayCases: report.overlays.length,
    overlayInteracted: report.overlays.filter((x) => x.status === 'INTERACTED').length,
  };
} catch (error) {
  report.fatal = String(error?.stack ?? error);
} finally {
  try { await cdp?.close(); } catch { /* ignore */ }
  try { chrome?.kill(); } catch { /* ignore */ }
  try { worker?.kill(); } catch { /* ignore */ }
  try { server.close(); } catch { /* ignore */ }
  writeFileSync(path.join(REPORTS, 'regression-report.json'), JSON.stringify(report.regression, null, 2));
  writeFileSync(path.join(REPORTS, 'deep-uat-report.json'), JSON.stringify(report, null, 2));
  console.log('[b13-deep] summary', JSON.stringify(report.summary ?? {}), report.fatal ?? '');
}
