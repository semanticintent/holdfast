import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classFeesResultProblems } from '../../../src/contracts/class-fees/index.ts';
import {
  TEST_CLASS_FEES,
  TEST_CLASS_FEES_TOTAL_CENTS,
  testClassFeeProvider,
  unavailableTestClassFeeProvider,
} from './index.ts';

test('test fixtures total matches', () => {
  assert.equal(TEST_CLASS_FEES.reduce((s, f) => s + f.amountCents, 0), TEST_CLASS_FEES_TOTAL_CENTS);
});

test('test providers produce valid C-05 results', async () => {
  const ok = await testClassFeeProvider().classFeesFor('TEST-MEMBER-001', '2026-12');
  assert.deepEqual(classFeesResultProblems(ok), []);
  assert.equal(ok.ok, true);
  const none = await testClassFeeProvider([]).classFeesFor('TEST-MEMBER-001', '2026-12');
  assert.deepEqual(classFeesResultProblems(none), []);
  const down = await unavailableTestClassFeeProvider().classFeesFor('TEST-MEMBER-001', '2026-12');
  assert.deepEqual(classFeesResultProblems(down), []);
  assert.equal(down.ok, false);
});

test('classFeesResultProblems catches bad results', () => {
  const base = { ok: true, memberId: 'TEST-MEMBER-001', billingMonth: '2026-12' };
  const goodFee = TEST_CLASS_FEES[0];
  assert.notDeepEqual(classFeesResultProblems(null), []);
  assert.notDeepEqual(classFeesResultProblems({ ...base, billingMonth: '2026-13', fees: [] }), []);
  assert.notDeepEqual(classFeesResultProblems({ ...base, ok: 'yes', fees: [] }), []);
  assert.notDeepEqual(classFeesResultProblems({ ...base }), []);
  assert.notDeepEqual(classFeesResultProblems({ ...base, fees: [{ ...goodFee, amountCents: 10.5 }] }), []);
  assert.notDeepEqual(classFeesResultProblems({ ...base, fees: [{ ...goodFee, amountCents: 0 }] }), []);
  assert.notDeepEqual(classFeesResultProblems({ ...base, fees: [{ ...goodFee, cancelledAt: '3:05 pm' }] }), []);
  assert.notDeepEqual(classFeesResultProblems({ ...base, fees: [{ ...goodFee, className: '' }] }), []);
  assert.notDeepEqual(classFeesResultProblems({ ...base, ok: false }), []);
});
