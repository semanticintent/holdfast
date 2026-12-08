# L-01 membership lane

Members, freezes, the monthly fee with the R-04 loyalty discount, the monthly charge to Payments, and the
membership section of the account screen. Import everything from `src/lanes/membership/index.ts`.

## What the integration pass must wire

1. **One store.** Create one `new MembershipStore()` (uses `data/membership/`). It implements the C-03
   `MemberReader`: pass this same object to L-02 and L-04 wherever they take a `MemberReader`.
2. **Fee providers.** Build `MembershipDeps`:
   `{ store, feeProviders: [<L-03's C-05 ChargeProvider>], payments, today? }`.
   L-01 never imports L-03; it only sees L-03 through this list.
3. **Payments.** Only the stand-in exists: `createStandInPayments()` (in memory, `kind: 'stand-in'`). No
   description of the real Payments system was supplied, so no real adapter was built. A real one implements
   `PaymentsGateway` (`kind: 'real'`, `submitCharge(request)` charging the whole request or throwing
   `PaymentsError` having charged nothing; it must honour `idempotencyKey`). Every charge record says which was used.
4. **Account section.** `createMembershipSection(deps)` returns the C-06 `AccountSection` (id `membership`).
   It contains the fee, discount, fees charged this month, charge status and freeze weeks remaining, so the
   "L-01 freeze weeks within its section" placement is already done; place the block first.
5. **Running the charge.** Call `runMonthlyCharge(deps, memberId, billingMonth)` on or after the 1st of the
   month (a scheduler or a front-desk button; neither is in this lane). It is idempotent and returns
   `charged | already-charged | failed | not-due | unknown-member`.
6. **Freezes.** Take freeze requests through `requestFreeze(store, freeze)`; never call `store.addFreeze` directly.
7. **Data to supply before go-live.** `data/membership/plan-fees.json` ships empty (no rule gives a base fee per
   plan). Add C-02 rows `{ "ruleKey": "plan-fee", "valueName": "<plan name>", "value": <cents>, "effectiveFrom": "YYYY-MM-DD" }`.
   Until then the section shows "Monthly fee cannot be worked out". Member records (`members.json`) also ship empty;
   where they come from is an open plan question.

## Choices (all in `choices.ts`)

- Exactly 12 months on the 1st of the billing month: discount applies.
- A freeze counts toward the 12 months (R-04 current guess; flip `FREEZE_COUNTS_TOWARD_LOYALTY` to pause instead).
- "Consecutive" = counted from `continuousStart`; a lapse or cancellation is recorded by putting the member with a new `continuousStart`.
- Discount rounded to the nearest cent.
- The charge runs on or after the 1st; Payments or fee-provider failure records a failure (no charge, no items),
  shown as a warning in the section; running again retries with the same idempotency key.
- A freeze does not reduce the monthly fee.

## Tests

`node --test "src/lanes/membership/**/*.test.ts"`. Tests use temp folders only (`test-env.ts`), never `data/membership/`.
