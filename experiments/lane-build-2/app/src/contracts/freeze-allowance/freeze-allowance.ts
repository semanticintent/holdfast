// R-09 (locked): a member can freeze their membership for up to 3 weeks per calendar year.
import type { Freeze } from '../members/index.ts';

/** R-09: freeze weeks allowed per calendar year. */
export const FREEZE_WEEKS_PER_YEAR = 3;
const DAYS_PER_WEEK = 7;
const ALLOWED_DAYS = FREEZE_WEEKS_PER_YEAR * DAYS_PER_WEEK;
const DAY_MS = 86_400_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function dayNumber(iso: string): number {
  if (!ISO_DATE.test(iso)) throw new Error(`not an ISO date: ${iso}`);
  const ms = Date.parse(`${iso}T00:00:00Z`);
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== iso) throw new Error(`not an ISO date: ${iso}`);
  return ms / DAY_MS;
}

/** Days of [start, end] (inclusive) that fall in `year`. */
function daysInYear(start: string, end: string, year: number): number {
  const from = Math.max(dayNumber(start), Date.UTC(year, 0, 1) / DAY_MS);
  const to = Math.min(dayNumber(end), Date.UTC(year, 11, 31) / DAY_MS);
  return to >= from ? to - from + 1 : 0;
}

/** Frozen days in calendar `year` across the given freezes (one member's). Inclusive dates. */
export function freezeDaysUsed(freezes: readonly Freeze[], year: number): number {
  return freezes.reduce((sum, f) => sum + daysInYear(f.start, f.end, year), 0);
}

/** Frozen weeks in calendar `year` (days / 7; may be fractional). */
export function freezeWeeksUsed(freezes: readonly Freeze[], year: number): number {
  return freezeDaysUsed(freezes, year) / DAYS_PER_WEEK;
}

/** Freeze days still available in calendar `year` (never below 0). */
export function freezeDaysRemaining(freezes: readonly Freeze[], year: number): number {
  return Math.max(0, ALLOWED_DAYS - freezeDaysUsed(freezes, year));
}

/** Freeze weeks still available in calendar `year` (days / 7; may be fractional; never below 0). */
export function freezeWeeksRemaining(freezes: readonly Freeze[], year: number): number {
  return freezeDaysRemaining(freezes, year) / DAYS_PER_WEEK;
}

export type FreezeCheck =
  | { ok: true }
  | { ok: false; reason: 'invalid-dates' | 'overlaps-existing' | 'exceeds-allowance'; year?: number };

/**
 * Whether `requested` fits R-09 given the member's `existing` freezes.
 * Refused if its dates are invalid (end before start), it overlaps an existing freeze,
 * or, in any calendar year it touches, used days plus requested days would exceed 3 weeks.
 * Only `existing` freezes with the same memberId as `requested` are counted.
 */
export function checkFreezeRequest(existing: readonly Freeze[], requested: Freeze): FreezeCheck {
  let start: number;
  let end: number;
  try {
    start = dayNumber(requested.start);
    end = dayNumber(requested.end);
  } catch {
    return { ok: false, reason: 'invalid-dates' };
  }
  if (end < start) return { ok: false, reason: 'invalid-dates' };
  const mine = existing.filter((f) => f.memberId === requested.memberId);
  for (const f of mine) {
    if (dayNumber(f.start) <= end && start <= dayNumber(f.end)) return { ok: false, reason: 'overlaps-existing' };
  }
  const firstYear = Number(requested.start.slice(0, 4));
  const lastYear = Number(requested.end.slice(0, 4));
  for (let year = firstYear; year <= lastYear; year++) {
    if (freezeDaysUsed(mine, year) + daysInYear(requested.start, requested.end, year) > ALLOWED_DAYS) {
      return { ok: false, reason: 'exceeds-allowance', year };
    }
  }
  return { ok: true };
}
