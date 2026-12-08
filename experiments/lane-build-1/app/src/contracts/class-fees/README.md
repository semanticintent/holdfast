# Class fees (C-05)

Import from `src/contracts/class-fees/index.ts`. L-03 implements the provider; L-01 consumes it for the monthly charge.

```ts
type ClassFee = {
  className: string;      // e.g. "Spin"
  classStartsAt: string;  // ISO date-time
  cancelledAt: string;    // ISO date-time
  amountCents: number;    // whole cents, > 0
};
type ClassFeesResult =
  | { ok: true;  memberId: string; billingMonth: string /* YYYY-MM */; fees: ClassFee[] }
  | { ok: false; memberId: string; billingMonth: string; error: string };
interface ClassFeeProvider {
  classFeesFor(memberId: string, billingMonth: string): Promise<ClassFeesResult>;
}
```

- `ok: true` with `fees: []` means no late cancellations. `ok: false` means fees could not be read
  (e.g. Classes unavailable): the provider resolves with it rather than rejecting. What the monthly charge does
  then is L-01's decision.
- `classFeesResultProblems(value: unknown): string[]` — runtime check of a provider result; `[]` means valid.
  L-03 uses it in its "provider output matches C-05" test.
- The fee amount and window are L-03's (R-12 rows); this contract holds no amounts.

Test fixtures: `tests/fixtures/class-fees/index.ts` — `TEST_CLASS_FEES` (invented amounts), plus
`testClassFeeProvider(fees)` (always `ok: true`) and `unavailableTestClassFeeProvider()` (always `ok: false`) for L-01's tests.
