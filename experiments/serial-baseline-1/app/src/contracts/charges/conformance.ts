import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FeeProvider } from './types.ts';
import { validateProviderAnswer } from './validate.ts';

/**
 * C-05 contract tests for a fee provider. `cases` lists (memberId, billingMonth) pairs the
 * implementation has been seeded for; `expectSome` marks pairs that must return at least one item.
 */
export function feeProviderContractTests(
  name: string,
  makeProvider: () => Promise<FeeProvider> | FeeProvider,
  cases: readonly { memberId: string; billingMonth: string; expectSome?: boolean }[],
): void {
  for (const c of cases) {
    test(`${name}: C-05 items for ${c.memberId} ${c.billingMonth} are valid, own member/month, unique references`, async () => {
      const provider = await makeProvider();
      const items = await provider.chargesFor(c.memberId, c.billingMonth);
      assert.ok(Array.isArray(items));
      assert.deepEqual(validateProviderAnswer(items, c.memberId, c.billingMonth), []);
      if (c.expectSome) assert.ok(items.length > 0, 'expected at least one item');
    });
    test(`${name}: C-05 asking twice gives the same items for ${c.memberId} ${c.billingMonth}`, async () => {
      const provider = await makeProvider();
      const a = await provider.chargesFor(c.memberId, c.billingMonth);
      const b = await provider.chargesFor(c.memberId, c.billingMonth);
      assert.deepEqual(b.map((i) => i.reference).sort(), a.map((i) => i.reference).sort());
    });
  }
}
