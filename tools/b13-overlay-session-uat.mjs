/**
 * Batch 13 — UAT تعاملی Overlay روی نشست واقعی مشتری (CDP 9224).
 *
 * ⚠️ بدون ناوبری، بدون Reset/Logout، بدون بستن تب، بدون ذخیرهٔ داده.
 *    هر پنجره پس از آزمایش با Escape/کلیک بیرون بسته میشود تا نشست به حالت اول برگردد.
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, sleep } from './cdp.mjs';

const REPORTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'arasanad_backend', 'docs/ui-ux-review/batch13');
const SEL = `[role=dialog],dialog[open],[popover]:popover-open,.modal,.drawer,.notif-center__panel,.chat-dock,.site-sidebar[data-open=true]`;
const CASES = [
  { component: 'src/components/chat/NotificationCenter.tsx', text: 'اعلان' },
  { component: 'src/components/chat/ChatEntryButton.tsx', text: 'گفتگو' },
  { component: 'src/components/chat/ChatDock.tsx', text: 'گفتگو' },
  { component: 'src/components/layout/AppShell.tsx', text: 'منو' },
  { component: 'src/components/layout/Sidebar.tsx', text: 'منو' },
  { component: 'src/components/tizpa/TizpaLauncher.tsx', text: 'تیزپا' },
];
const out = { measuredAt: new Date().toISOString(), port: 9224, method: 'real CDP input events on existing customer session; no navigation', cases: [] };
let cdp;
try {
  cdp = await connect(9224, { urlIncludes: 'arasanad.ir' });
  await cdp.send('Runtime.enable');
  await cdp.waitReady({ attempts: 10 }).catch(() => null);
  out.startUrl = await cdp.evaluate('location.href');
  for (const c of CASES) {
    const entry = { component: c.component, text: c.text };
    try {
      entry.before = await cdp.evaluate(`document.querySelectorAll(${JSON.stringify(SEL)}).length`);
      const trigger = await cdp.evaluate(`(() => {
        const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden';};
        const re=new RegExp(${JSON.stringify(c.text)},'i');
        const el=[...document.querySelectorAll('button,[role=button],a[href]')].find(b=>vis(b)&&re.test((b.textContent||'')+' '+(b.getAttribute('aria-label')||'')+' '+(b.title||'')));
        if(!el)return null;const r=el.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,label:(el.textContent||el.getAttribute('aria-label')||'').trim().slice(0,60)};
      })()`);
      entry.trigger = trigger?.label ?? null;
      if (trigger) {
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: trigger.x, y: trigger.y });
        await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: trigger.x, y: trigger.y, button: 'left', clickCount: 1 });
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: trigger.x, y: trigger.y, button: 'left', clickCount: 1 });
        await sleep(500);
        entry.opened = await cdp.evaluate(`(() => { const d=[...document.querySelectorAll(${JSON.stringify(SEL)})]; const e=d[d.length-1]; if(!e)return null; const r=e.getBoundingClientRect(); return {count:d.length, cls:(typeof e.className==='string'?e.className:'').slice(0,70), top:Math.round(r.top), right:Math.round(r.right), vw:innerWidth}; })()`);
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await sleep(250);
        entry.afterEscape = await cdp.evaluate(`document.querySelectorAll(${JSON.stringify(SEL)}).length`);
        await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 6, y: 6, button: 'left', clickCount: 1 });
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 6, y: 6, button: 'left', clickCount: 1 });
        await sleep(250);
        entry.afterOutside = await cdp.evaluate(`document.querySelectorAll(${JSON.stringify(SEL)}).length`);
        entry.overflowX = await cdp.evaluate(`document.documentElement.scrollWidth>document.documentElement.clientWidth+1`);
        entry.status = entry.opened && entry.opened.count > entry.before ? 'INTERACTED' : 'NO_OVERLAY_DETECTED';
      } else entry.status = 'TRIGGER_NOT_FOUND';
    } catch (e) { entry.error = String(e).slice(0, 180); entry.status = 'ERROR'; }
    out.cases.push(entry);
  }
  out.endUrl = await cdp.evaluate('location.href');
} catch (e) { out.fatal = String(e).slice(0, 250); }
finally {
  try { await cdp?.close(); } catch { /* ignore */ }
  writeFileSync(path.join(REPORTS, 'overlay-session-uat-report.json'), JSON.stringify(out, null, 2));
  console.log('[b13-overlay-session]', JSON.stringify(out.cases.map((c) => ({ c: c.component.split('/').pop(), s: c.status, t: c.trigger, open: c.opened?.count, esc: c.afterEscape })), null, 1));
}
