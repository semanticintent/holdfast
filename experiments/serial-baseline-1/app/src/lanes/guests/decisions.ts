/**
 * L-02 decisions on questions no rule answers. Every choice lives here and only here.
 * Business values (passes per month, eligible plans, allowed days, day pass price) are in config/guest-passes.json.
 */

/** Guest passes reset on the CALENDAR month of the visit (the billing month is the calendar month in this build). */
export const PASSES_RESET_ON = 'calendar-month' as const;

/**
 * A frozen member keeps the month's passes, but a guest visit on a day the member is frozen is refused
 * (the member is not attending while frozen). A day pass is still offered to the guest.
 */
export const REFUSE_VISITS_WHILE_FROZEN = true;

/**
 * Day pass offered when a guest visit is refused: price from config (dayPassPriceCents), paid at the front desk
 * on the spot. It is NOT added to the monthly charge (L-02 provides no C-05 items) and is not recorded here.
 */
export const DAY_PASS_PAID_AT_DESK = true;

/**
 * Visit time is the front desk's local wall-clock time, "YYYY-MM-DDTHH:mm", no time zone. The day of week and
 * the month come from that local date, so 23:59 Friday is Friday and 00:00 Saturday is Saturday.
 */
export const VISIT_TIME_IS_LOCAL = true;

/** Only accepted visits are recorded and count against the allowance; refused visits are not stored. */
export const RECORD_REFUSED_VISITS = false;
