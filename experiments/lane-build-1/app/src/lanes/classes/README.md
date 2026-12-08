# Classes lane (L-03): late class cancellation fees (R-12)

Import everything from `src/lanes/classes/index.ts`.

## What the integration pass must wire

1. **Load the R-12 rows at start-up.** Read `data/rule-table/R-12.rows.json` (path also exported as
   `R12_ROWS_PATH`), `JSON.parse` it and pass it through C-02 `loadRuleRows`. The result is `rows`.
   The file holds two rows under `R-12`: `lateCancelFeeCents` (1000) and `lateCancelWindowHours` (4).
   To change the fee or window, add a row with a later `effectiveFrom`; no code change.
2. **Supply a real Classes adapter** implementing `ClassesAdapter`:
   `bookingsFor(memberId, billingMonth) => Promise<ClassBooking[]>`, where a booking is
   `{ bookingId, className, classStartsAt, cancelledAt | null }` (ISO date-times). It should return the
   member's bookings cancelled in that month (extra bookings are filtered out) and reject/throw when the
   Classes system cannot be read. This lane ships no real adapter, only a test double.
3. **Create the C-05 provider:** `const provider = createClassFeeProvider({ classes: adapter, rows })`.
   Pass this same `provider` into L-01's monthly charge (plan step 3).
4. **Create the C-04 section:** `createClassesSection({ provider })` gives the `AccountSection`
   with id `classes`, title `Class fees`. Place it on the membership.account page.

## Behaviour

- A cancellation is late when it is made **less than** the window before the class starts (exactly 4 hours
  before is not late; at or after the start is late). The values used are those in effect on the
  cancellation date.
- A fee belongs to the billing month of its cancellation date (the date as written in `cancelledAt`).
- If the Classes system cannot be read, its data is malformed, or no R-12 row is in effect, the provider
  resolves `ok: false` (no fees) and the section says the fees could not be read and none has been charged.
