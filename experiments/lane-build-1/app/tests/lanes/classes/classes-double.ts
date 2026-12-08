// TEST DOUBLE ONLY: an in-memory Classes system. No network.
import { readFileSync } from 'node:fs';
import { loadRuleRows } from '../../../src/contracts/rule-table/index.ts';
import type { RuleTableRow } from '../../../src/contracts/rule-table/index.ts';
import type { ClassBooking, ClassesAdapter } from '../../../src/lanes/classes/index.ts';

export function fakeClasses(bookings: readonly ClassBooking[]): ClassesAdapter & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async bookingsFor(memberId: string, billingMonth: string) {
      calls.push(`${memberId} ${billingMonth}`);
      return bookings;
    },
  };
}

export function unavailableClasses(): ClassesAdapter {
  return {
    async bookingsFor() {
      throw new Error('TEST: connection refused');
    },
  };
}

/** The lane's real R-12 rows file, through the C-02 loader. */
export function realR12Rows(): RuleTableRow[] {
  const url = new URL('../../../data/rule-table/R-12.rows.json', import.meta.url);
  return loadRuleRows(JSON.parse(readFileSync(url, 'utf8')));
}

/** TEST rows with chosen values (to show a rows change changes the fee). */
export function testRows(feeCents: number, windowHours: number, effectiveFrom = '2026-01-01'): RuleTableRow[] {
  return loadRuleRows([
    { ruleKey: 'R-12', valueName: 'lateCancelFeeCents', value: feeCents, effectiveFrom },
    { ruleKey: 'R-12', valueName: 'lateCancelWindowHours', value: windowHours, effectiveFrom },
  ]);
}
