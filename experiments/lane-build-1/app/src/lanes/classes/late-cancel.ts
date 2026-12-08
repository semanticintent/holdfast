// R-12: cancelling a class less than <window> hours before it starts costs <fee>.
// Amount and window live in data/rule-table/R-12.rows.json, read through C-02.
import { numberInEffect } from '../../contracts/rule-table/index.ts';
import type { RuleTableRow } from '../../contracts/rule-table/index.ts';
import type { ClassFee, ClassFeeProvider, ClassFeesResult } from '../../contracts/class-fees/index.ts';
import type { ClassBooking, ClassesAdapter } from './classes-adapter.ts';

export const R12_RULE_KEY = 'R-12';
export const R12_FEE_CENTS = 'lateCancelFeeCents';
export const R12_WINDOW_HOURS = 'lateCancelWindowHours';

const HOUR_MS = 3_600_000;
const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/;

function parseDateTime(v: unknown, what: string): number {
  if (typeof v !== 'string' || !ISO_DATE_TIME.test(v)) throw new Error(`${what} is not an ISO date-time`);
  const ms = Date.parse(v);
  if (Number.isNaN(ms)) throw new Error(`${what} is not a valid date-time`);
  return ms;
}

/**
 * The R-12 fee for one cancelled booking, or 0 if it is not a late cancellation.
 * Values are those in effect on the cancellation date. A cancellation exactly
 * `window` hours before the start is NOT late ("less than"); a cancellation at or
 * after the start is late.
 */
export function lateCancelFeeCents(
  rows: readonly RuleTableRow[],
  classStartsAt: string,
  cancelledAt: string,
): number {
  const start = parseDateTime(classStartsAt, 'classStartsAt');
  const cancelled = parseDateTime(cancelledAt, 'cancelledAt');
  const onDate = cancelledAt.slice(0, 10);
  const windowHours = numberInEffect(rows, R12_RULE_KEY, R12_WINDOW_HOURS, onDate);
  const feeCents = numberInEffect(rows, R12_RULE_KEY, R12_FEE_CENTS, onDate);
  if (!Number.isInteger(feeCents) || feeCents <= 0) throw new Error('R-12 fee must be whole cents > 0');
  if (!(windowHours > 0)) throw new Error('R-12 window must be > 0 hours');
  return start - cancelled < windowHours * HOUR_MS ? feeCents : 0;
}

/** Late-cancellation fees for bookings cancelled in `billingMonth` (by the cancellation's date as written). */
export function lateCancelFees(
  rows: readonly RuleTableRow[],
  bookings: readonly ClassBooking[],
  billingMonth: string,
): ClassFee[] {
  const fees: ClassFee[] = [];
  for (const b of bookings) {
    if (b.cancelledAt === null) continue;
    parseDateTime(b.cancelledAt, 'cancelledAt');
    if (b.cancelledAt.slice(0, 7) !== billingMonth) continue;
    if (typeof b.className !== 'string' || b.className === '') throw new Error('booking without a class name');
    const amountCents = lateCancelFeeCents(rows, b.classStartsAt, b.cancelledAt);
    if (amountCents > 0) {
      fees.push({ className: b.className, classStartsAt: b.classStartsAt, cancelledAt: b.cancelledAt, amountCents });
    }
  }
  return fees.sort((a, b) => Date.parse(a.cancelledAt) - Date.parse(b.cancelledAt));
}

export type ClassFeeProviderDeps = {
  /** Classes system adapter. */
  classes: ClassesAdapter;
  /** R-12 rows from data/rule-table/R-12.rows.json, already through C-02 `loadRuleRows`. */
  rows: readonly RuleTableRow[];
};

/**
 * C-05 provider. Never rejects: if the Classes system cannot be read, or its data or
 * the R-12 rows cannot be used, it resolves `ok: false` and charges nothing.
 */
export function createClassFeeProvider(deps: ClassFeeProviderDeps): ClassFeeProvider {
  return {
    async classFeesFor(memberId: string, billingMonth: string): Promise<ClassFeesResult> {
      let bookings: readonly ClassBooking[];
      try {
        bookings = await deps.classes.bookingsFor(memberId, billingMonth);
      } catch (e) {
        return { ok: false, memberId, billingMonth, error: `Classes system unavailable: ${message(e)}` };
      }
      try {
        if (!Array.isArray(bookings)) throw new Error('bookings is not a list');
        return { ok: true, memberId, billingMonth, fees: lateCancelFees(deps.rows, bookings, billingMonth) };
      } catch (e) {
        return { ok: false, memberId, billingMonth, error: `Class fees could not be worked out: ${message(e)}` };
      }
    },
  };
}

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
