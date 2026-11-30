/** تست لایهٔ اختصاصی گردش کار سفارش (جدا از کامپوننت پایه). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, '.test-build', 'workflow');
mkdirSync(outDir, { recursive: true });
writeFileSync(path.join(outDir, 'package.json'), JSON.stringify({ type: 'module' }));
execFileSync(
  process.execPath,
  [
    path.join(root, 'node_modules', 'typescript', 'bin', 'tsc'),
    'src/lib/order-workflow.ts',
    '--jsx', 'react-jsx',
    '--module', 'esnext', '--moduleResolution', 'bundler',
    '--target', 'ES2022', '--strict', '--skipLibCheck',
    '--rootDir', 'src', '--outDir', '.test-build/workflow',
  ],
  { cwd: root, stdio: 'pipe' },
);
const compiled = path.join(outDir, 'lib', 'order-workflow.js');
writeFileSync(
  compiled,
  readFileSync(compiled, 'utf8').replace("from './status'", "from './status.js'"),
);
const { buildOrderWorkflow, isStageInteractive, initialActivityIdFromActions } = await import(
  pathToFileURL(compiled).href
);

const project = (status, extra = {}) => ({
  id: 'p1', status, paymentMode: 'cash', updatedAt: '2026-01-01T00:00:00Z',
  deadlineAt: null, ...extra,
});
const ids = (steps) => steps.map((s) => s.id);
const byId = (steps, id) => steps.find((s) => s.id === id);

test('cash path includes deposit stages in the correct order', () => {
  const wf = buildOrderWorkflow(project('in_progress'), 'customer');
  assert.equal(wf.path, 'cash');
  assert.ok(ids(wf.steps).includes('deposit'));
  assert.ok(ids(wf.steps).includes('deposit_confirmation'));
  assert.equal(byId(wf.steps, 'execution').status, 'current');
  assert.equal(byId(wf.steps, 'deposit').status, 'completed');
  assert.equal(byId(wf.steps, 'final_payment').status, 'upcoming');
});

test('credit path removes every deposit stage and starts from execution', () => {
  const wf = buildOrderWorkflow(project('in_progress', { paymentMode: 'credit' }), 'admin');
  assert.equal(wf.path, 'credit');
  assert.ok(!ids(wf.steps).includes('deposit'));
  assert.ok(!ids(wf.steps).includes('deposit_confirmation'));
  assert.ok(!ids(wf.steps).includes('quote'));
  assert.equal(byId(wf.steps, 'execution').status, 'current');
});

test('declared-but-unapproved payment advances to confirmation stage', () => {
  const wf = buildOrderWorkflow(project('awaiting_deposit', {
    pendingPaymentStage: 'deposit', pendingActivityId: 'act-1',
  }), 'admin');
  assert.equal(byId(wf.steps, 'deposit').status, 'completed');
  assert.equal(byId(wf.steps, 'deposit_confirmation').status, 'current');
  assert.deepEqual(wf.targets.deposit_confirmation, { kind: 'operations', activityId: 'act-1' });
});

test('skipped stages are distinct from completed stages', () => {
  const wf = buildOrderWorkflow(project('in_progress', {
    skippedStages: ['deposit', 'deposit_confirmation'],
  }), 'customer');
  assert.equal(byId(wf.steps, 'deposit').status, 'skipped');
  assert.equal(byId(wf.steps, 'deposit_confirmation').status, 'skipped');
  assert.equal(byId(wf.steps, 'created').status, 'completed');
  assert.ok(!isStageInteractive(byId(wf.steps, 'final_payment')));
});

test('cancelled and cancel-requested orders have an explicit terminal stage', () => {
  const cancelled = buildOrderWorkflow(project('cancelled'), 'customer');
  assert.equal(byId(cancelled.steps, 'cancellation').status, 'cancelled');
  assert.ok(ids(cancelled.steps).includes('cancellation'));
  assert.ok(!byId(cancelled.steps, 'cancellation').disabled);
  const requested = buildOrderWorkflow(project('cancel_requested'), 'admin');
  assert.equal(byId(requested.steps, 'cancellation').status, 'current');
  assert.equal(requested.targets.cancellation.kind, 'anchor');
});

test('rejected payment is shown as an error, not as a completed step', () => {
  const wf = buildOrderWorkflow(project('awaiting_deposit', { rejectedPayment: true }), 'customer');
  assert.equal(byId(wf.steps, 'deposit').status, 'error');
});

test('role-specific titles and summary are provided', () => {
  const admin = buildOrderWorkflow(project('pending_review'), 'admin');
  const customer = buildOrderWorkflow(project('pending_review'), 'customer');
  assert.equal(byId(admin.steps, 'quote').title, 'تعیین نرخ بیعانه');
  assert.equal(byId(customer.steps, 'quote').title, 'انتظار تعیین نرخ');
  assert.equal(admin.summary.responsible, 'admin');
  assert.match(admin.summary.action, /مدیر/);
});

test('completed order shows a current completion step and no future steps', () => {
  const wf = buildOrderWorkflow(project('completed'), 'customer');
  assert.equal(byId(wf.steps, 'completed').status, 'current');
  assert.equal(wf.steps.filter((s) => s.status === 'upcoming').length, 0);
});

test('uncontrolled input does not throw', () => {
  const wf = buildOrderWorkflow({ status: 'future_unknown_status' }, 'customer');
  assert.ok(wf.steps.length > 0);
  assert.ok(wf.currentStep || wf.summary.title);
});

const registrationLink = (activityId) => [
  { id: 'review_waiting_link', kind: 'link', href: `/panel/projects/operations/?id=p1&activity=${activityId}` },
];

test('real registration activity id is read from the server link, never invented', () => {
  assert.equal(initialActivityIdFromActions(registrationLink('act-real-19')), 'act-real-19');
  assert.equal(
    initialActivityIdFromActions([{ id: 'other', kind: 'link', href: '/x?activity=nope' }]),
    null,
  );
  assert.equal(
    initialActivityIdFromActions([{ id: 'review_waiting_link', kind: 'button', href: '/x?activity=nope' }]),
    null,
  );
  assert.equal(initialActivityIdFromActions(registrationLink('')), null);
  assert.equal(initialActivityIdFromActions(undefined), null);
});

test('customer quote step points at the real registration card in operations', () => {
  const wf = buildOrderWorkflow(
    project('pending_review', { availableActions: registrationLink('act-real-19') }),
    'customer',
  );
  const quote = byId(wf.steps, 'quote');
  assert.equal(quote.status, 'current');
  assert.equal(quote.title, 'انتظار تعیین نرخ');
  assert.equal(quote.disabled, false);
  assert.ok(isStageInteractive(quote));
  assert.deepEqual(wf.targets.quote, { kind: 'operations', activityId: 'act-real-19' });
  assert.deepEqual(wf.summary.target, { kind: 'operations', activityId: 'act-real-19' });
});

test('admin quote step keeps its original anchor target', () => {
  const wf = buildOrderWorkflow(
    project('pending_review', { availableActions: registrationLink('act-real-19') }),
    'admin',
  );
  assert.deepEqual(wf.targets.quote, { kind: 'anchor', id: 'prj-actions' });
  assert.equal(byId(wf.steps, 'quote').status, 'current');
});

test('missing server link falls back to the previous anchor without a fake id', () => {
  const wf = buildOrderWorkflow(project('pending_review'), 'customer');
  assert.deepEqual(wf.targets.quote, { kind: 'anchor', id: 'prj-actions' });
});

test('explicit activity id from the api is honoured and other stages stay unchanged', () => {
  const wf = buildOrderWorkflow(
    project('pending_review', { initialActivityId: 'act-real-19' }),
    'customer',
  );
  assert.deepEqual(wf.targets.quote, { kind: 'operations', activityId: 'act-real-19' });
  assert.deepEqual(wf.targets.created, { kind: 'operations', activityId: 'act-real-19' });
  assert.deepEqual(wf.targets.deposit, { kind: 'anchor', id: 'prj-actions' });
  assert.deepEqual(wf.targets.execution, { kind: 'anchor', id: 'final-files' });

  const credit = buildOrderWorkflow(
    project('pending_review', { paymentMode: 'credit', initialActivityId: 'act-real-19' }),
    'customer',
  );
  assert.ok(!ids(credit.steps).includes('quote'));
});

test('P1239-F02: customer deposit marker uses the existing payment route with a dynamic project id', () => {
  const wf = buildOrderWorkflow(
    project('awaiting_deposit', {
      initialActivityId: 'act-registration',
      quoteActivityId: 'act-quote',
    }),
    'customer',
  );
  const deposit = byId(wf.steps, 'deposit');
  assert.equal(deposit.status, 'current');
  assert.equal(deposit.disabled, false);
  assert.ok(isStageInteractive(deposit));
  assert.deepEqual(wf.targets.deposit, { kind: 'payment', stage: 'deposit' });
});

test('P1239-F03: admin deposit marker opens the real quote activity card', () => {
  const wf = buildOrderWorkflow(
    project('awaiting_deposit', {
      initialActivityId: 'act-registration',
      quoteActivityId: 'act-quote',
    }),
    'admin',
  );
  assert.deepEqual(wf.targets.deposit, { kind: 'operations', activityId: 'act-quote' });
  assert.equal(byId(wf.steps, 'deposit').status, 'current');
});

test('P1239-F04: no activity id means no invented deep link', () => {
  const admin = buildOrderWorkflow(project('awaiting_deposit'), 'admin');
  assert.deepEqual(admin.targets.deposit, { kind: 'anchor', id: 'prj-actions' });

  const customerReview = buildOrderWorkflow(project('pending_review'), 'customer');
  assert.deepEqual(customerReview.targets.quote, { kind: 'anchor', id: 'prj-actions' });
});

test('P1239-F05: completed quote marker follows the current phase 12.41 quote-card contract', () => {
  for (const role of ['admin', 'customer']) {
    const wf = buildOrderWorkflow(
      project('in_progress', {
        initialActivityId: 'act-registration',
        quoteActivityId: 'act-quote',
      }),
      role,
    );
    const quote = byId(wf.steps, 'quote');
    assert.equal(quote.status, 'completed');
    assert.deepEqual(wf.targets.quote, { kind: 'operations', activityId: 'act-quote' });
  }
});

test('P1239-F06: nested finance ids are honoured and credit orders stay unchanged', () => {
  const cash = buildOrderWorkflow(project('awaiting_deposit', {
    finance: {
      initialActivityId: 'act-registration',
      quoteActivityId: 'act-quote',
    },
  }), 'admin');
  assert.deepEqual(cash.targets.deposit, { kind: 'operations', activityId: 'act-quote' });
  assert.deepEqual(cash.targets.quote, { kind: 'operations', activityId: 'act-quote' });

  const credit = buildOrderWorkflow(project('awaiting_deposit', {
    paymentMode: 'credit',
    finance: {
      initialActivityId: 'act-registration',
      quoteActivityId: 'act-quote',
    },
  }), 'customer');
  assert.ok(!ids(credit.steps).includes('deposit'));
  assert.ok(!ids(credit.steps).includes('quote'));
  assert.deepEqual(credit.targets.execution, { kind: 'anchor', id: 'final-files' });
});

const laterStatuses = [
  'awaiting_deposit',
  'in_progress',
  'awaiting_final_quote',
  'awaiting_final_payment',
  'awaiting_settlement',
  'awaiting_settlement_confirmation',
  'ready_for_delivery',
  'delivered',
  'completed',
  'revision_requested',
  'cancel_requested',
  'cancelled',
];

test('P1240-F01: completed quote marker keeps one fixed quote-card target in every later status', () => {
  for (const role of ['admin', 'customer']) {
    for (const status of laterStatuses) {
      const wf = buildOrderWorkflow(project(status, {
        initialActivityId: 'act-registration',
        quoteActivityId: 'act-quote',
        pendingActivityId: 'act-payment-card',
      }), role);
      const quote = byId(wf.steps, 'quote');
      const label = `${role}/${status}`;
      assert.equal(quote?.status, 'completed', label);
      assert.equal(quote?.disabled, false, label);
      assert.deepEqual(
        wf.targets.quote,
        { kind: 'operations', activityId: 'act-quote' },
        label,
      );
    }
  }
});

test('P1240-F02: other marker targets stay unchanged while the quote target is fixed', () => {
  for (const role of ['admin', 'customer']) {
    const wf = buildOrderWorkflow(project('in_progress', {
      initialActivityId: 'act-registration',
      quoteActivityId: 'act-quote',
      pendingActivityId: 'act-payment-card',
    }), role);
    assert.deepEqual(wf.targets.created, {
      kind: 'operations', activityId: 'act-registration',
    });
    assert.deepEqual(wf.targets.quote, { kind: 'operations', activityId: 'act-quote' });
    assert.deepEqual(wf.targets.deposit, { kind: 'anchor', id: 'prj-actions' });
    assert.deepEqual(wf.targets.deposit_confirmation, {
      kind: 'operations', activityId: 'act-payment-card',
    });
    assert.deepEqual(wf.targets.execution, { kind: 'anchor', id: 'final-files' });
    assert.deepEqual(wf.targets.delivery, { kind: 'anchor', id: 'final-files' });
  }
});

test('P1240-F03: missing registration activity falls back without a fake id', () => {
  for (const role of ['admin', 'customer']) {
    const wf = buildOrderWorkflow(project('in_progress'), role);
    assert.equal(byId(wf.steps, 'quote').status, 'completed');
    assert.deepEqual(wf.targets.quote, { kind: 'anchor', id: 'prj-actions' });
  }
});

const completedMarkerMappings = [
  { role: 'admin', stage: 'created', activityId: 'act-registration' },
  { role: 'admin', stage: 'quote', activityId: 'act-quote' },
  { role: 'admin', stage: 'deposit', activityId: 'act-deposit-declaration' },
  { role: 'customer', stage: 'created', activityId: 'act-registration' },
  { role: 'customer', stage: 'quote', activityId: 'act-quote' },
  { role: 'customer', stage: 'deposit', activityId: 'act-deposit-declaration' },
];

test('P1241-F01: all six completed markers keep their real Operations cards in every later status', () => {
  for (const { role, stage, activityId } of completedMarkerMappings) {
    for (const status of laterStatuses) {
      const wf = buildOrderWorkflow(project(status, {
        initialActivityId: 'act-registration',
        quoteActivityId: 'act-quote',
        depositDeclaredActivityId: 'act-deposit-declaration',
        pendingActivityId: 'act-payment-card',
        pendingPaymentStage: 'deposit',
      }), role);
      const label = `${role}/${stage}/${status}`;
      assert.equal(byId(wf.steps, stage)?.status, 'completed', label);
      assert.deepEqual(wf.targets[stage], { kind: 'operations', activityId }, label);
    }
  }
});

test('P1241-F02: non-completed markers keep their previous targets', () => {
  const adminReview = buildOrderWorkflow(project('pending_review', {
    initialActivityId: 'act-registration',
    quoteActivityId: 'act-quote',
  }), 'admin');
  assert.deepEqual(adminReview.targets.quote, { kind: 'anchor', id: 'prj-actions' });

  const customerReview = buildOrderWorkflow(project('pending_review', {
    initialActivityId: 'act-registration',
    quoteActivityId: 'act-quote',
  }), 'customer');
  assert.deepEqual(customerReview.targets.quote, {
    kind: 'operations', activityId: 'act-registration',
  });

  const adminDeposit = buildOrderWorkflow(project('awaiting_deposit', {
    initialActivityId: 'act-registration',
    quoteActivityId: 'act-quote',
    depositDeclaredActivityId: 'act-deposit-declaration',
  }), 'admin');
  assert.deepEqual(adminDeposit.targets.deposit, {
    kind: 'operations', activityId: 'act-quote',
  });

  const customerDeposit = buildOrderWorkflow(project('awaiting_deposit', {
    initialActivityId: 'act-registration',
    quoteActivityId: 'act-quote',
    depositDeclaredActivityId: 'act-deposit-declaration',
  }), 'customer');
  assert.deepEqual(customerDeposit.targets.deposit, { kind: 'payment', stage: 'deposit' });

  for (const role of ['admin', 'customer']) {
    const draft = buildOrderWorkflow(project('draft', {
      initialActivityId: 'act-registration',
      quoteActivityId: 'act-quote',
      depositDeclaredActivityId: 'act-deposit-declaration',
    }), role);
    assert.deepEqual(draft.targets.created, { kind: 'anchor', id: 'prj-workflow' });
  }
});

test('P1241-F03: missing ids never produce invented Operations targets', () => {
  for (const role of ['admin', 'customer']) {
    const wf = buildOrderWorkflow(project('in_progress'), role);
    assert.deepEqual(wf.targets.created, { kind: 'anchor', id: 'prj-workflow' });
    assert.deepEqual(wf.targets.quote, { kind: 'anchor', id: 'prj-actions' });
    assert.deepEqual(wf.targets.deposit, { kind: 'anchor', id: 'prj-actions' });
  }
});

test('P1241-F04: nested finance ids feed the same six mappings', () => {
  for (const role of ['admin', 'customer']) {
    const wf = buildOrderWorkflow(project('delivered', {
      finance: {
        initialActivityId: 'act-registration',
        quoteActivityId: 'act-quote',
        depositDeclaredActivityId: 'act-deposit-declaration',
      },
    }), role);
    assert.deepEqual(wf.targets.created, {
      kind: 'operations', activityId: 'act-registration',
    });
    assert.deepEqual(wf.targets.quote, { kind: 'operations', activityId: 'act-quote' });
    assert.deepEqual(wf.targets.deposit, {
      kind: 'operations', activityId: 'act-deposit-declaration',
    });
  }
});
