# C-05 charges

Charge item type and the provider interface that lets L-01 add other lanes' fees (L-03 late-cancellation
fees) into the monthly charge without importing them. Import from `src/contracts/charges/index.ts`.

## Types

```ts
type ChargeKind = 'monthly-fee' | 'late-cancellation-fee';
type ChargeItem = {
  memberId: string;
  billingMonth: string;   // YYYY-MM
  kind: ChargeKind;
  amountCents: number;    // whole cents, integer >= 0
  reference: string;      // stable id of the cause (e.g. cancellation id), unique per provider; used to avoid double charging
  chargedAt: string;      // ISO date or date-time; its date is inside billingMonth
};
interface ChargeProvider {
  chargesFor(memberId: string, billingMonth: string): Promise<ChargeItem[]>;
}
class ChargesUnavailableError extends Error {}
```

- `chargesFor` returns only items for that member and month (`[]` if none). If its source system cannot be read it
  throws `ChargesUnavailableError`; it never returns invented or partial items.
- The contract assumes extra fees are charged with the monthly charge (open question in the plan).

## Functions

- `chargeItemProblems(item): string[]` — `[]` when valid, else readable problems.
- `isBillingMonth(s)` — true for `YYYY-MM`.
- `totalCents(items)` — sum of `amountCents`.
- `CHARGE_KINDS` — the allowed kinds.

## Test helpers (import only from tests)

- `src/contracts/charges/fixtures.ts` — `fixtureChargeProvider(items?)`, `unavailableChargeProvider()`, `TEST_CHARGE_ITEMS` (plainly marked test values).
- `src/contracts/charges/conformance.ts` — `assertProviderItems(items, memberId, billingMonth)`: asserts every item is valid,
  belongs to that member and month, and references are unique. L-03 runs it on its provider's output.
