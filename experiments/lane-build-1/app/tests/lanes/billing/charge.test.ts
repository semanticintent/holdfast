import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMonthlyCharge, createBillingSection, loadR04Rows, runMonthlyCharge } from '../../../src/lanes/billing/index.ts';
import { TEST_CLASS_FEES, TEST_CLASS_FEES_TOTAL_CENTS, testClassFeeProvider, unavailableTestClassFeeProvider } from '../../fixtures/class-fees/index.ts';
import { TEST_MEMBER_NO_FREEZE } from '../../fixtures/member/members.ts';
import { acceptingPayments, refusingPayments, testDeps, testMember, throwingPayments, TEST_BASE_FEE_CENTS } from './doubles.ts';

const rows = loadR04Rows();
const LOYAL = testMember('2020-01-01');
const NEW = testMember('2026-06-01');

test('check: monthly charge = discounted fee + C-05 class fees (fixtures)', async () => {
  const payments = acceptingPayments();
  const deps = testDeps({ members: [LOYAL], r04Rows: rows, payments });
  const out = await runMonthlyCharge(deps, LOYAL.memberId, '2026-12');
  assert.equal(out.status, 'charged');
  assert.equal(payments.calls.length, 1);
  const c = payments.calls[0]!;
  assert.equal(c.feeCents, 4500);
  assert.equal(c.classFeesCents, TEST_CLASS_FEES_TOTAL_CENTS);
  assert.equal(c.totalCents, 4500 + TEST_CLASS_FEES_TOTAL_CENTS);
  assert.deepEqual(c.classFees, [...TEST_CLASS_FEES]);
  assert.equal(c.chargeDate, '2026-12-01');
  assert.equal(c.idempotencyKey, `monthly:${LOYAL.memberId}:2026-12`);
});

test('check: monthly charge without discount = full fee + C-05 class fees', async () => {
  const deps = testDeps({ members: [NEW], r04Rows: rows });
  const p = await buildMonthlyCharge(deps, NEW.memberId, '2026-12');
  assert.ok(p.ok);
  assert.equal(p.charge.totalCents, TEST_BASE_FEE_CENTS + TEST_CLASS_FEES_TOTAL_CENTS);
});

test('monthly charge with no class fees is the discounted fee alone', async () => {
  const deps = testDeps({ members: [LOYAL], r04Rows: rows, classFees: testClassFeeProvider([]) });
  const p = await buildMonthlyCharge(deps, LOYAL.memberId, '2026-12');
  assert.ok(p.ok);
  assert.equal(p.charge.totalCents, 4500);
});

for (const [name, make] of [['refuses', refusingPayments], ['errors', throwingPayments]] as const) {
  test(`check: Payments ${name} → no partial charge, error shown in the section`, async () => {
    const payments = make();
    const deps = testDeps({ members: [LOYAL], r04Rows: rows, payments });
    const out = await runMonthlyCharge(deps, LOYAL.memberId, '2026-12');
    assert.equal(out.status, 'failed');
    assert.equal(payments.calls.length, 1, 'one all-or-nothing call, no split lines sent');
    const rec = await deps.ledger.get(LOYAL.memberId, '2026-12');
    assert.equal(rec?.status, 'failed', 'nothing recorded as charged');
    const html = await createBillingSection(deps).render({ memberId: LOYAL.memberId, billingMonth: '2026-12' });
    assert.match(html, /role="alert">Monthly charge failed: Payments did not take the monthly charge/);
    assert.match(html, /Nothing was charged/);
    assert.doesNotMatch(html, /Monthly charge sent/);
  });
}

test('Payments failure can be retried and then charges once', async () => {
  const deps = testDeps({ members: [LOYAL], r04Rows: rows, payments: refusingPayments() });
  await runMonthlyCharge(deps, LOYAL.memberId, '2026-12');
  const ok = acceptingPayments();
  const retry = { ...deps, payments: ok };
  assert.equal((await runMonthlyCharge(retry, LOYAL.memberId, '2026-12')).status, 'charged');
  assert.equal((await runMonthlyCharge(retry, LOYAL.memberId, '2026-12')).status, 'already-charged');
  assert.equal(ok.calls.length, 1, 'never charged twice for one month');
});

test('class fees unreadable (C-05 ok:false) → Payments is not called, nothing charged', async () => {
  const payments = acceptingPayments();
  const deps = testDeps({ members: [LOYAL], r04Rows: rows, payments, classFees: unavailableTestClassFeeProvider() });
  const out = await runMonthlyCharge(deps, LOYAL.memberId, '2026-12');
  assert.equal(out.status, 'failed');
  assert.equal(payments.calls.length, 0);
  assert.match(out.status === 'failed' ? out.error : '', /Class fees could not be read/);
});

test('unknown member → failed, Payments not called', async () => {
  const payments = acceptingPayments();
  const deps = testDeps({ members: [TEST_MEMBER_NO_FREEZE], r04Rows: rows, payments });
  assert.equal((await runMonthlyCharge(deps, 'TEST-NOBODY', '2026-12')).status, 'failed');
  assert.equal(payments.calls.length, 0);
});
