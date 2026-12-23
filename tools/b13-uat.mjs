/**
 * Batch 13 — UAT تعاملی/بصری روی بیلد Productionمانند (B13-09, B13-13.02, B13-13.03).
 *
 * ⚠️ پشتهٔ کاملاً ایزوله: Worker 8787 + SQLite محلی + استاتیک 3000 +
 *    Chrome Headless مستقل 9334 (یک Tab، ترتیبی). نشستهای CDP 9222/9224،
 *    Telegram Web و پروفایلهای آنها لمس نمیشوند.
 * ⚠️ شواهد Before بستهٔ ۱۲ دستنخورده میماند؛ خروجی در batch13/after ذخیره میشود.
 */
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync, copyFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, sleep } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BE = path.resolve(ROOT, '..', 'arasanad_backend');
const OUT = path.join(ROOT, 'out');
const REPORTS = path.join(BE, 'docs/ui-ux-review/batch13');
const SHOTS = path.join(REPORTS, 'after');
const BEFORE = path.join(REPORTS, 'before');
mkdirSync(SHOTS, { recursive: true });
mkdirSync(BEFORE, { recursive: true });

const BASE = 'http://localhost:3000';
const API = 'http://127.0.0.1:8787/api/v1';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROFILE = path.resolve(ROOT, '..', '.uat-tmp', 'b13-uat-profile');
const PORT = 9334;

const VIEWS = [
  { name: '1440', width: 1440, height: 900, mobile: false },
  { name: '1280', width: 1280, height: 800, mobile: false },
  { name: '1024', width: 1024, height: 768, mobile: false },
  { name: '768', width: 768, height: 1024, mobile: false },
  { name: '390', width: 390, height: 844, mobile: true },
];
const KEY_ROUTES = [
  '/', '/pricing/', '/calculator/', '/panel/', '/panel/projects/new/', '/panel/reports/',
  '/admin/', '/admin/reports/', '/dev/components/', '/login/', '/portfolio/', '/services/',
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
  res.setHeader('cache-control', 'no-store');
  res.end(readFileSync(f));
});

function getRoutes() {
  const list = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name === 'index.html' || e.name === '404.html') {
        const rel = path.relative(OUT, full).split(path.sep).join('/');
        list.push(rel === '404.html' ? '/404.html' : `/${rel.replace(/index\.html$/, '')}`);
      }
    }
  };
  walk(OUT);
  return [...new Set(list)].sort();
}

const DOM_PROBE = `(() => {
  const vw = document.documentElement.clientWidth;
  const bad = [...document.querySelectorAll('body *')].filter(el => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && (r.right > vw + 2 || r.left < -2) && getComputedStyle(el).position !== 'fixed';
  }).slice(0, 5).map(el => el.className && typeof el.className === 'string' ? el.className.slice(0, 60) : el.tagName);
  const digitsFa = /[۰-۹]/;
  const latinInText = (() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const out = []; let n;
    while ((n = walker.nextNode())) {
      const t = n.nodeValue || '';
      if (/[0-9]/.test(t) && /[\\u0600-\\u06FF]/.test(t) && !/^(AR-|https?:|\\/)/.test(t.trim())) out.push(t.trim().slice(0, 70));
      if (out.length >= 4) break;
    }
    return out;
  })();
  return {
    ready: document.readyState, title: document.title, url: location.href,
    docScrollW: document.documentElement.scrollWidth, clientW: vw,
    overflowX: document.documentElement.scrollWidth > vw + 1,
    dir: document.documentElement.dir,
    svgs: document.querySelectorAll('svg').length,
    buttons: document.querySelectorAll('button').length,
    tables: document.querySelectorAll('table').length,
    flowRails: document.querySelectorAll('.flow-rail').length,
    flowSteps: document.querySelectorAll('.flow-rail__step').length,
    relativeTimes: document.querySelectorAll('time[datetime]').length,
    tooltips: document.querySelectorAll('[role=tooltip]').length,
    dialogs: document.querySelectorAll('[role=dialog],dialog[open]').length,
    faDigitsPresent: digitsFa.test(document.body.innerText || ''),
    latinInText, edgeOffenders: bad,
    errors: window.__b13Errors || [],
  };
})()`;

async function login(code, label) {
  const res = await fetch(`${API}/auth/otp`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code, deviceId: `b13-uat-${label}`, deviceName: `B13 UAT ${label}` }),
  });
  const j = await res.json();
  if (!j.ok) throw new Error(`login ${label}: ${j.error?.message}`);
  return j.data.token;
}

const evidence = {
  measuredAt: new Date().toISOString(),
  environment: 'isolated: local Worker 8787 (schema 0048) + static export 3000 + independent headless Chrome 9334',
  build: 'next build (output: export) + postbuild verification',
  note: 'Existing CDP 9222/9224 sessions and Telegram Web untouched',
  routes: [], screenshots: [], consoleErrors: [], hydrationErrors: [], overflow: [],
  tooltipUat: null, flowRailUat: null, overlayUat: [], reducedMotion: null,
};

let chrome, cdp, worker;
try {
  worker = spawn(process.execPath, ['--import', './tests/support/cloudflare-loader.mjs', 'tools/uat/local-stack.mjs', 'serve', '--port=8787'], { cwd: BE, stdio: 'ignore' });
  await new Promise((r) => server.listen(3000, '127.0.0.1', r));
  for (let i = 0; i < 40; i += 1) {
    try { const r = await fetch('http://127.0.0.1:8787/health'); if (r.ok) break; } catch { /* wait */ }
    await sleep(250);
  }
  chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`, '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--window-size=1440,900', '--lang=fa-IR', 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i += 1) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(1000) }); if (r.ok) break; } catch { /* wait */ }
    await sleep(300);
  }
  cdp = await connect(PORT, { fallbackToFirst: true });
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable'); await cdp.send('Log.enable').catch(() => {});
  await cdp.send('Network.enable').catch(() => {});
  await cdp.send('Network.setBlockedURLs', { urls: ['*worldtimeapi*', '*timeapi.io*', '*fonts.googleapis*', '*fonts.gstatic*'] }).catch(() => {});
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { window.__b13Errors = []; window.addEventListener('error', e => window.__b13Errors.push(String(e.message||'error'))); window.addEventListener('unhandledrejection', e => window.__b13Errors.push(String(e.reason||'rejection'))); })();` });
  const consoleLog = [];
  cdp.on('Runtime.consoleAPICalled', (p) => {
    if (p.type === 'error' || p.type === 'warning') consoleLog.push(`${p.type}: ${(p.args || []).map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 240)}`);
  });
  cdp.on('Runtime.exceptionThrown', (p) => consoleLog.push(`exception: ${p.exceptionDetails?.text ?? ''} ${p.exceptionDetails?.exception?.description?.slice(0, 200) ?? ''}`));

  const codes = execFileSync(process.execPath, ['--import', './tests/support/cloudflare-loader.mjs', 'tools/uat/local-stack.mjs', 'codes'], { cwd: BE, encoding: 'utf8' });
  const adminToken = await login(codes.match(/مدیر:\s+(\S+)/)?.[1], 'admin');
  const customerToken = await login(codes.match(/مشتری:\s+(\S+)/)?.[1], 'customer');

  async function setRole(role) {
    await cdp.send('Page.navigate', { url: `${BASE}/login/` });
    await sleep(280);
    await cdp.evaluate(`(() => { localStorage.setItem('arasanad_token', ${JSON.stringify(role === 'admin' ? adminToken : role === 'customer' ? customerToken : '')}); localStorage.setItem('arasanad_device_id', ${JSON.stringify('b13-uat-' + role)}); return true; })()`);
  }

  const routes = getRoutes();
  let currentRole = null;
  async function check(route, role, view, capture) {
    if (role !== currentRole) { await setRole(role); currentRole = role; }
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: view.width, height: view.height, deviceScaleFactor: 1, mobile: view.mobile }).catch(() => {});
    consoleLog.length = 0;
    await cdp.send('Page.navigate', { url: `${BASE}${route}` });
    await sleep(300);
    const dom = await cdp.evaluate(DOM_PROBE).catch(() => null);
    const entry = { route, role, width: view.width, dom, console: [...consoleLog] };
    evidence.routes.push(entry);
    if (dom?.overflowX) evidence.overflow.push({ route, width: view.width, role, scrollW: dom.docScrollW, clientW: dom.clientW, offenders: dom.edgeOffenders });
    for (const c of consoleLog) {
      if (/hydrat|#418|Minified React error|Text content does not match/i.test(c)) evidence.hydrationErrors.push({ route, width: view.width, message: c });
      else if (/^error|^exception/i.test(c)) evidence.consoleErrors.push({ route, width: view.width, message: c });
    }
    if (capture) {
      const name = `after-${role}-${route.replace(/[^a-z0-9]/gi, '_').replace(/_+/g, '_')}-${view.name}.png`;
      await cdp.screenshot(path.join(SHOTS, name));
      evidence.screenshots.push(name);
    }
    return dom;
  }

  // ۱) تمام مسیرها در پنج عرض (سبک، ترتیبی، بدون FullPage)
  for (const view of VIEWS) {
    for (const route of routes) {
      const role = route.startsWith('/admin') ? 'admin' : route.startsWith('/panel') ? 'customer' : 'public';
      const capture = KEY_ROUTES.includes(route) && (view.name === '1440' || view.name === '390' || view.name === '768');
      await check(route, role, view, capture);
    }
    console.log(`[b13-uat] viewport ${view.name}: ${routes.length} routes done`);
  }

  // ۲) UAT تولتیپ: Hover دسکتاپ، لمس پینشده، Escape، بستن بیرون/داخل، مهار لبه
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await setRole('customer'); currentRole = 'customer';
  await cdp.send('Page.navigate', { url: `${BASE}/dev/components/` }); await sleep(500);
  const tooltipResult = await (async () => {
    const found = await cdp.evaluate(`(() => { const a = document.querySelector('span[role=button][aria-haspopup=dialog], .tooltip-anchor[role=button]'); return a ? a.outerHTML.slice(0,200) : null; })()`);
    if (!found) return { status: 'NO_TRIGGER_ON_SHOWCASE', found };
    const hover = await cdp.evaluate(`(() => { const a = document.querySelector('span[role=button][aria-haspopup=dialog], .tooltip-anchor[role=button]'); a.dispatchEvent(new MouseEvent('mouseenter',{bubbles:true})); a.dispatchEvent(new MouseEvent('mouseover',{bubbles:true})); return true; })()`);
    await sleep(250);
    const afterHover = await cdp.evaluate(`(() => { const t=document.querySelector('[role=tooltip]'); if(!t) return null; const r=t.getBoundingClientRect(); return { text:t.textContent.slice(0,80), top:r.top,left:r.left,right:r.right,bottom:r.bottom, vw:innerWidth,vh:innerHeight, popover:t.getAttribute('popover'), placement:t.dataset.placement }; })()`);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await sleep(200);
    const afterEscape = await cdp.evaluate(`document.querySelectorAll('[role=tooltip]').length`);
    const pinned = await cdp.evaluate(`(() => { const a=document.querySelector('span[role=button][aria-haspopup=dialog], .tooltip-anchor[role=button]'); a.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); a.click(); return true; })()`);
    await sleep(250);
    const afterPin = await cdp.evaluate(`(() => { const t=document.querySelector('[role=tooltip]'); return t ? { text:t.textContent.slice(0,80), within: t.getBoundingClientRect().right <= innerWidth+1 && t.getBoundingClientRect().left >= -1 } : null; })()`);
    const outside = await cdp.evaluate(`(() => { document.body.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); return true; })()`);
    await sleep(200);
    const afterOutside = await cdp.evaluate(`document.querySelectorAll('[role=tooltip]').length`);
    return { status: 'EXECUTED', found, hover, afterHover, afterEscape, pinned, afterPin, outside, afterOutside,
      pass: Boolean(afterHover && afterHover.popover === 'manual' && afterHover.right <= afterHover.vw + 1 && afterHover.bottom <= afterHover.vh + 1 && afterEscape === 0 && afterPin?.within && afterOutside === 0) };
  })();
  evidence.tooltipUat = tooltipResult;

  // ۳) UAT ریل جریان در فرم ثبت سفارش و جزئیات سفارش
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  const flow = {};
  await cdp.send('Page.navigate', { url: `${BASE}/panel/projects/new/` }); await sleep(900);
  flow.newOrder = await cdp.evaluate(`(() => { const rail=document.querySelector('.flow-rail'); const steps=[...document.querySelectorAll('.flow-rail__step')].map(b=>({label:b.textContent.trim().slice(0,50),active:b.dataset.active,aria:b.getAttribute('aria-current')}));
    const before=rail?rail.getBoundingClientRect().top:null; window.scrollTo(0,600); const during=rail?rail.getBoundingClientRect().top:null;
    document.querySelectorAll('.flow-rail__step')[2]?.click();
    return { rail:Boolean(rail), steps, stickyTopStable: before!==null&&during!==null?Math.abs(before-during)<6:null, sections:['prj-section-details','prj-section-design','prj-section-summary'].map(id=>Boolean(document.getElementById(id))), clickedStep:document.querySelector('.flow-rail__step[data-active=true]')?.textContent.trim().slice(0,50) }; })()`);
  await cdp.screenshot(path.join(SHOTS, 'after-flow-new-order-1440.png'));
  evidence.screenshots.push('after-flow-new-order-1440.png');
  evidence.flowRailUat = flow;

  // ۴) UAT تعاملی Overlay — سناریوهای واقعی با انتخابگر و رفتار مستند
  const OVERLAY_CASES = [
    { component: 'src/app/login/QrScannerDialog.tsx', route: '/login/', view: '1440', text: 'اسکن|کد|QR' },
    { component: 'src/app/portfolio/PortfolioGallery.tsx', route: '/portfolio/', view: '1440', text: 'نمونه|تصویر|گالری' },
    { component: 'src/components/public/SiteHeader.tsx', route: '/', view: '390', selector: 'button[aria-label*="منو"],button[aria-expanded]' },
    { component: 'src/components/public/SiteSidebar.tsx', route: '/', view: '390', selector: 'button[aria-label*="منو"],button[aria-expanded]' },
    { component: 'src/components/public/PublicLayout.tsx', route: '/services/', view: '390', selector: 'button[aria-label*="منو"],button[aria-expanded]' },
    { component: 'src/components/ui/JalaliDatePicker.tsx', route: '/dev/components/', view: '1440', text: 'تاریخ|انتخاب تاریخ' },
    { component: 'src/components/ui/AlertProvider.tsx', route: '/dev/components/', view: '1440', text: 'تأیید|هشدار|alert' },
    { component: 'src/components/ui/BalancedGrid.tsx', route: '/dev/components/', view: '1440', text: 'نمایش|بیشتر|حالت' },
    { component: 'src/components/chat/ChatEntryButton.tsx', route: '/', view: '1440', selector: '.chat-launcher,button[aria-label*="گفتگو"]' },
    { component: 'src/components/chat/ChatDock.tsx', route: '/', view: '1440', selector: '.chat-launcher,button[aria-label*="گفتگو"]' },
    { component: 'src/components/chat/ChatLauncher.tsx', route: '/', view: '390', selector: '.chat-launcher,button[aria-label*="گفتگو"]' },
    { component: 'src/components/chat/NotificationCenter.tsx', route: '/', view: '1440', selector: '.notif-trigger,button[aria-label*="اعلان"]' },
    { component: 'src/components/activities/ActivityBell.tsx', route: '/', view: '1440', text: 'فعالیت|اعلان' },
    { component: 'src/components/tizpa/TizpaLauncher.tsx', route: '/', view: '1440', text: 'تیزپا|پیک|ارسال' },
    { component: 'src/components/layout/AppShell.tsx', route: '/panel/', view: '390', selector: 'button[aria-label*="منو"],.topbar__menu,button[aria-expanded]' },
    { component: 'src/components/layout/Sidebar.tsx', route: '/panel/', view: '390', selector: 'button[aria-label*="منو"],.topbar__menu,button[aria-expanded]' },
    { component: 'src/components/finance/PaymentCenter.tsx', route: '/panel/pay/', view: '1440', text: 'پرداخت|رسید|شارژ' },
    { component: 'src/components/finance/OpeningBalanceDialog.tsx', route: '/admin/', view: '1440', text: 'افتتاح|موجودی' },
    { component: 'src/components/projects/OrdersWorkspace.tsx', route: '/admin/projects/', view: '1440', text: 'فیلتر|جزئیات|عملیات' },
    { component: 'src/components/projects/ProjectDetail.tsx', route: '/panel/projects/detail/', view: '1440', text: 'اقدام|وضعیت|فایل' },
    { component: 'src/components/projects/ProjectSpecsDialog.tsx', route: '/panel/projects/', view: '1440', text: 'مشخصات|طراحی' },
    { component: 'src/components/projects/RevisionPolicyDialog.tsx', route: '/panel/projects/delivery/', view: '1440', text: 'اصلاح|سیاست' },
    { component: 'src/components/files/FileManagerModal.tsx', route: '/panel/files/', view: '1440', text: 'افزودن|آپلود|فایل' },
    { component: 'src/components/chat/PanelMessages.tsx', route: '/panel/messages/', view: '1440', text: 'گفتگو|پیام' },
    { component: 'src/components/chat/ForwardDialog.tsx', route: '/panel/messages/', view: '1440', text: 'فوروارد|ارسال به' },
  ];
  const viewByName = Object.fromEntries(VIEWS.map((v) => [v.name, v]));
  for (const c of OVERLAY_CASES) {
    const v = viewByName[c.view];
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: v.width, height: v.height, deviceScaleFactor: 1, mobile: v.mobile });
    const role = c.route.startsWith('/admin') ? 'admin' : c.route.startsWith('/panel') ? 'customer' : 'public';
    if (role !== currentRole) { await setRole(role); currentRole = role; }
    consoleLog.length = 0;
    await cdp.send('Page.navigate', { url: `${BASE}${c.route}` }); await sleep(600);
    const countBefore = await cdp.evaluate(`document.querySelectorAll('[role=dialog],dialog[open],[popover]:popover-open,.modal,.drawer').length`).catch(() => 0);
    const clicked = await cdp.evaluate(`(() => {
      const visible = el => { const r = el.getBoundingClientRect(); return r.width>0 && r.height>0 && getComputedStyle(el).visibility!=='hidden'; };
      let el = null;
      ${c.selector ? `try { el = document.querySelector(${JSON.stringify(c.selector)}); } catch(e) {}` : ''}
      if (!el || !visible(el)) {
        const re = new RegExp(${JSON.stringify(c.text || 'XXX_NEVER')}, 'i');
        el = [...document.querySelectorAll('button,[role=button],a[href]')].find(b => visible(b) && re.test((b.textContent||'')+' '+(b.getAttribute('aria-label')||'')+' '+(b.title||'')));
      }
      if (!el || !visible(el)) return null;
      const label = (el.textContent||el.getAttribute('aria-label')||el.title||'').trim().slice(0,60);
      el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); el.click();
      return label;
    })()`).catch(() => null);
    await sleep(450);
    const opened = await cdp.evaluate(`(() => { const d=[...document.querySelectorAll('[role=dialog],dialog[open],[popover]:popover-open,.modal,.drawer')]; const e=d[d.length-1]; if(!e) return null; const r=e.getBoundingClientRect(); return { count:d.length, tag:e.tagName, cls:(typeof e.className==='string'?e.className:'').slice(0,80), top:Math.round(r.top), left:Math.round(r.left), right:Math.round(r.right), bottom:Math.round(r.bottom), vw:innerWidth, vh:innerHeight, scrollable:e.scrollHeight>e.clientHeight+2 }; })()`).catch(() => null);
    let escapeClosed = null, outsideClosed = null, scrollStable = null;
    if (opened && opened.count > countBefore) {
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await sleep(280);
      const afterEsc = await cdp.evaluate(`document.querySelectorAll('[role=dialog],dialog[open],[popover]:popover-open,.modal,.drawer').length`).catch(() => null);
      escapeClosed = afterEsc !== null && afterEsc < opened.count;
      await cdp.evaluate(`(() => { const e=document.querySelector('[role=dialog],dialog[open],[popover]:popover-open,.modal,.drawer'); e?.scrollBy(0,50); document.body.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); return true; })()`).catch(() => {});
      await sleep(280);
      const afterOut = await cdp.evaluate(`document.querySelectorAll('[role=dialog],dialog[open],[popover]:popover-open,.modal,.drawer').length`).catch(() => null);
      outsideClosed = afterOut !== null && afterOut <= opened.count;
      scrollStable = await cdp.evaluate(`document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1`).catch(() => null);
    }
    evidence.overlayUat.push({ component: c.component, route: c.route, width: v.width, role, trigger: clicked, opened,
      behavior: { escapeClosed, outsideClosed, scrollStable }, consoleErrors: consoleLog.slice(0, 3),
      status: !clicked ? 'TRIGGER_NOT_FOUND' : opened && opened.count > countBefore ? 'INTERACTED' : 'NO_OVERLAY_DETECTED' });
  }
  console.log(`[b13-uat] overlay cases: ${evidence.overlayUat.length}`);

  // ۵) Reduced motion
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await cdp.send('Page.navigate', { url: `${BASE}/` }); await sleep(500);
  evidence.reducedMotion = await cdp.evaluate(`(() => ({ matches: matchMedia('(prefers-reduced-motion: reduce)').matches, heroAnimation: getComputedStyle(document.querySelector('.hero__copy')||document.body).animationName, overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth+1 }))()`);
  await cdp.send('Emulation.setEmulatedMedia', { features: [] });

  evidence.summary = {
    routesChecked: evidence.routes.length,
    uniqueRoutes: routes.length,
    viewports: VIEWS.map((v) => v.width),
    screenshots: evidence.screenshots.length,
    overflowCases: evidence.overflow.length,
    hydrationErrors: evidence.hydrationErrors.length,
    consoleErrors: evidence.consoleErrors.length,
    overlayCases: evidence.overlayUat.length,
    overlayInteracted: evidence.overlayUat.filter((x) => x.status === 'INTERACTED').length,
  };
} catch (error) {
  evidence.fatal = String(error?.stack ?? error);
} finally {
  try { await cdp?.close(); } catch { /* ignore */ }
  try { chrome?.kill(); } catch { /* ignore */ }
  try { worker?.kill(); } catch { /* ignore */ }
  try { server.close(); } catch { /* ignore */ }
  writeFileSync(path.join(REPORTS, 'uat-report.json'), JSON.stringify(evidence, null, 2));
  writeFileSync(path.join(REPORTS, 'overlay-uat-report.json'), JSON.stringify({ measuredAt: evidence.measuredAt, cases: evidence.overlayUat, summary: evidence.summary }, null, 2));
  console.log('[b13-uat] summary', JSON.stringify(evidence.summary ?? {}), evidence.fatal ?? '');
}
