// L-02 choices for plan questions no rule answers. Each choice lives here (or in the config file named below) and nowhere else.
//
// 1. Reset period (plan question: "calendar month or billing month?")
//    Chosen: CALENDAR MONTH. Passes reset at 00:00 on the 1st of each month. The account screen's
//    billingMonth (YYYY-MM) is read as that calendar month.
export const RESET_PERIOD = 'calendar-month' as const;

/** The period key (YYYY-MM) a visit date (YYYY-MM-DD) counts against. Change this one function to move to billing months. */
export function periodOf(isoDate: string): string {
  return isoDate.slice(0, 7);
}

// 2. Frozen members (plan question: "does a frozen member keep them?")
//    Chosen: YES, the monthly allowance is not reduced by a freeze. The value lives in
//    config/guest-passes.json as "frozenMemberKeepsPasses" (true). Set it to false and a guest visit on a
//    day the member is frozen is refused (day pass offered); the allowance itself is still not prorated.

// 3. Day pass (plan question: "price and charging of the day pass offered for a refused guest")
//    Chosen: this lane OFFERS a day pass on refusal but does NOT charge it: L-02 uses no charge contract
//    (C-05 is not in its uses) and no rule gives a price. The price, if any, lives in config/guest-passes.json
//    as "dayPassPriceCents"; null means "price set at the front desk" and the offer says so.
export const DAY_PASS_CHARGED_BY_THIS_SYSTEM = false;

// 4. Visit time (not a plan question; needed for the midnight checks)
//    Chosen: a visit time is the club's local wall-clock time, "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm[:ss]",
//    with no UTC offset. The day and month come from the date part only, so 23:59 Friday is Friday and
//    00:00 Saturday is Saturday regardless of the server's time zone. Times with "Z" or an offset are refused
//    as input errors, so no visit is silently shifted across midnight.
