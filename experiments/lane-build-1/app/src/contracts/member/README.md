# Member and freeze allowance (C-03, implements R-09)

Import from `src/contracts/member/index.ts`. Pure functions, no I/O, no stored members.

Types:

- `MemberRecord` = `{ memberId: string; membershipStart: string /* YYYY-MM-DD */; freezes: FreezePeriod[] }`
- `FreezePeriod` = `{ startDate: string /* YYYY-MM-DD, first frozen day */; weeks: number /* whole, >= 1 */ }`.
  Week n covers `startDate + 7n` to `startDate + 7n + 6` days. Last frozen day: `freezeEndDate(period)`.
- `FreezeDecision` = `{ allowed: true }` or `{ allowed: false; year; remaining; reason }`.

R-09 (locked): a member may freeze up to `FREEZE_WEEKS_PER_CALENDAR_YEAR` (3) weeks per calendar year.
**A freeze week counts toward the calendar year in which that week starts.** The allowance resets on 1 January.

Functions:

- `freezeWeeksUsed(member, year): number` — weeks used in that calendar year.
- `freezeWeeksRemaining(member, year): number` — weeks left in that year (0 or more).
- `checkFreezeRequest(member, request: FreezePeriod): FreezeDecision` — refused whole if any week would take
  its year over the allowance; `reason` is a front-desk sentence. It does not check overlap with existing freezes
  and does not record anything: on `allowed: true` the caller appends the period to `member.freezes`.
- `freezeWeekStarts(period): string[]` — start date of each week (for freeze-aware date maths, e.g. R-04, R-15).
- `freezeEndDate(period): string` — last frozen day, inclusive.

All functions throw on a malformed date or a non-whole / zero week count.

Test members live in `tests/fixtures/member/` (ids start with `TEST-`; test data only).
