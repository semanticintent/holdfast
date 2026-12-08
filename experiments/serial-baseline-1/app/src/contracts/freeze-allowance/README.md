# C-04 freeze-allowance

R-09 (locked): up to 3 weeks of freeze per calendar year. Pure functions over C-03 `FreezeRecord`s
(end date inclusive); counted in days (21 per year), reported in weeks (days / 7).

- `weeksUsed(freezes, year)`, `weeksRemaining(freezes, year)`, `frozenDaysInYear`, `daysRemaining`
- `checkFreezeRequest(existing, requested)` → `{ fits: true }` or `{ fits: false, reason }`.
  A request spanning new year must fit in each year; overlapping an existing freeze is refused.

Tests hold the R-09 examples.
