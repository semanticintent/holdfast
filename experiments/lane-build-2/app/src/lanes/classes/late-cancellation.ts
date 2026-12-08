// R-12: cancelling a class less than the window (4 hours) before it starts costs the fee ($10).
import { FEE_AT_EXACT_BOUNDARY, FEE_WHEN_CANCELLED_AFTER_START } from './decisions.ts';
import { isZonedDateTime } from './classes-source.ts';

export type R12Terms = { feeCents: number; windowMinutes: number };

/** Whole-minute-exact comparison in milliseconds. Returns true when the cancellation is late under R-12. */
export function isLateCancellation(classStartsAt: string, cancelledAt: string, windowMinutes: number): boolean {
  if (!isZonedDateTime(classStartsAt) || !isZonedDateTime(cancelledAt)) throw new Error('R-12: times must be ISO date-times with offset');
  if (!Number.isFinite(windowMinutes) || windowMinutes < 0) throw new Error('R-12: windowMinutes must be a non-negative number');
  const msBefore = Date.parse(classStartsAt) - Date.parse(cancelledAt);
  if (msBefore <= 0) return FEE_WHEN_CANCELLED_AFTER_START;
  const windowMs = windowMinutes * 60_000;
  if (msBefore === windowMs) return FEE_AT_EXACT_BOUNDARY;
  return msBefore < windowMs;
}

/** The fee in cents for one cancellation: terms.feeCents if late, else 0. */
export function lateCancellationFeeCents(classStartsAt: string, cancelledAt: string, terms: R12Terms): number {
  return isLateCancellation(classStartsAt, cancelledAt, terms.windowMinutes) ? terms.feeCents : 0;
}
