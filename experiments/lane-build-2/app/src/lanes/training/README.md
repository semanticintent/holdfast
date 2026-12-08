# L-04 personal training packs

Records pack purchases per member, computes each pack's expiry (R-15), and renders the training-packs
section of the membership.account screen. Import everything from `src/lanes/training/index.ts`.

## What the integration pass must wire

1. **Member reader (C-03).** Pass L-01's member store as `members` to both the store and the section:
   ```ts
   const store = createTrainingStore({ members: l01MemberReader });          // file: data/training/packs.json
   const trainingSection = createTrainingSection({ store, members: l01MemberReader, today: () => todayIso() });
   ```
   `filePath` defaults to `data/training/packs.json` (relative to the process working directory); pass an
   absolute path if the app runs from elsewhere. The file is created on first purchase.
2. **Clock.** `today` returns today's ISO date. Expired/active status is judged on that day, not on the
   billing month the screen is opened for (the section ignores `billingMonth`).
3. **Placement.** `trainingSection` is a C-06 `AccountSection` with id `training`, title
   "Personal training packs". Per the plan it goes last (after L-03 late fees).
4. **Routes (if any).** Front-desk actions map to `store.recordPurchase({ memberId, sessions, purchased })`
   and `store.useSession(packId, date)`. `useSession` returns `{ ok: false, reason }` for a refusal
   (`expired`, `before-purchase`, `no-sessions-left`, `unknown-pack`); `recordPurchase` throws on bad input.

## Choices (all in `config.ts`, one value each)

- `PACK_EXPIRY_DAYS = 90` (R-15, assumed, training lead).
- `SESSION_ON_EXPIRY_DATE = 'accepted'`: the expiry date is the last usable day.
- `FREEZE_MOVES_EXPIRY = false`: R-15 open question, option "expiry stays the same". Setting it `true`
  makes freeze days inside a pack's life move its expiry later (already implemented and tested); freezes
  are read through C-03 `getFreezes`, so nothing else needs wiring.
