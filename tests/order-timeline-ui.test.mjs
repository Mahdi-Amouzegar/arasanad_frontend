/**
 * Order Timeline — interaction separation, tooltip reuse and role wiring.
 * Structural assertions are backed by compiled-component rendering in
 * timeline-ui.test.mjs and by pure-helper tests in order-workflow.test.mjs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const frontend = fileURLToPath(new URL('..', import.meta.url));
const readFront = (rel) => readFileSync(join(frontend, rel), 'utf8');

const timeline = readFront('src/components/ui/Timeline.tsx');
const orderTimeline = readFront('src/components/projects/OrderTimeline.tsx');
const detail = readFront('src/components/projects/ProjectDetail.tsx');
const tooltip = readFront('src/components/ui/Tooltip.tsx');
const css = readFront('src/styles/timeline.css');

test('OT01: title tooltip reuses the site Tooltip instead of a new styled tooltip', () => {
  assert.match(timeline, /import \{ Tooltip \} from '\.\/Tooltip'/);
  assert.match(timeline, /descriptionMode\?: 'tooltip' \| 'inline' \| 'none'/);
  assert.match(timeline, /const mode =/);
  assert.match(timeline, /mode === 'tooltip' && step\.description/);
  assert.match(timeline, /<Tooltip label=\{step\.description\}>/);
  assert.doesNotMatch(timeline, /role="tooltip"/);
  assert.doesNotMatch(timeline, /createPortal/);
  assert.match(css, /\.timeline__body > \.tooltip-anchor/);
  assert.match(tooltip, /onMouseLeave=\{hide\}/);
  assert.match(tooltip, /onClick=\{togglePin\}/);
  // Batch 13 / B13-04.02: تولتیپ مشترک ارتقا یافت (لایهٔ بالا، Escape، تکیبودن، لمس پینشده).
  assert.match(tooltip, /'pointerdown', closeOnPointer, true/);
  assert.match(tooltip, /event\.key === 'Escape'/);
  assert.match(tooltip, /popover="manual"/);
  assert.match(tooltip, /aria-describedby=\{position \? id : undefined\}/);
  assert.match(tooltip, /role=\{pinnable \? 'button' : undefined\}/);
  assert.match(tooltip, /onKeyDown=\{onKeyDown\}/);
});

test('OT02: title and marker are separate controls; no shared parent click handler', () => {
  assert.match(timeline, /onClick=\{\(\) => onStepClick\?\.\(step, index\)\}/);
  assert.match(timeline, /<span className="timeline__title">\{step\.title\}<\/span>/);
  assert.doesNotMatch(timeline, /<li[^>]*onClick/);
  assert.doesNotMatch(timeline, /<span className="timeline__body"[^>]*onClick/);
  assert.doesNotMatch(timeline, /onMouseEnter=\{\(\) =>/);
  // OrderTimeline relies on the generic default; no order-specific tooltip props.
  assert.doesNotMatch(orderTimeline, /descriptionTooltip|showDescriptions|descriptionMode/);
});

test('OT03: order timeline keeps marker navigation and absorbs admin dialog action', () => {
  assert.match(orderTimeline, /onStepAction\?\.\(step, index, target\) === true\) return/);
  assert.match(orderTimeline, /activity=\$\{encodeURIComponent\(target\.activityId\)\}/);
  assert.match(
    orderTimeline,
    /const prefix = role === 'admin' \? 'admin' : 'panel'/,
  );
  assert.match(orderTimeline, /if \(!isStageInteractive\(step\)\) return/);
});

test('OT04: admin step-2 action resolves only the server-provided set_quote action', () => {
  assert.match(detail, /onStepAction=\{handleTimelineStepAction\}/);
  assert.match(detail, /if \(role !== 'admin'\) return false/);
  assert.match(
    detail,
    /if \(step\.id !== 'quote' \|\| step\.status !== 'current'\) return false/,
  );
  assert.match(detail, /item\.kind === 'button' && item\.intent === 'set_quote'/);
  assert.match(detail, /setActiveAction\(quoteAction\)/);
  assert.match(
    detail,
    /title: 'اقدام در دسترس نیست'/,
  );
  // Existing button path stays intact.
  assert.match(detail, /onClick=\{\(\) => setActiveAction\(item\)\}/);
  // فاز ۱۲٫۴۶: هر مرحله که مقصدش پنجرهٔ تأیید است (بیعانه و تسویه) همان
  // اقدام واقعی approve_payment را باز می‌کند؛ قاعده عمومی، نه شرط یک مرحله.
  assert.match(detail, /if \(target\?\.kind === 'approve'\)/);
  assert.match(detail, /item\.kind === 'button' && item\.intent === 'approve_payment'/);
  assert.match(detail, /setActiveAction\(approveAction\)/);
});

test('OT05: frontend consumes the server-owned activity and action contracts', () => {
  const workflow = readFront('src/lib/order-workflow.ts');
  assert.match(workflow, /action\?\.id === 'review_waiting_link'/);
  assert.match(workflow, /action\.kind === 'link'/);
  assert.match(workflow, /searchParams\.get\('activity'\)/);
  assert.match(workflow, /stage\.id === 'quote' &&\s*role === 'customer'/);
  assert.match(detail, /item\.intent === 'set_quote'/);
  assert.match(orderTimeline, /activity=\$\{encodeURIComponent\(target\.activityId\)\}/);
  assert.match(
    orderTimeline,
    /const prefix = role === 'admin' \? 'admin' : 'panel'/,
  );
});

test('OT06: phase 12.39 marker routes reuse the existing payment link builder', () => {
  const workflow = readFront('src/lib/order-workflow.ts');
  const activityCard = readFront('src/components/activities/ActivityCard.tsx');
  const paymentCenter = readFront('src/lib/finance/payment-center.mjs');
  const paymentTypes = readFront('src/lib/finance/payment-center.d.mts');
  const api = readFront('src/lib/projects/api.ts');

  assert.match(workflow, /kind: 'payment'; stage: 'deposit'/);
  assert.match(workflow, /function completedMarkerTarget/);
  assert.match(workflow, /role === 'admin' && input\.quoteActivityId/);
  assert.match(workflow, /role === 'customer'\) return \{ kind: 'payment', stage: 'deposit' \}/);
  assert.match(orderTimeline, /import \{ orderPaymentHref \}/);
  assert.match(orderTimeline, /if \(target\.kind === 'payment'\)/);
  assert.match(orderTimeline, /orderPaymentHref\(project\.id, target\.stage\)/);
  assert.match(activityCard, /orderPaymentHref\(activity\.projectId, 'deposit'\)/);
  assert.doesNotMatch(activityCard, /href=\{`\/panel\/pay\/\?purpose=order/);
  assert.match(paymentCenter, /export function orderPaymentHref/);
  assert.match(paymentTypes, /export function orderPaymentHref/);
  assert.match(api, /quoteActivityId\?: string \| null/);
});

test('OT07: phase 12.41 completed-marker routing stays in the order layer', () => {
  const workflow = readFront('src/lib/order-workflow.ts');
  assert.match(workflow, /function completedMarkerTarget/);
  assert.match(workflow, /stepStatus !== 'completed'\) return null/);
  assert.match(workflow, /stageId === 'created' && input\.initialActivityId/);
  assert.match(workflow, /stageId === 'quote' && input\.quoteActivityId/);
  assert.match(workflow, /stageId === 'deposit' && input\.depositDeclaredActivityId/);
  assert.match(workflow, /depositDeclaredActivityId:\s*project\.depositDeclaredActivityId/);
  // The generic component still only forwards marker clicks; it knows no activity ids.
  assert.doesNotMatch(timeline, /activityId|operations/);
  assert.match(timeline, /onClick=\{\(\) => onStepClick\?\.\(step, index\)\}/);
});

test('OT08: phase 12.42 approval and in-progress markers keep one accessible control', () => {
  const workflow = readFront('src/lib/order-workflow.ts');
  const api = readFront('src/lib/projects/api.ts');

  // دو نگاشت تازه فقط در لایهٔ سفارش و با شناسهٔ واقعی سرور.
  assert.match(workflow, /stageId === 'deposit_confirmation' && input\.depositApprovedActivityId/);
  assert.match(workflow, /stage\.id === 'execution' &&/);
  assert.match(workflow, /stepStatus === 'current' &&/);
  assert.match(workflow, /role === 'customer' &&/);
  assert.match(workflow, /input\.inProgressActivityId/);
  assert.match(workflow, /depositApprovedActivityId:\s*project\.depositApprovedActivityId/);
  assert.match(workflow, /inProgressActivityId:\s*project\.inProgressActivityId/);
  assert.match(api, /depositApprovedActivityId\?: string \| null/);
  assert.match(api, /inProgressActivityId\?: string \| null/);

  // Marker تعاملی همان button معنایی است؛ span فقط برای مراحل غیرقابل کلیک.
  assert.match(timeline, /\{canClick \? \(\s*<button/);
  assert.match(timeline, /aria-label=\{`\$\{step\.title\}/);
  assert.match(timeline, /\) : \(\s*<span \{\.\.\.commonMarkerProps\}>\{marker\}<\/span>/);
  assert.match(timeline, /aria-current': isActive \? \('step' as const\) : undefined/);
  // کلیک فقط روی Marker؛ عنوان و Tooltip هندلر کلیک مشترک ندارند.
  assert.match(timeline, /onClick=\{\(\) => onStepClick\?\.\(step, index\)\}/);
  assert.doesNotMatch(timeline, /<li[^>]*onClick/);
  // تنها یک‌بار ناوبری: هندلر Marker به‌صورت مستقیم activate را صدا می‌زند.
  assert.match(orderTimeline, /const target = workflow\.targets\[step\.id\] \?\? \{ kind: 'none' as const \}/);
  assert.match(orderTimeline, /activate\(target\)/);
  assert.match(orderTimeline, /window\.location\.assign\(/);
  assert.doesNotMatch(orderTimeline, /addEventListener\('click'/);
});
