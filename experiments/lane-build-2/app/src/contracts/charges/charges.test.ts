// Items here are TEST DATA ONLY.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ChargesUnavailableError, chargeItemProblems, isBillingMonth, totalCents } from './index.ts';
import type { ChargeItem } from './index.ts';
import { TEST_CHARGE_ITEMS, fixtureChargeProvider, unavailableChargeProvider } from './fixtures.ts';
import { assertProviderItems } from './conformance.ts';

const good: ChargeItem = { memberId: 'TEST-M-001', billingMonth: '2026-12', kind: 'late-cancellation-fee', amountCents: 100, reference: 'TEST-R', chargedAt: '2026-12-08' };

test('a valid item has no problems', () => {
  for (const item of TEST_CHARGE_ITEMS) assert.deepEqual(chargeItemProblems(item), []);
  assert.deepEqual(chargeItemProblems({ ...good, chargedAt: '2026-12-31T23:59:59Z' }), []);
  assert.deepEqual(chargeItemProblems({ ...good, amountCents: 0 }), []);
});

test('invalid items are reported', () => {
  assert.equal(chargeItemProblems({ ...good, memberId: '' }).length, 1);
  assert.equal(chargeItemProblems({ ...good, billingMonth: '2026-13' }).length, 1);
  assert.equal(chargeItemProblems({ ...good, kind: 'other' as ChargeItem['kind'] }).length, 1);
  assert.equal(chargeItemProblems({ ...good, amountCents: 10.5 }).length, 1);
  assert.equal(chargeItemProblems({ ...good, amountCents: -1 }).length, 1);
  assert.equal(chargeItemProblems({ ...good, reference: '' }).length, 1);
  assert.equal(chargeItemProblems({ ...good, chargedAt: 'yesterday' }).length, 1);
  assert.equal(chargeItemProblems({ ...good, chargedAt: '2026-02-30' }).length, 1);
  assert.deepEqual(chargeItemProblems({ ...good, chargedAt: '2027-01-01' }), ['chargedAt must fall inside billingMonth']);
});

test('isBillingMonth', () => {
  assert.equal(isBillingMonth('2026-12'), true);
  assert.equal(isBillingMonth('2026-00'), false);
  assert.equal(isBillingMonth('2026-12-01'), false);
});

test('totalCents sums amounts', () => {
  assert.equal(totalCents([]), 0);
  assert.equal(totalCents(TEST_CHARGE_ITEMS.slice(0, 2)), 579);
});

test('fixture provider meets the provider contract', async () => {
  const p = fixtureChargeProvider();
  const items = await p.chargesFor('TEST-M-001', '2026-12');
  assert.equal(items.length, 2);
  assertProviderItems(items, 'TEST-M-001', '2026-12');
  assert.deepEqual(await p.chargesFor('TEST-M-UNKNOWN', '2026-12'), []);
});

test('assertProviderItems rejects wrong member, month or duplicate references', () => {
  const [a, b] = TEST_CHARGE_ITEMS;
  assert.ok(a && b);
  assert.throws(() => assertProviderItems([a], 'TEST-M-002', '2026-12'));
  assert.throws(() => assertProviderItems([a], 'TEST-M-001', '2026-11'));
  assert.throws(() => assertProviderItems([a, { ...b, reference: a.reference }], 'TEST-M-001', '2026-12'));
});

test('an unavailable provider throws ChargesUnavailableError', async () => {
  await assert.rejects(unavailableChargeProvider().chargesFor('TEST-M-001', '2026-12'), ChargesUnavailableError);
});
