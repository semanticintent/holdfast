/**
 * L-04 rule value and decisions. Every one lives here and only here.
 */

/** R-15 (assumed, owner: training lead): a personal training pack expires this many days after purchase. */
export const PACK_EXPIRY_DAYS = 90;

/**
 * Boundary: a session used ON the expiry date is ACCEPTED; the expiry date is the last usable day.
 * (5-pack bought 2 Nov 2026 → expires 31 Jan 2027 → usable on 31 Jan, refused on 1 Feb.)
 */
export const SESSION_ON_EXPIRY_DATE_ACCEPTED = true;

/**
 * R-15 open question "does a membership freeze move the expiry date?": NO, expiry stays the same (first option).
 * Set to true to move expiry later by the frozen days that fall between purchase and expiry (read through C-03).
 */
export const FREEZE_MOVES_EXPIRY = false;
