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
  const fixture = {
    pendingPaymentStage: 'deposit', pendingActivityId: 'act-1', pendingPaymentId: 'pr-1',
  };
  const admin = buildOrderWorkflow(project('awaiting_deposit', fixture), 'admin');
  assert.equal(byId(admin.steps, 'deposit').status, 'completed');
  assert.equal(byId(admin.steps, 'deposit_confirmation').status, 'current');
  // فاز ۱۲٫۴۶: مدیر با کلیک همین نشانگر پنجرهٔ «تأیید واریز بیعانه» را باز می‌کند.
  assert.deepEqual(admin.targets.deposit_confirmation, {
    kind: 'approve', paymentRequestId: 'pr-1',
  });

  // پنل سفارش‌دهنده دست‌نخورده: همان کارت اعلام واریز.
  const customer = buildOrderWorkflow(project('awaiting_deposit', fixture), 'customer');
  assert.equal(byId(customer.steps, 'deposit_confirmation').status, 'current');
  assert.deepEqual(customer.targets.deposit_confirmation, {
    kind: 'operations', activityId: 'act-1',
  });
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
    // فاز ۱۲٫۴۶: مرحلهٔ میانی «ارسال فایل» از تایم‌لاین حذف شده است.
    assert.equal(wf.targets.delivery, undefined);
    assert.equal(byId(wf.steps, 'delivery'), undefined);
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

/* ───────── فاز ۱۲٫۴۲: تأیید واریز بیعانه و مرحلهٔ جاری «در حال اجرا» ───────── */

const APPROVED = 'act-deposit-approved';
const IN_PROGRESS = 'act-in-progress';
const phase1242Ids = {
  initialActivityId: 'act-registration',
  quoteActivityId: 'act-quote',
  depositDeclaredActivityId: 'act-deposit-declaration',
  depositApprovedActivityId: APPROVED,
  inProgressActivityId: IN_PROGRESS,
  pendingActivityId: 'act-payment-card',
  pendingPaymentStage: 'deposit',
};

test('P1242-F01: completed deposit-confirmation marker opens the real approval card in every status', () => {
  for (const role of ['admin', 'customer']) {
    for (const status of laterStatuses) {
      const wf = buildOrderWorkflow(project(status, phase1242Ids), role);
      const step = byId(wf.steps, 'deposit_confirmation');
      const label = `${role}/${status}`;
      assert.ok(step, label);
      if (step.status !== 'completed') {
        assert.notDeepEqual(
          wf.targets.deposit_confirmation,
          { kind: 'operations', activityId: APPROVED },
          label,
        );
        continue;
      }
      assert.equal(step.disabled, false, label);
      assert.ok(isStageInteractive(step), label);
      assert.deepEqual(
        wf.targets.deposit_confirmation,
        { kind: 'operations', activityId: APPROVED },
        label,
      );
    }
  }
});

test('P1242-F02: the approval marker target does not depend on the current order stage', () => {
  const samples = ['in_progress', 'awaiting_final_quote', 'completed', 'cancelled'];
  for (const role of ['admin', 'customer']) {
    for (const status of samples) {
      const wf = buildOrderWorkflow(project(status, phase1242Ids), role);
      assert.equal(byId(wf.steps, 'deposit_confirmation').status, 'completed', status);
      assert.deepEqual(
        wf.targets.deposit_confirmation,
        { kind: 'operations', activityId: APPROVED },
        `${role}/${status}`,
      );
    }
  }
});

test('P1242-F03: customer current execution marker opens the real in-progress card', () => {
  for (const paymentMode of ['cash', 'credit']) {
    const wf = buildOrderWorkflow(
      project('in_progress', { ...phase1242Ids, paymentMode }),
      'customer',
    );
    const execution = byId(wf.steps, 'execution');
    assert.equal(execution.status, 'current', paymentMode);
    assert.equal(execution.disabled, false, paymentMode);
    assert.ok(isStageInteractive(execution), paymentMode);
    assert.deepEqual(
      wf.targets.execution,
      { kind: 'operations', activityId: IN_PROGRESS },
      paymentMode,
    );
  }
});

test('P1242-F04: admin current execution marker keeps the final-files anchor', () => {
  for (const paymentMode of ['cash', 'credit']) {
    const wf = buildOrderWorkflow(
      project('in_progress', { ...phase1242Ids, paymentMode }),
      'admin',
    );
    assert.equal(byId(wf.steps, 'execution').status, 'current', paymentMode);
    assert.deepEqual(
      wf.targets.execution,
      { kind: 'anchor', id: 'final-files' },
      paymentMode,
    );
  }
});

test('P1242-F05: execution marker outside the current status is unchanged', () => {
  for (const role of ['admin', 'customer']) {
    for (const status of ['awaiting_final_quote', 'delivered', 'completed']) {
      const wf = buildOrderWorkflow(project(status, phase1242Ids), role);
      assert.notEqual(byId(wf.steps, 'execution').status, 'current', `${role}/${status}`);
      assert.deepEqual(
        wf.targets.execution,
        { kind: 'anchor', id: 'final-files' },
        `${role}/${status}`,
      );
    }
  }
});

test('P1242-F06: approval marker wins over the pending declaration card, never the reverse', () => {
  for (const role of ['admin', 'customer']) {
    const wf = buildOrderWorkflow(project('in_progress', phase1242Ids), role);
    assert.deepEqual(
      wf.targets.deposit_confirmation,
      { kind: 'operations', activityId: APPROVED },
      role,
    );
  }
});

test('P1242-F07: the six phase 12.41 mappings stay untouched', () => {
  const expected = {
    created: 'act-registration',
    quote: 'act-quote',
    deposit: 'act-deposit-declaration',
  };
  for (const { role, stage, activityId } of completedMarkerMappings) {
    for (const status of laterStatuses) {
      const wf = buildOrderWorkflow(project(status, phase1242Ids), role);
      assert.equal(wf.targets[stage].activityId, activityId, `${role}/${stage}/${status}`);
      assert.equal(wf.targets[stage].kind, 'operations', `${role}/${stage}/${status}`);
    }
    assert.equal(expected[stage], activityId);
  }
});

test('P1242-F08: nested finance ids feed the two new targets', () => {
  for (const role of ['admin', 'customer']) {
    const wf = buildOrderWorkflow(project('in_progress', {
      finance: {
        depositApprovedActivityId: APPROVED,
        inProgressActivityId: IN_PROGRESS,
      },
    }), role);
    assert.deepEqual(
      wf.targets.deposit_confirmation,
      { kind: 'operations', activityId: APPROVED },
      role,
    );
    assert.deepEqual(
      wf.targets.execution,
      role === 'customer'
        ? { kind: 'operations', activityId: IN_PROGRESS }
        : { kind: 'anchor', id: 'final-files' },
      role,
    );
  }
});

test('P1242-F09: missing approval or execution ids fall back without inventing a target', () => {
  for (const role of ['admin', 'customer']) {
    const noApproval = buildOrderWorkflow(project('in_progress', {
      inProgressActivityId: IN_PROGRESS,
      pendingActivityId: 'act-payment-card',
    }), role);
    // بدون شناسهٔ تأیید، رفتار قبلی (کارت اعلام واریز) حفظ می‌شود.
    assert.deepEqual(noApproval.targets.deposit_confirmation, {
      kind: 'operations', activityId: 'act-payment-card',
    });

    const noPending = buildOrderWorkflow(project('in_progress', {
      inProgressActivityId: IN_PROGRESS,
    }), role);
    assert.deepEqual(noPending.targets.deposit_confirmation, { kind: 'none' });
    assert.equal(byId(noPending.steps, 'deposit_confirmation').disabled, true);
    assert.equal(isStageInteractive(byId(noPending.steps, 'deposit_confirmation')), false);
  }

  const customerNoExecution = buildOrderWorkflow(project('in_progress', {
    depositApprovedActivityId: APPROVED,
  }), 'customer');
  assert.deepEqual(customerNoExecution.targets.execution, {
    kind: 'anchor', id: 'final-files',
  });
});

test('P1242-F10: the new ids never leak into unrelated markers', () => {
  for (const role of ['admin', 'customer']) {
    const wf = buildOrderWorkflow(project('in_progress', phase1242Ids), role);
    assert.deepEqual(wf.targets.final_payment, { kind: 'anchor', id: 'prj-actions' });
    assert.deepEqual(wf.targets.final_file, { kind: 'anchor', id: 'final-files' });
    assert.equal(wf.targets.delivery, undefined);
    assert.deepEqual(wf.targets.completed, { kind: 'anchor', id: 'final-files' });

    const noPending = buildOrderWorkflow(project('in_progress', {
      depositApprovedActivityId: APPROVED,
      inProgressActivityId: IN_PROGRESS,
    }), role);
    assert.deepEqual(noPending.targets.settlement_confirmation, { kind: 'none' });
  }
});

/* ───────── فاز ۱۲٫۴۴: نرخ تسویه، انتظار تسویه و پرداخت نهایی ───────── */

const LATEST_DELIVERY = 'act-delivery-latest';
const SETTLEMENT = 'act-settlement-awaiting';
const phase1244Ids = {
  ...phase1242Ids,
  latestDeliveryActivityId: LATEST_DELIVERY,
  settlementAwaitingActivityId: SETTLEMENT,
};

const finalQuoteCompletedStatuses = [
  'awaiting_final_payment',
  'awaiting_settlement',
  'awaiting_settlement_confirmation',
  'ready_for_delivery',
  'delivered',
  'completed',
  'cancel_requested',
  'cancelled',
];

test('P1244-F01: completed final-quote marker opens the latest real delivery card in every later status', () => {
  for (const role of ['admin', 'customer']) {
    for (const status of finalQuoteCompletedStatuses) {
      const wf = buildOrderWorkflow(project(status, phase1244Ids), role);
      const step = byId(wf.steps, 'final_quote');
      const label = `${role}/${status}`;
      assert.equal(step?.status, 'completed', label);
      assert.equal(step?.disabled, false, label);
      assert.ok(isStageInteractive(step), label);
      assert.deepEqual(
        wf.targets.final_quote,
        { kind: 'operations', activityId: LATEST_DELIVERY },
        label,
      );
    }
  }
});

test('P1244-F02: final-quote marker outside completion keeps the previous anchor', () => {
  for (const role of ['admin', 'customer']) {
    const current = buildOrderWorkflow(project('awaiting_final_quote', phase1244Ids), role);
    assert.equal(byId(current.steps, 'final_quote').status, 'current');
    assert.deepEqual(current.targets.final_quote, { kind: 'anchor', id: 'prj-actions' }, role);

    const missing = buildOrderWorkflow(project('awaiting_final_payment', {
      ...phase1242Ids,
      settlementAwaitingActivityId: SETTLEMENT,
    }), role);
    assert.deepEqual(missing.targets.final_quote, { kind: 'anchor', id: 'prj-actions' }, role);
  }
});

test('P1244-F03: admin current settlement-awaiting marker opens the real settlement card', () => {
  for (const status of ['awaiting_final_payment', 'awaiting_settlement']) {
    for (const paymentMode of ['cash', 'credit']) {
      const wf = buildOrderWorkflow(
        project(status, { ...phase1244Ids, paymentMode }),
        'admin',
      );
      const step = byId(wf.steps, 'final_payment');
      const label = `${status}/${paymentMode}`;
      assert.equal(step.status, 'current', label);
      assert.equal(step.disabled, false, label);
      assert.ok(isStageInteractive(step), label);
      assert.deepEqual(
        wf.targets.final_payment,
        { kind: 'operations', activityId: SETTLEMENT },
        label,
      );
    }
  }
});

test('P1244-F04: admin settlement-awaiting marker without a real card stays unlinked', () => {
  for (const status of ['awaiting_final_payment', 'awaiting_settlement']) {
    const wf = buildOrderWorkflow(project(status, phase1242Ids), 'admin');
    assert.equal(byId(wf.steps, 'final_payment').status, 'current', status);
    assert.deepEqual(wf.targets.final_payment, { kind: 'none' }, status);
    assert.equal(byId(wf.steps, 'final_payment').disabled, true, status);
    assert.equal(isStageInteractive(byId(wf.steps, 'final_payment')), false, status);
  }
});

test('P1244-F05: customer current final-payment marker uses the existing payment route', () => {
  for (const status of ['awaiting_final_payment', 'awaiting_settlement']) {
    for (const paymentMode of ['cash', 'credit']) {
      const wf = buildOrderWorkflow(
        project(status, { ...phase1244Ids, paymentMode }),
        'customer',
      );
      const step = byId(wf.steps, 'final_payment');
      const label = `${status}/${paymentMode}`;
      assert.equal(step.status, 'current', label);
      assert.equal(step.disabled, false, label);
      assert.ok(isStageInteractive(step), label);
      assert.deepEqual(wf.targets.final_payment, { kind: 'payment', stage: 'final' }, label);
    }
  }
});

test('P1244-F06: the final payment destination is exactly the existing pay/charge button href', async () => {
  const { orderPaymentHref } = await import(
    pathToFileURL(path.join(root, 'src/lib/finance/payment-center.mjs')).href
  );
  const wf = buildOrderWorkflow(project('awaiting_final_payment', phase1244Ids), 'customer');
  const target = wf.targets.final_payment;
  assert.equal(target.kind, 'payment');
  assert.equal(
    orderPaymentHref('p1', target.stage),
    '/panel/pay/?purpose=order&projectId=p1&stage=final',
  );
});

test('P1244-F07: new ids never leak into unrelated markers', () => {
  for (const role of ['admin', 'customer']) {
    const wf = buildOrderWorkflow(project('awaiting_final_payment', phase1244Ids), role);
    assert.deepEqual(wf.targets.created, {
      kind: 'operations', activityId: 'act-registration',
    }, role);
    assert.deepEqual(wf.targets.deposit_confirmation, {
      kind: 'operations', activityId: APPROVED,
    }, role);
    assert.equal(wf.targets.delivery, undefined, role);
    assert.deepEqual(wf.targets.completed, { kind: 'anchor', id: 'final-files' }, role);
    // کارت اعلام واریز مرحلهٔ بیعانه دست‌نخورده می‌ماند و شناسهٔ تسویه جای آن نمی‌نشیند.
    assert.deepEqual(wf.targets.settlement_confirmation, {
      kind: 'operations', activityId: 'act-payment-card',
    }, role);
    assert.notEqual(wf.targets.settlement_confirmation.activityId, SETTLEMENT, role);
  }

  // مرحلهٔ تأیید تسویه: مشتری همان کارت اعلام واریز را حفظ می‌کند، مدیر از
  // فاز ۱۲٫۴۵ به پنجرهٔ تأیید سرورمحور وصل می‌شود (بدون درخواست در انتظار:
  // بدون اتصال) و هیچ‌کدام کارت تسویه را به ارث نمی‌برند.
  for (const role of ['admin', 'customer']) {
    const wf = buildOrderWorkflow(project('awaiting_settlement', {
      ...phase1244Ids,
      pendingPaymentStage: 'final',
      pendingActivityId: 'act-final-declaration',
    }), role);
    assert.equal(byId(wf.steps, 'settlement_confirmation').status, 'current', role);
    assert.deepEqual(
      wf.targets.settlement_confirmation,
      role === 'admin'
        ? { kind: 'none' }
        : { kind: 'operations', activityId: 'act-final-declaration' },
      role,
    );
    assert.notEqual(wf.targets.settlement_confirmation.activityId, SETTLEMENT, role);
    // مرحلهٔ تکمیل‌شدهٔ «انتظار تسویه» مقصد تازه‌ای نمی‌گیرد.
    assert.deepEqual(wf.targets.final_payment, { kind: 'anchor', id: 'prj-actions' }, role);
  }
});

test('P1244-F08: nested finance ids feed both new targets', () => {
  const admin = buildOrderWorkflow(project('awaiting_final_payment', {
    finance: {
      latestDeliveryActivityId: LATEST_DELIVERY,
      settlementAwaitingActivityId: SETTLEMENT,
    },
  }), 'admin');
  assert.deepEqual(admin.targets.final_quote, {
    kind: 'operations', activityId: LATEST_DELIVERY,
  });
  assert.deepEqual(admin.targets.final_payment, {
    kind: 'operations', activityId: SETTLEMENT,
  });

  const customer = buildOrderWorkflow(project('awaiting_final_payment', {
    finance: {
      latestDeliveryActivityId: LATEST_DELIVERY,
      settlementAwaitingActivityId: SETTLEMENT,
    },
  }), 'customer');
  assert.deepEqual(customer.targets.final_quote, {
    kind: 'operations', activityId: LATEST_DELIVERY,
  });
  assert.deepEqual(customer.targets.final_payment, { kind: 'payment', stage: 'final' });
});
