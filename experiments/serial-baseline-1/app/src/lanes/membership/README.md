# L-01 membership

Member and freeze records, freeze requests (C-04 allowance), monthly fee with the R-04 loyalty discount,
monthly charge (fee + every C-05 item) sent to Payments, and the membership section of the account screen.

## For integration (`index.ts`)

- `createMembershipLane({ dataDir, payments, rulesFile?, planFeesFile?, now? })` returns
  `{ store, reader, payments, registerFeeProvider, requestFreeze, monthlyFee, previewMonthlyCharge, runMonthlyCharge, section }`.
  - `reader` is the C-03 `MemberReader` for L-02 and L-04.
  - `registerFeeProvider(p)` adds a C-05 provider (L-03) to the monthly charge.
  - `section` is the C-06 section: fee, discount, fees this month, charge status, freeze weeks remaining.
- `createStandInPayments()` — STAND-IN Payments. No real Payments adapter is built: no Payments system or API
  description was available. A real adapter implements `PaymentsPort` (`kind: 'real'`, `charge(request)`).
- `dataDir` has no default. Shipped store: `data/membership/` (members.json, freezes.json, charges.json).

## Data

- `data/rules/R-04.json` — discountPercent and monthsThreshold rows, read through the C-02 loader on the first
  day of the billing month. Editing a row changes the fee with no code change.
- `data/membership/plan-fees.json` — base monthly fee per plan (cents). ASSUMED values; no rule gives them.

## Choices (all in `decisions.ts`)

- Exactly 12 months on the first day of the billing month: discount applies.
- R-04 open question: freeze time counts toward the 12 months (switch `FREEZE_COUNTS_TOWARD_LOYALTY`).
- "Consecutive": counted from `continuousStart`; a lapse or cancellation and rejoin sets a new start.
- Discount rounded to whole cents with `Math.round`.
- Monthly charge runs on request for a billing month; once per member per month. All or nothing: a provider that
  cannot answer, or a Payments refusal or error, stores a failed attempt (shown on the section) and no charge.
- Other fees are charged with the monthly charge. A frozen member pays the full fee for the month.
