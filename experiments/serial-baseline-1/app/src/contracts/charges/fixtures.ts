import type { ChargeItem, FeeProvider } from './types.ts';

/** TEST DATA ONLY. Amounts and kinds are not business values. */
export const TEST_CHARGE_ITEMS: readonly ChargeItem[] = [
  { memberId: 'TEST-M-001', billingMonth: '2026-12', kind: 'test-fee', amountCents: 123, reference: 'TEST-REF-1', chargedAt: '2026-12-03T10:00' },
  { memberId: 'TEST-M-001', billingMonth: '2026-12', kind: 'test-fee', amountCents: 456, reference: 'TEST-REF-2', chargedAt: '2026-12-10' },
  { memberId: 'TEST-M-001', billingMonth: '2026-11', kind: 'test-fee', amountCents: 789, reference: 'TEST-REF-3', chargedAt: '2026-11-20T18:00' },
  { memberId: 'TEST-M-002', billingMonth: '2026-12', kind: 'test-fee', amountCents: 1000, reference: 'TEST-REF-4', chargedAt: '2026-12-05' },
];

/** Fixture provider returning the given items filtered by member and month. For tests. */
export function createFixtureFeeProvider(items: readonly ChargeItem[] = TEST_CHARGE_ITEMS, name = 'test-provider'): FeeProvider {
  return {
    name,
    chargesFor: async (memberId, billingMonth) =>
      items.filter((i) => i.memberId === memberId && i.billingMonth === billingMonth).map((i) => ({ ...i })),
  };
}

/** Fixture provider that cannot answer. For tests. */
export function createFailingFeeProvider(name = 'test-failing-provider'): FeeProvider {
  return {
    name,
    chargesFor: async () => {
      throw new Error(`${name}: unavailable (test)`);
    },
  };
}
