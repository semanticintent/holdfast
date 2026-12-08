// R-04: loyalty discount off the monthly fee after N consecutive months of membership.
// Threshold and percent come from the R-04 rows through the C-02 loader; nothing here is a business value.
// Freeze counts toward the months (R-04 "current guess", answered Yes in v6): freezes are ignored here.
import { numberInEffect } from '../../contracts/rule-table/index.ts';
import type { RuleTableRow } from '../../contracts/rule-table/index.ts';
import type { MemberRecord } from '../../contracts/member/index.ts';

export const R04 = 'R-04';
export const R04_THRESHOLD_MONTHS = 'thresholdMonths';
export const R04_DISCOUNT_PERCENT = 'discountPercent';

export type LoyaltyTerms = { thresholdMonths: number; discountPercent: number };

export type DiscountedFee = {
  baseCents: number;
  discountCents: number;
  feeCents: number;
  discountApplied: boolean;
  /** Terms in effect on the date the fee was worked out. */
  terms: LoyaltyTerms;
  /** First day the member qualifies (membership start + threshold months). */
  qualifiesFrom: string;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function checkDate(d: string, what: string): void {
  if (!ISO_DATE.test(d) || new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) !== d) {
    throw new Error(`billing: ${what} must be an ISO date YYYY-MM-DD, got "${d}"`);
  }
}

/** R-04 terms in effect on a date, read from the rows. */
export function loyaltyTermsOn(rows: readonly RuleTableRow[], onDate: string): LoyaltyTerms {
  const thresholdMonths = numberInEffect(rows, R04, R04_THRESHOLD_MONTHS, onDate);
  const discountPercent = numberInEffect(rows, R04, R04_DISCOUNT_PERCENT, onDate);
  if (!Number.isInteger(thresholdMonths) || thresholdMonths < 0) {
    throw new Error(`billing: R-04 thresholdMonths must be a whole number >= 0, got ${thresholdMonths}`);
  }
  if (discountPercent < 0 || discountPercent > 100) {
    throw new Error(`billing: R-04 discountPercent must be 0..100, got ${discountPercent}`);
  }
  return { thresholdMonths, discountPercent };
}

/**
 * `start` plus `months` calendar months. When the day does not exist in the target month
 * (e.g. 31 January + 1 month) it falls on the last day of that month.
 */
export function addMonths(start: string, months: number): string {
  checkDate(start, 'date');
  const y = Number(start.slice(0, 4));
  const m = Number(start.slice(5, 7)) - 1 + months;
  const d = Number(start.slice(8, 10));
  const ty = y + Math.floor(m / 12);
  const tm = ((m % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return new Date(Date.UTC(ty, tm, Math.min(d, lastDay))).toISOString().slice(0, 10);
}

/** Whether the member has completed the R-04 threshold of consecutive months on `onDate`. */
export function loyaltyApplies(member: MemberRecord, onDate: string, terms: LoyaltyTerms): boolean {
  checkDate(onDate, 'onDate');
  return onDate >= addMonths(member.membershipStart, terms.thresholdMonths);
}

/** The monthly fee on `onDate` with any R-04 discount applied. Discount rounds to the nearest cent. */
export function discountedFee(
  baseCents: number,
  member: MemberRecord,
  onDate: string,
  rows: readonly RuleTableRow[],
): DiscountedFee {
  if (!Number.isInteger(baseCents) || baseCents < 0) {
    throw new Error(`billing: monthly fee must be whole cents >= 0, got ${baseCents}`);
  }
  const terms = loyaltyTermsOn(rows, onDate);
  const discountApplied = loyaltyApplies(member, onDate, terms);
  const discountCents = discountApplied ? Math.round((baseCents * terms.discountPercent) / 100) : 0;
  return {
    baseCents,
    discountCents,
    feeCents: baseCents - discountCents,
    discountApplied,
    terms,
    qualifiesFrom: addMonths(member.membershipStart, terms.thresholdMonths),
  };
}
