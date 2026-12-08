# Training lane (L-04, implements R-15)

Import everything from `src/lanes/training/index.ts`.

## What the integration pass must wire

1. **Section (C-04).** Build the section with
   `createTrainingSection({ packsFor, memberFor, today })` and place it on the account page.
   - `packsFor(memberId)` returns that member's `TrainingPack[]` (sync or Promise).
     Until a real store exists, `createInMemoryPackSource(packs)` gives you `packsFor`.
   - `memberFor(memberId)` returns the C-03 `MemberRecord` (or `undefined`). Only its `freezes` are read,
     and only if the R-15 freeze answer changes (see below). Pass `() => undefined` if no member store is wired.
   - `today()` returns today's ISO date; packs past their expiry date show as "Expired".
   - Section id `training`, title `Personal training`. `render` ignores `billingMonth` (packs are shown
     as of today) and never throws: a failing source renders "Training packs could not be read."
2. **Config (plan step 4).** None. R-15 lives in the lane, not in the C-02 rule table:
   `PACK_EXPIRY_DAYS` (90) and `FREEZE_EXPIRY_POLICY` in `expiry.ts`.
3. **Booking.** `bookSession(pack, sessionDate, freezes?)` returns `{ ok: true, pack }` (store the updated
   pack) or `{ ok: false, reason }`. It refuses an expired pack, a used-up pack, or a session before purchase.
   No booking screen is planned; wire it wherever sessions are booked.

## R-15 in one place

`expiry.ts` is the only file that knows R-15: `packExpiryDate(purchaseDate, freezes?)`,
`isExpiredOn(expiryDate, onDate)`, the 90 days and the freeze policy.

- Open question "Does a membership freeze move the expiry date?" Current answer: **expiry stays the same**
  (`FREEZE_EXPIRY_POLICY = 'expiry-stays'`). The other option, `'moves-by-freeze'` (each freeze that starts
  while the pack is live pushes expiry later by its length), is built and tested; switching is one line.
- Decided here: the expiry date is the last usable day; a pack is expired from the day after.
