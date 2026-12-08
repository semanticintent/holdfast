// L-03 choices for questions no rule answers. Each choice lives here and nowhere else.
import { fileURLToPath } from 'node:url';

/**
 * R-12 says "less than 4 hours before it starts". A cancellation exactly at the window boundary
 * (exactly 4 hours before start) is NOT late, so no fee. Set to true to charge at the boundary.
 */
export const FEE_AT_EXACT_BOUNDARY = false;

/**
 * A cancellation made at or after the class start time counts as late (it is "less than 4 hours before").
 */
export const FEE_WHEN_CANCELLED_AFTER_START = true;

/**
 * A cancellation whose booking Classes cannot find gets no fee (we cannot know the start time);
 * the account section lists it as missing data. It does not block other fees or the monthly charge.
 */
export const MISSING_BOOKING_HANDLING: 'no-fee-list-as-missing' = 'no-fee-list-as-missing';

/**
 * Classes unreachable: chargesFor throws ChargesUnavailableError (C-05), so the monthly charge is not
 * sent without late fees; the section shows a "missing" notice plus any fees already recorded earlier.
 */
export const SHOW_RECORDED_FEES_WHEN_CLASSES_DOWN = true;

/**
 * Which R-12 row applies: the one in force on the local date of the cancellation (the date written in
 * cancelledAt). Cancellations before the rows' effectiveFrom (go-live 2026-12-18) are not charged.
 */
export const RULE_DATE_IS_CANCELLATION_DATE = true;

/**
 * Late fees are charged with the monthly charge (the C-05 assumption), in the billing month of the
 * cancellation's local date; L-03 never charges Payments itself.
 *
 * Classes adapter: no real Classes system (address, API or spec) was available to this build, so the
 * stand-in (a JSON file, data/classes/stand-in-classes.json) is the adapter in use. A real adapter only
 * needs to implement ClassesSource with kind 'real'.
 */
export const CLASSES_ADAPTER_IN_USE: 'real' | 'stand-in' = 'stand-in';

/** Default locations (repo-relative to this file). Tests always pass temp paths instead. */
export const DEFAULT_R12_ROWS_PATH = fileURLToPath(new URL('../../../data/rules/R-12.json', import.meta.url));
export const DEFAULT_STAND_IN_CLASSES_PATH = fileURLToPath(new URL('../../../data/classes/stand-in-classes.json', import.meta.url));
export const DEFAULT_LATE_FEE_STORE_PATH = fileURLToPath(new URL('../../../data/classes/late-fees.json', import.meta.url));
