// L-01 choices for questions no rule answers. Every such choice lives here and nowhere else.
// Each one is reported to the plan; change it here and the tests that name it.

/**
 * R-04 boundary: "after 12 consecutive months". A member who has completed exactly the threshold number
 * of months on the first day of the billing month GETS the discount (months >= threshold).
 */
export const DISCOUNT_AT_EXACT_THRESHOLD = true;

/**
 * R-04 open question "Does a freeze count toward the 12 months?". Current guess (answered Yes in v6 by the
 * front desk lead; the rule owner is the membership manager): freeze weeks count. Set to false to make a
 * freeze pause the count (frozen days before the counting date push the start forward).
 */
export const FREEZE_COUNTS_TOWARD_LOYALTY = true;

/**
 * Plan question "what 'consecutive' means after a cancellation or lapse": months are counted from the
 * member record's continuousStart only. A cancellation or lapse ends the unbroken membership; whoever
 * re-enters the member sets continuousStart to the re-join date (no history is kept, so C-03 is not widened).
 */
export const CONSECUTIVE_MEANS = 'counted from continuousStart; a lapse or cancellation resets continuousStart' as const;

/**
 * The day the loyalty months and the rule-table values are read for a billing month: its first day.
 */
export function countingDate(billingMonth: string): string {
  return `${billingMonth}-01`;
}

/** Rounding of the discount amount in whole cents: half a cent and above rounds up. */
export function roundDiscountCents(exact: number): number {
  return Math.round(exact);
}

/**
 * Base monthly fee for each plan: no rule gives it. It lives in ONE place, the rows file
 * data/membership/plan-fees.json (C-02 row shape, ruleKey PLAN_FEE_RULE_KEY, valueName = plan name,
 * value = whole cents). The file ships empty: no plan fee has been given, so none is invented.
 */
export const PLAN_FEE_RULE_KEY = 'plan-fee';

/**
 * When the monthly charge runs: once per member per billing month, on or after the first day of the
 * billing month (earlier runs are refused), when the caller (a scheduler or the front desk) calls runMonthlyCharge. It is idempotent:
 * a month already charged is never charged again.
 *
 * When Payments fails: nothing is recorded as charged, the failure is recorded and shown at the front
 * desk in the membership section, and running again retries with the same idempotency key.
 * When a C-05 fee provider cannot be read, nothing is sent (no partial charge) and the same happens.
 */
export function chargeMayRun(billingMonth: string, today: string): boolean {
  return today >= countingDate(billingMonth);
}

// Not asked by the plan, decided here: a freeze does not reduce the monthly fee; the full (discounted)
// fee is charged in a month that contains a freeze.
