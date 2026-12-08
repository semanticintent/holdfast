import type { FreezeRecord } from '../members/index.ts';

/** R-09 (locked): a member can freeze for up to 3 weeks per calendar year. */
export const FREEZE_WEEKS_PER_YEAR = 3;
export const FREEZE_DAYS_PER_YEAR = FREEZE_WEEKS_PER_YEAR * 7;

const DAY_MS = 86_400_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function dayNumber(iso: string): number {
  const m = ISO_DATE.exec(iso);
  if (!m) throw new Error(`not an ISO date: ${iso}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / DAY_MS;
}

/** Days of [start, end] (inclusive) that fall within the calendar year. */
function daysInYear(startDate: string, endDate: string, year: number): number {
  const from = Math.max(dayNumber(startDate), Date.UTC(year, 0, 1) / DAY_MS);
  const to = Math.min(dayNumber(endDate), Date.UTC(year, 11, 31) / DAY_MS);
  return to >= from ? to - from + 1 : 0;
}

/** Frozen days in a calendar year across the given freezes. */
export function frozenDaysInYear(freezes: readonly FreezeRecord[], year: number): number {
  return freezes.reduce((sum, f) => sum + daysInYear(f.startDate, f.endDate, year), 0);
}

/** Weeks of freeze used in a calendar year (may be fractional when freezes are not whole weeks). */
export function weeksUsed(freezes: readonly FreezeRecord[], year: number): number {
  return frozenDaysInYear(freezes, year) / 7;
}

export function daysRemaining(freezes: readonly FreezeRecord[], year: number): number {
  return Math.max(0, FREEZE_DAYS_PER_YEAR - frozenDaysInYear(freezes, year));
}

/** Weeks of freeze remaining in a calendar year (never below 0). */
export function weeksRemaining(freezes: readonly FreezeRecord[], year: number): number {
  return daysRemaining(freezes, year) / 7;
}

export type FreezeCheck = { fits: true } | { fits: false; reason: string };

/**
 * Whether a requested freeze fits within 3 weeks per calendar year, given the member's existing freezes.
 * A request spanning two years must fit in each year. Overlapping an existing freeze is refused.
 */
export function checkFreezeRequest(existing: readonly FreezeRecord[], requested: FreezeRecord): FreezeCheck {
  const start = dayNumber(requested.startDate);
  const end = dayNumber(requested.endDate);
  if (end < start) return { fits: false, reason: 'freeze ends before it starts' };
  const own = existing.filter((f) => f.memberId === requested.memberId);
  if (own.some((f) => dayNumber(f.startDate) <= end && start <= dayNumber(f.endDate))) {
    return { fits: false, reason: 'freeze overlaps an existing freeze' };
  }
  const firstYear = Number(requested.startDate.slice(0, 4));
  const lastYear = Number(requested.endDate.slice(0, 4));
  for (let year = firstYear; year <= lastYear; year++) {
    const asked = daysInYear(requested.startDate, requested.endDate, year);
    const left = daysRemaining(own, year);
    if (asked > left) {
      return { fits: false, reason: `only ${left} freeze day(s) left in ${year}; ${asked} requested` };
    }
  }
  return { fits: true };
}
