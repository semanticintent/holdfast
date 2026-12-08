// R-15 (status: assumed, likely-to-change: high, lives in this lane).
// Every part of the R-15 answer lives in THIS FILE: the 90 days, the open freeze question,
// and whether the expiry day itself is still usable. Change R-15 here and nowhere else.
import type { FreezePeriod } from '../../contracts/member/index.ts';
import { freezeWeekStarts } from '../../contracts/member/index.ts';

/** R-15: days from purchase to expiry. */
export const PACK_EXPIRY_DAYS = 90;

/**
 * R-15 open question: "Does a membership freeze move the expiry date?"
 * - 'expiry-stays'     : expiry stays the same (current answer: the rule as written says nothing about freezes)
 * - 'moves-by-freeze'  : expiry moves later by the length of each freeze that starts while the pack is live
 */
export type FreezeExpiryPolicy = 'expiry-stays' | 'moves-by-freeze';
export const FREEZE_EXPIRY_POLICY: FreezeExpiryPolicy = 'expiry-stays';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

function toUtcMs(isoDate: string): number {
  if (!ISO_DATE.test(isoDate)) throw new Error(`training: expected ISO date YYYY-MM-DD, got "${isoDate}"`);
  const ms = Date.parse(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== isoDate) {
    throw new Error(`training: invalid date "${isoDate}"`);
  }
  return ms;
}

function addDays(isoDate: string, days: number): string {
  return new Date(toUtcMs(isoDate) + days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * The one R-15 expiry calculation: the date a pack bought on `purchaseDate` expires.
 * `freezes` are the member's dated freezes (C-03); they matter only under 'moves-by-freeze'.
 * Example (R-15): 5-pack bought 2026-11-02 → expires 2027-01-31.
 */
export function packExpiryDate(
  purchaseDate: string,
  freezes: readonly FreezePeriod[] = [],
  policy: FreezeExpiryPolicy = FREEZE_EXPIRY_POLICY,
): string {
  let expiry = addDays(purchaseDate, PACK_EXPIRY_DAYS);
  if (policy === 'moves-by-freeze') {
    const sorted = [...freezes].sort((a, b) => a.startDate.localeCompare(b.startDate));
    for (const f of sorted) {
      freezeWeekStarts(f); // validates the period (C-03 throws on a malformed one)
      if (f.startDate >= purchaseDate && f.startDate <= expiry) expiry = addDays(expiry, f.weeks * 7);
    }
  }
  return expiry;
}

/**
 * Whether a pack with this expiry date is expired on `onDate`.
 * Decided here: the expiry date is the last usable day; the pack is expired from the day after.
 */
export function isExpiredOn(expiryDate: string, onDate: string): boolean {
  toUtcMs(expiryDate);
  toUtcMs(onDate);
  return onDate > expiryDate;
}

export { toUtcMs as checkIsoDate };
