/**
 * Batch 13 — UAT متمرکز کد تازه روی بیلد Productionمانند (Tooltip / FlowRail / ارقام فارسی).
 * پشتهٔ سبک ایزوله: استاتیک 3001 + Chrome Headless 9336 (بدون Worker)؛ نشستها لمس نمیشوند.
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, sleep } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out');
const REPORTS = path.resolve(ROOT, '..', 'arasanad_backend', 'docs/ui-ux-review/batch13');
const SHOTS = path.join(REPORTS, 'after');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROFILE = path.resolve(ROOT, '..', '.uat-tmp', 'b13-focus-profile');
const PORT = 9336;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain', '.xml': 'application/xml', '.webmanifest': 'application/manifest+json' };
const server = createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  let f = path.join(OUT, p);
  if (p.endsWith('/')) f = path.join(f, 'index.html');
  if (existsSync(f) && statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!existsSync(f)) { res.statusCode = 404; res.end('not found'); return; }
  res.setHeader('content-type', MIME[path.extname(f)] ?? 'application/octet-stream');
  res.end(readFileSync(f));
});
const out = { measuredAt: new Date().toISOString(), method: 'isolated static export + real CDP input events', cases: {} };
let chrome, cdp;
try {
  await new Promise((r) => server.listen(3001, '127.0.0.1', r));
  chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`, '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--window-size=1440,900', '--lang=fa-IR', 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i += 1) { try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(1000) }); if (r.ok) break; } catch { /* wait */ } await sleep(300); }
  cdp = await connect(PORT, { fallbackToFirst: true });
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Network.setBlockedURLs', { urls: ['*worldtimeapi*', '*timeapi.io*', '*fonts.googleapis*', '*fonts.gstatic*'] }).catch(() => {});
  const errors = [];
  cdp.on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.text ?? ''));
  cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error') errors.push((p.args || []).map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 200)); });

  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: 'http://localhost:3001/dev/components/' });
  await cdp.waitReady({ attempts: 40 });
  await sleep(1000);
  const anchor = await cdp.evaluate(`(() => { const a=[...document.querySelectorAll('span.tooltip-anchor[role=button]')].find(e=>e.querySelector('time[datetime]')); if(!a)return null; a.scrollIntoView({block:'center'}); const r=a.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2,label:a.textContent.trim().slice(0,60)}; })()`);
  out.cases.tooltip = { anchor };
  if (anchor) {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: anchor.x, y: anchor.y }); await sleep(350);
    out.cases.tooltip.hover = await cdp.evaluate(`(() => { const t=document.querySelector('[role=tooltip]'); if(!t)return null; const r=t.getBoundingClientRect(); return {text:t.textContent.slice(0,90),popover:t.getAttribute('popover'),within:r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1}; })()`);
    await cdp.screenshot(path.join(SHOTS, 'after-uat-tooltip-hover-1440.png'));
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: anchor.x, y: anchor.y, button: 'left', clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: anchor.x, y: anchor.y, button: 'left', clickCount: 1 });
    await sleep(350);
    out.cases.tooltip.pinned = await cdp.evaluate(`(() => { const t=document.querySelector('[role=tooltip]'); return t?{text:t.textContent.slice(0,90),popover:t.getAttribute('popover')}:null; })()`);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await sleep(300);
    out.cases.tooltip.afterEscape = await cdp.evaluate(`document.querySelectorAll('[role=tooltip]').length`);
    if (out.cases.tooltip.afterEscape > 0) {
      await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 6, y: 6, button: 'left', clickCount: 1 });
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 6, y: 6, button: 'left', clickCount: 1 });
      await sleep(250);
    }
    out.cases.tooltip.afterOutside = await cdp.evaluate(`document.querySelectorAll('[role=tooltip]').length`);
    out.cases.tooltip.pass = Boolean(out.cases.tooltip.hover?.popover === 'manual' && out.cases.tooltip.hover?.within && out.cases.tooltip.pinned?.popover === 'manual' && out.cases.tooltip.afterEscape === 0 && out.cases.tooltip.afterOutside === 0);
  }
  out.cases.flowRail = await cdp.evaluate(`(() => { const r=document.querySelector('.flow-rail'); const s=[...document.querySelectorAll('.flow-rail__step')]; if(!r)return{exists:false}; const before=r.getBoundingClientRect().top; scrollTo(0,500); const after=r.getBoundingClientRect().top; s[2]?.click(); return {exists:true, sticky:Math.abs(before-after)<10, count:s.length, numbers:s.map(x=>x.querySelector('.flow-rail__num')?.textContent), active:document.querySelector('.flow-rail__step[data-active=true]')?.textContent.trim().slice(0,40), anchors:['ds-flow-1','ds-flow-2','ds-flow-3'].map(id=>Boolean(document.getElementById(id)))}; })()`);
  out.cases.persianDigits = await cdp.evaluate(`(() => { const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT); const bad=[]; let n; while((n=w.nextNode())){const t=n.nodeValue||''; if(/[0-9]/.test(t)&&/[\\u0600-\\u06FF]/.test(t)&&!/^self\\.__next_f/.test(t.trim())) bad.push(t.trim().slice(0,60)); if(bad.length>=5)break;} return {bad, faPresent:/[۰-۹]/.test(document.body.innerText||'')}; })()`);
  await cdp.screenshot(path.join(SHOTS, 'after-uat-showcase-1440.png'));
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.send('Page.navigate', { url: 'http://localhost:3001/dev/components/' });
  await cdp.waitReady({ attempts: 30 }); await sleep(800);
  out.cases.mobile = await cdp.evaluate(`(() => ({overflowX:document.documentElement.scrollWidth>document.documentElement.clientWidth+1, rail:document.querySelectorAll('.flow-rail').length, steps:document.querySelectorAll('.flow-rail__step').length, hintHidden:getComputedStyle(document.querySelector('.flow-rail__hint')||document.body).display}))()`);
  await cdp.screenshot(path.join(SHOTS, 'after-uat-showcase-390.png'));
  out.consoleErrors = errors;
} catch (e) { out.fatal = String(e?.stack ?? e); }
finally {
  try { await cdp?.close(); } catch { /* ignore */ }
  try { chrome?.kill(); } catch { /* ignore */ }
  try { server.close(); } catch { /* ignore */ }
  writeFileSync(path.join(REPORTS, 'focus-uat-report.json'), JSON.stringify(out, null, 2));
  console.log('[b13-focus]', JSON.stringify(out, null, 1).slice(0, 2600));
}
