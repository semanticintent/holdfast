# L-03 classes

Reads class cancellations from Classes, decides whether each is late under R-12, records the fee once per booking,
provides fees as C-05 charge items for L-01's monthly charge, and renders the late-cancellation section.

## For integration (`index.ts`)

- `createClassesLane({ dataDir, classes, rulesFile? })` returns `{ classes, sync, feeProvider, section }`.
  - `feeProvider` is the C-05 `FeeProvider`; register it with L-01. It rejects when Classes is unavailable.
- `createStandInClasses(initial?)` — STAND-IN Classes (`add`, `setAvailable`). No real Classes adapter is built:
  no Classes system or API description was available. A real adapter implements `ClassesPort`
  (`kind: 'real'`, `cancellationsFor(memberId, billingMonth)`).
- `dataDir` has no default. Shipped store: `data/classes/fees.json`.

## Data

`data/rules/R-12.json` — two rows under R-12: `feeCents` (1000) and `windowMinutes` (240), read through the C-02
loader on the cancellation date.

## Choices (all in `decisions.ts`)

- Exactly 4 hours before start: not late, no fee ("less than 4 hours"). Cancelling after the start is late.
- Times are local wall-clock `YYYY-MM-DDTHH:mm`. A fee belongs to the month of the cancellation; chargedAt is the cancellation time.
- Fees are charged with the monthly charge.
- Classes unavailable: no fee invented; the provider rejects (L-01 then sends no charge); the section shows recorded
  fees with a "class data missing" notice. A cancellation whose booking is missing gets no fee and is listed as missing.
