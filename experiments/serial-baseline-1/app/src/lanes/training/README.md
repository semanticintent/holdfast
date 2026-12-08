# L-04 training

Personal training pack purchases per member, R-15 expiry (90 days after purchase), session use, and the
training-packs section of the account screen.

## For integration (`index.ts`)

- `createTrainingLane({ dataDir, members, today? })` returns `{ recordPurchase, useSession, packsFor, section }`.
  - `members` is a C-03 `MemberReader` (L-01's store, wired by integration).
  - `today` sets the date used for Active/Expired on the screen (defaults to the real date).
- `dataDir` has no default. Shipped store: `data/training/packs.json`.

## Rule value and choices (all in `decisions.ts`)

- `PACK_EXPIRY_DAYS = 90` (R-15, assumed; a change from the training lead touches only this line).
- A session on the expiry date is accepted; the day after is refused.
- R-15 open question: a freeze does NOT move the expiry date (`FREEZE_MOVES_EXPIRY = false`; if switched on,
  freezes are read through C-03, which already exposes them).
- Expired packs stay on the screen, marked Expired.
