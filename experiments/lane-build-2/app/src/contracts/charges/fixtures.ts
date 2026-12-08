// TEST DATA ONLY. Amounts, ids and references are invented for tests and are not business values.
import type { ChargeItem, ChargeProvider } from './charges.ts';
import { ChargesUnavailableError } from './charges.ts';

export const TEST_CHARGE_ITEMS: readonly ChargeItem[] = Object.freeze([
  { memberId: 'TEST-M-001', billingMonth: '2026-12', kind: 'late-cancellation-fee', amountCents: 123, reference: 'TEST-REF-1', chargedAt: '2026-12-03T15:05:00Z' },
  { memberId: 'TEST-M-001', billingMonth: '2026-12', kind: 'late-cancellation-fee', amountCents: 456, reference: 'TEST-REF-2', chargedAt: '2026-12-10' },
  { memberId: 'TEST-M-001', billingMonth: '2026-11', kind: 'late-cancellation-fee', amountCents: 789, reference: 'TEST-REF-3', chargedAt: '2026-11-20' },
  { memberId: 'TEST-M-002', billingMonth: '2026-12', kind: 'late-cancellation-fee', amountCents: 321, reference: 'TEST-REF-4', chargedAt: '2026-12-05' },
]);

/** A ChargeProvider returning the matching items from a fixed list, for tests. */
export function fixtureChargeProvider(items: readonly ChargeItem[] = TEST_CHARGE_ITEMS): ChargeProvider {
  return {
    async chargesFor(memberId, billingMonth) {
      return items.filter((i) => i.memberId === memberId && i.billingMonth === billingMonth).map((i) => ({ ...i }));
    },
  };
}

/** A ChargeProvider whose source is down, for tests. */
export function unavailableChargeProvider(): ChargeProvider {
  return {
    async chargesFor() {
      throw new ChargesUnavailableError('TEST: source unavailable');
    },
  };
}
