import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateChargeItem, validateProviderAnswer, sumCents } from './index.ts';
import { TEST_CHARGE_ITEMS, createFixtureFeeProvider, createFailingFeeProvider } from './fixtures.ts';
import { feeProviderContractTests } from './conformance.ts';

test('fixture items are valid charge items', () => {
  for (const i of TEST_CHARGE_ITEMS) assert.deepEqual(validateChargeItem(i), []);
});

test('invalid charge items are reported', () => {
  const ok = TEST_CHARGE_ITEMS[0]!;
  assert.ok(validateChargeItem({ ...ok, amountCents: 1.5 }).length > 0);
  assert.ok(validateChargeItem({ ...ok, amountCents: 0 }).length > 0);
  assert.ok(validateChargeItem({ ...ok, billingMonth: '2026-13' }).length > 0);
  assert.ok(validateChargeItem({ ...ok, reference: '' }).length > 0);
  assert.ok(validateChargeItem(null).length > 0);
});

test('provider answers for another member/month or with duplicate references are reported', () => {
  const ok = TEST_CHARGE_ITEMS[0]!;
  assert.ok(validateProviderAnswer([ok], 'TEST-M-002', '2026-12').length > 0);
  assert.ok(validateProviderAnswer([ok], 'TEST-M-001', '2026-11').length > 0);
  assert.ok(validateProviderAnswer([ok, ok], 'TEST-M-001', '2026-12').length > 0);
});

test('sumCents adds whole cents', () => {
  assert.equal(sumCents(TEST_CHARGE_ITEMS.slice(0, 2)), 579);
});

test('failing fixture provider rejects', async () => {
  await assert.rejects(createFailingFeeProvider().chargesFor('TEST-M-001', '2026-12'));
});

feeProviderContractTests('fixture provider', () => createFixtureFeeProvider(), [
  { memberId: 'TEST-M-001', billingMonth: '2026-12', expectSome: true },
  { memberId: 'TEST-M-002', billingMonth: '2026-11' },
]);
