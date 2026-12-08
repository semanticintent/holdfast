# L-03 class late-cancellation fees (R-12)

Import only from `src/lanes/classes/index.ts`.

## What the integration pass must wire

1. Make one service: `const lateFees = createDefaultLateFeeService();`
   This uses the stand-in Classes adapter (`data/classes/stand-in-classes.json`), keeps the fee record in
   `data/classes/late-fees.json`, and reads R-12 from `data/rules/R-12.json`.
   To use a real Classes system, pass an object that implements `ClassesSource` with `kind: 'real'`:
   `createDefaultLateFeeService(realClasses)`. No real adapter is built (see below).
2. Register `lateFees.provider` (a C-05 `ChargeProvider`) with L-01 as a fee provider for the monthly charge.
   It gives one `late-cancellation-fee` item for each recorded fee. The item's `reference` is the cancellation id.
   It throws `ChargesUnavailableError` when Classes cannot be read.
3. Place `lateFees.section` (a C-06 `AccountSection`, id `late-fees`) on the account page after the L-01 freeze
   weeks and before L-04 packs. It never throws when Classes is down. Instead it shows a "missing" notice.
4. `lateFees.classesKind` is `'stand-in'` or `'real'`. The section already shows an info notice when the data
   comes from the stand-in.
5. For end-to-end tests, use `createLateFeeService({ classes, store, rulesPath })` with temp files or
   `memoryLateFeeStore()`. Never point tests at `data/classes/`.
   Test cancellations must be on or after 2026-12-18, the date the R-12 rows take effect.

## Choices (all in `decisions.ts`)

- Exactly 4 hours before start is not late, so there is no fee (`FEE_AT_EXACT_BOUNDARY = false`).
- A cancellation at or after the start time counts as late.
- Cancellation with no matching booking: no fee, and the section lists it as missing data.
- Classes down: the provider throws, and the section shows a missing notice plus any fees already recorded.
- The rule row used is the one in force on the cancellation's local date. The fee goes in the month of that date.
- A fee is recorded once per cancellation id and once per booking. A recorded fee keeps its amount.
