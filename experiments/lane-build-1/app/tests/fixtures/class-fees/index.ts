// TEST DATA ONLY. Invented class fees; the amounts are deliberately odd test values,
// not the R-12 fee (that lives in L-03's rule-table rows).
import type { ClassFee, ClassFeeProvider, ClassFeesResult } from '../../../src/contracts/class-fees/index.ts';

/** TEST: two late cancellations with invented amounts (123 + 456 = 579 cents). */
export const TEST_CLASS_FEES: readonly ClassFee[] = [
  { className: 'TEST Spin', classStartsAt: '2026-12-03T18:00:00Z', cancelledAt: '2026-12-03T15:05:00Z', amountCents: 123 },
  { className: 'TEST Yoga', classStartsAt: '2026-12-10T07:00:00Z', cancelledAt: '2026-12-10T06:00:00Z', amountCents: 456 },
];

/** TEST: sum of TEST_CLASS_FEES. */
export const TEST_CLASS_FEES_TOTAL_CENTS = 579;

/** TEST provider: always reads successfully and returns the given fees for any member and month. */
export function testClassFeeProvider(fees: readonly ClassFee[] = TEST_CLASS_FEES): ClassFeeProvider {
  return {
    async classFeesFor(memberId: string, billingMonth: string): Promise<ClassFeesResult> {
      return { ok: true, memberId, billingMonth, fees: [...fees] };
    },
  };
}

/** TEST provider: fees can never be read (simulates the Classes system being down). */
export function unavailableTestClassFeeProvider(): ClassFeeProvider {
  return {
    async classFeesFor(memberId: string, billingMonth: string): Promise<ClassFeesResult> {
      return { ok: false, memberId, billingMonth, error: 'TEST: Classes system unavailable' };
    },
  };
}
