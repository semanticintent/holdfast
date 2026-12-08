/**
 * A dated freeze: whole weeks starting on `startDate`.
 * Week n (0-based) covers startDate + 7n days through startDate + 7n + 6 days.
 */
export type FreezePeriod = {
  /** ISO date `YYYY-MM-DD`: first frozen day. */
  startDate: string;
  /** Whole weeks, at least 1. */
  weeks: number;
};

export type MemberRecord = {
  memberId: string;
  /** ISO date `YYYY-MM-DD`: first day of membership. */
  membershipStart: string;
  /** Freezes already recorded, in any order. */
  freezes: readonly FreezePeriod[];
};

/** R-09 (locked, lives in this contract): freeze weeks allowed per calendar year. */
export const FREEZE_WEEKS_PER_CALENDAR_YEAR = 3;

export type FreezeDecision =
  | { allowed: true }
  | {
      allowed: false;
      /** Calendar year whose allowance the request would exceed. */
      year: number;
      /** Weeks still free in that year before this request. */
      remaining: number;
      reason: string;
    };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

function toUtcMs(isoDate: string): number {
  if (!ISO_DATE.test(isoDate)) throw new Error(`member: expected ISO date YYYY-MM-DD, got "${isoDate}"`);
  const ms = Date.parse(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== isoDate) {
    throw new Error(`member: invalid date "${isoDate}"`);
  }
  return ms;
}

function checkWeeks(weeks: number): void {
  if (!Number.isInteger(weeks) || weeks < 1) throw new Error(`member: freeze weeks must be a whole number >= 1, got ${weeks}`);
}

/**
 * ISO start date of each week of a freeze period. A freeze week counts toward
 * the calendar year in which that week starts.
 */
export function freezeWeekStarts(period: FreezePeriod): string[] {
  checkWeeks(period.weeks);
  const start = toUtcMs(period.startDate);
  const out: string[] = [];
  for (let n = 0; n < period.weeks; n++) {
    out.push(new Date(start + n * 7 * DAY_MS).toISOString().slice(0, 10));
  }
  return out;
}

/** ISO date of the last frozen day of a period (inclusive). */
export function freezeEndDate(period: FreezePeriod): string {
  checkWeeks(period.weeks);
  return new Date(toUtcMs(period.startDate) + (period.weeks * 7 - 1) * DAY_MS).toISOString().slice(0, 10);
}

function weeksInYear(periods: readonly FreezePeriod[], year: number): number {
  let count = 0;
  for (const p of periods) {
    for (const w of freezeWeekStarts(p)) if (Number(w.slice(0, 4)) === year) count++;
  }
  return count;
}

/** Freeze weeks the member has used in a calendar year. */
export function freezeWeeksUsed(member: MemberRecord, year: number): number {
  return weeksInYear(member.freezes, year);
}

/** Freeze weeks left in a calendar year (never below 0). */
export function freezeWeeksRemaining(member: MemberRecord, year: number): number {
  return Math.max(0, FREEZE_WEEKS_PER_CALENDAR_YEAR - freezeWeeksUsed(member, year));
}

/**
 * Whether a requested freeze is allowed under R-09. Each requested week counts
 * toward the calendar year it starts in; the request is refused whole if any
 * year would go over the allowance.
 */
export function checkFreezeRequest(member: MemberRecord, request: FreezePeriod): FreezeDecision {
  const years = [...new Set(freezeWeekStarts(request).map((w) => Number(w.slice(0, 4))))].sort((a, b) => a - b);
  for (const year of years) {
    const remaining = freezeWeeksRemaining(member, year);
    const asked = weeksInYear([request], year);
    if (asked > remaining) {
      return {
        allowed: false,
        year,
        remaining,
        reason:
          `Freeze refused: ${asked} week(s) requested in ${year}, ${remaining} of ` +
          `${FREEZE_WEEKS_PER_CALENDAR_YEAR} left. The allowance resets on 1 January.`,
      };
    }
  }
  return { allowed: true };
}
