/**
 * Batch 13 — UAT تولتیپ تاریخ نسبی روی نشست واقعی (CDP 9224)، بدون ناوبری/Reset.
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, sleep } from './cdp.mjs';

const REPORTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'arasanad_backend', 'docs/ui-ux-review/batch13');
const out = { measuredAt: new Date().toISOString(), port: 9224, method: 'real CDP mouse/keyboard on existing customer session', steps: {} };
let cdp;
try {
  cdp = await connect(9224, { urlIncludes: 'arasanad.ir' });
  await cdp.send('Runtime.enable');
  await cdp.waitReady({ attempts: 10 }).catch(() => null);
  const anchor = await cdp.evaluate(`(() => { const a=[...document.querySelectorAll('span.tooltip-anchor[role=button], [aria-haspopup=dialog][role=button]')].find(e=>e.querySelector('time[datetime]')); if(!a)return null; const r=a.getBoundingClientRect(); a.scrollIntoView({block:'center'}); const r2=a.getBoundingClientRect(); return {x:r2.left+r2.width/2,y:r2.top+r2.height/2,label:a.textContent.trim().slice(0,60)}; })()`);
  out.anchor = anchor;
  if (anchor) {
    await sleep(300);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: anchor.x, y: anchor.y });
    await sleep(400);
    out.steps.hover = await cdp.evaluate(`(() => { const t=document.querySelector('[role=tooltip]'); if(!t)return null; const r=t.getBoundingClientRect(); return {text:t.textContent.slice(0,90), popover:t.getAttribute('popover'), placement:t.dataset.placement, within:r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1}; })()`);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: anchor.x, y: anchor.y, button: 'left', clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: anchor.x, y: anchor.y, button: 'left', clickCount: 1 });
    await sleep(350);
    out.steps.pinned = await cdp.evaluate(`(() => { const t=document.querySelector('[role=tooltip]'); return t?{text:t.textContent.slice(0,90),popover:t.getAttribute('popover')}:null; })()`);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await sleep(250);
    out.steps.afterEscapeOnPinned = await cdp.evaluate(`document.querySelectorAll('[role=tooltip]').length`);
    // بازگشایی مجدد برای آزمایش بستن با کلیک بیرون
    if (out.steps.afterEscapeOnPinned === 0) {
      await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: anchor.x, y: anchor.y, button: 'left', clickCount: 1 });
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: anchor.x, y: anchor.y, button: 'left', clickCount: 1 });
      await sleep(300);
    }
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 6, y: 6, button: 'left', clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 6, y: 6, button: 'left', clickCount: 1 });
    await sleep(250);
    out.steps.afterOutside = await cdp.evaluate(`document.querySelectorAll('[role=tooltip]').length`);
    out.pass = Boolean(out.steps.hover?.popover === 'manual' && out.steps.hover?.within && out.steps.afterEscapeOnPinned === 0 && out.steps.pinned?.popover === 'manual' && out.steps.afterOutside === 0);
  }
} catch (e) { out.fatal = String(e).slice(0, 250); }
finally {
  try { await cdp?.close(); } catch { /* ignore */ }
  writeFileSync(path.join(REPORTS, 'tooltip-session-uat-report.json'), JSON.stringify(out, null, 2));
  console.log('[b13-tooltip-session]', JSON.stringify(out, null, 1).slice(0, 1400));
}
