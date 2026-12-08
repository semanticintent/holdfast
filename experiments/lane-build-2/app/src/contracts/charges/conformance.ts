// Contract checks for ChargeProvider output. Import only from test files.
import assert from 'node:assert/strict';
import type { ChargeItem } from './charges.ts';
import { chargeItemProblems } from './charges.ts';

/**
 * Asserts the items a provider returned for (memberId, billingMonth) meet C-05:
 * each item is valid, belongs to that member and month, and references are unique.
 */
export function assertProviderItems(items: readonly ChargeItem[], memberId: string, billingMonth: string): void {
  assert.ok(Array.isArray(items), 'provider must return an array');
  const refs = new Set<string>();
  for (const item of items) {
    assert.deepEqual(chargeItemProblems(item), [], `invalid charge item ${JSON.stringify(item)}`);
    assert.equal(item.memberId, memberId, 'item for another member');
    assert.equal(item.billingMonth, billingMonth, 'item for another billing month');
    assert.ok(!refs.has(item.reference), `duplicate reference ${item.reference}`);
    refs.add(item.reference);
  }
}
