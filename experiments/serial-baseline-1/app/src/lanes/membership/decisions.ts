/**
 * L-01 decisions on questions no rule answers. Every choice lives here and only here.
 * Values that are business data (discount percent, month threshold, plan fees) are NOT here:
 * they are in data/rules/R-04.json and data/membership/plan-fees.json.
 */

/**
 * Boundary, R-04: a member with EXACTLY the threshold (12) consecutive months on the first day of the
 * billing month GETS the discount. "After 12 consecutive months" is read as "12 months completed".
 */
export const DISCOUNT_AT_EXACT_THRESHOLD = true;

/**
 * R-04 open question "does a freeze count toward the 12 months?": YES, freeze time counts
 * (the rule's current guess; front desk lead answered "Yes" in v6, not yet the owner).
 * Set to false for "freeze pauses the count": frozen days before the billing month then push the start later.
 */
export const FREEZE_COUNTS_TOWARD_LOYALTY = true;

/**
 * "Consecutive" after a cancellation or lapse: the member record's continuousStart is the first day of the
 * CURRENT unbroken membership. A member who cancels or lapses and rejoins gets a new continuousStart
 * (count restarts). No membership history is kept.
 */
export const LAPSE_RESETS_COUNT = true;

/** Discount rounding: discount cents = Math.round(base * percent / 100) (half up on whole cents). */
export function discountCents(baseCents: number, percent: number): number {
  return Math.round((baseCents * percent) / 100);
}

/**
 * When the monthly charge runs: on request (front desk or a scheduler calling runMonthlyCharge) for a
 * billing month; no scheduler is built. Each member is charged at most once per billing month: a second
 * run after success sends nothing.
 *
 * Payments failure: the whole charge (fee + every C-05 item) is one Payments request. If any fee provider
 * cannot answer, nothing is sent. If Payments refuses or errors, no charge record is stored, a failed
 * attempt is stored instead and shown on the account section; running again retries.
 */
export const ONE_CHARGE_PER_MONTH = true;

/** Late-cancellation and other C-05 fees are charged WITH the monthly charge (as C-05 assumes), not immediately. */
export const OTHER_FEES_CHARGED_MONTHLY = true;

/** A member frozen during (part of) a billing month still pays the full monthly fee: no rule says otherwise. */
export const FROZEN_MONTH_FEE_REDUCED = false;
