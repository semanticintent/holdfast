/**
 * L-03 decisions on questions no rule answers. Every choice lives here and only here.
 * Fee amount and window are business values in data/rules/R-12.json, not here.
 */

/**
 * Boundary, R-12 "less than 4 hours": a cancellation EXACTLY at the window (4:00 before start) is NOT late, no fee.
 * One minute later (3:59 before) is late. A cancellation after the class started is late.
 */
export function isLate(minutesBeforeStart: number, windowMinutes: number): boolean {
  return minutesBeforeStart < windowMinutes;
}

/** Times from Classes are local wall-clock times "YYYY-MM-DDTHH:mm", no time zone. */
export const CLASS_TIMES_ARE_LOCAL = true;

/** A fee belongs to the billing month of the cancellation time, and its chargedAt is the cancellation time. */
export const FEE_MONTH_FROM_CANCELLATION = true;

/** Fee charged with the monthly charge (C-05 assumes monthly), not immediately. */
export const FEE_CHARGED_MONTHLY = true;

/**
 * Classes unavailable: no fee is invented. The C-05 provider REJECTS (so L-01 sends no monthly charge rather than
 * one that may miss fees); the section shows fees already recorded plus a "class data missing" notice.
 * A cancellation whose booking is missing (no class start time) gets NO fee and is listed as missing data.
 */
export const PROVIDER_REJECTS_WHEN_CLASSES_UNAVAILABLE = true;
