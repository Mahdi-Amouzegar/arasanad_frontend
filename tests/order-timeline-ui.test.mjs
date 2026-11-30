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
const backend = join(frontend, '..', 'arasanad_backend');
const readFront = (rel) => readFileSync(join(frontend, rel), 'utf8');
const readBack = (rel) => readFileSync(join(backend, rel), 'utf8');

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
  assert.match(tooltip, /document\.addEventListener\('pointerdown', closeOnOutside\)/);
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
  assert.match(orderTimeline, /onStepAction\?\.\(step, index\) === true\) return/);
  assert.match(orderTimeline, /activity=\$\{encodeURIComponent\(target\.activityId\)\}/);
  assert.match(
    orderTimeline,
    /const prefix = role === 'admin' \? 'admin' : 'panel'/,
  );
  assert.match(orderTimeline, /if \(!isStageInteractive\(step\)\) return/);
});

test('OT04: admin step-2 action resolves only the server-provided set_quote action', () => {
  assert.match(detail, /onStepAction=\{handleTimelineStepAction\}/);
  assert.match(
    detail,
    /if \(role !== 'admin' \|\| step\.id !== 'quote' \|\| step\.status !== 'current'\) return false/,
  );
  assert.match(detail, /item\.kind === 'button' && item\.intent === 'set_quote'/);
  assert.match(detail, /setActiveAction\(quoteAction\)/);
  assert.match(
    detail,
    /title: 'اقدام در دسترس نیست'/,
  );
  // Existing button path stays intact.
  assert.match(detail, /onClick=\{\(\) => setActiveAction\(item\)\}/);
});

test('OT05: backend contract — event type, real id and role-compatible href', () => {
  const actions = readBack('src/lib/project-actions.ts');
  const finance = readBack('src/db/finance-queries.ts');
  const activity = readBack('src/lib/activity.ts');
  assert.match(activity, /'project\.created'/);
  assert.match(activity, /title: 'سفارش ثبت شد'/);
  assert.match(finance, /event_type = 'project\.created'/);
  assert.match(finance, /facts\.initialActivityId = row\.activity_id/);
  assert.match(actions, /id: 'review_waiting_link'/);
  assert.match(actions, /operationsHref\(role, projectId, finance\?\.initialActivityId\)/);
  assert.match(
    actions,
    /const base = role === 'admin' \? '\/admin\/projects\/operations\/' : '\/panel\/projects\/operations\/'/,
  );
});
