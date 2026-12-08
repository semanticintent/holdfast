# C-04 freeze-allowance (R-09)

R-09 (locked): a member can freeze their membership for up to 3 weeks per calendar year.
Pure functions over C-03 `Freeze` records (dates inclusive). Import from `src/contracts/freeze-allowance/index.ts`.

- `FREEZE_WEEKS_PER_YEAR = 3` — the R-09 value; it lives here and nowhere else.
- `freezeDaysUsed(freezes, year)` / `freezeWeeksUsed(freezes, year)` — frozen days/weeks falling in calendar `year`
  (weeks = days / 7, may be fractional). A freeze across New Year counts its days in each year.
- `freezeDaysRemaining(freezes, year)` / `freezeWeeksRemaining(freezes, year)` — what is left of 21 days / 3 weeks (never below 0).
- `checkFreezeRequest(existing, requested): FreezeCheck` —
  `{ ok: true }` or `{ ok: false, reason: 'invalid-dates' | 'overlaps-existing' | 'exceeds-allowance', year? }`.
  Refused when the dates are not real ISO dates or end is before start, when it overlaps one of the member's existing
  freezes, or when, in any calendar year it touches, used + requested days would exceed 21. Exactly 21 days is allowed.
  Only `existing` freezes with the requested `memberId` are counted.

Pass the member's freezes (e.g. from `MemberReader.getFreezes`). A refused request must not be stored (L-01).
