/** One late-cancellation charge for a member. Money in whole cents. */
export type ClassFee = {
  /** Class name as shown to the member, e.g. "Spin". */
  className: string;
  /** ISO date-time the class was due to start. */
  classStartsAt: string;
  /** ISO date-time the booking was cancelled. */
  cancelledAt: string;
  /** Fee in whole cents (integer, > 0). */
  amountCents: number;
};

/**
 * Result of asking for one member's class fees in one billing month.
 * `ok: false` means fees could not be read (e.g. the Classes system is down);
 * it never means "no fees" — that is `ok: true` with an empty list.
 */
export type ClassFeesResult =
  | { ok: true; memberId: string; billingMonth: string; fees: ClassFee[] }
  | { ok: false; memberId: string; billingMonth: string; error: string };

/** Implemented by L-03, consumed by L-01. `billingMonth` is `YYYY-MM`. Should resolve, not reject. */
export interface ClassFeeProvider {
  classFeesFor(memberId: string, billingMonth: string): Promise<ClassFeesResult>;
}

const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/;
const BILLING_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

function dateTimeOk(v: unknown): boolean {
  return typeof v === 'string' && ISO_DATE_TIME.test(v) && !Number.isNaN(Date.parse(v));
}

/**
 * Check a value against `ClassFeesResult`. Returns a list of problems; empty means valid.
 * For L-03's contract test of its provider output.
 */
export function classFeesResultProblems(value: unknown): string[] {
  const p: string[] = [];
  if (typeof value !== 'object' || value === null) return ['result is not an object'];
  const r = value as Record<string, unknown>;
  if (typeof r.memberId !== 'string' || r.memberId === '') p.push('memberId must be a non-empty string');
  if (typeof r.billingMonth !== 'string' || !BILLING_MONTH.test(r.billingMonth)) p.push('billingMonth must be YYYY-MM');
  if (r.ok === false) {
    if (typeof r.error !== 'string' || r.error === '') p.push('error must be a non-empty string when ok is false');
    return p;
  }
  if (r.ok !== true) return [...p, 'ok must be true or false'];
  if (!Array.isArray(r.fees)) return [...p, 'fees must be an array when ok is true'];
  r.fees.forEach((f: unknown, i: number) => {
    if (typeof f !== 'object' || f === null) {
      p.push(`fees[${i}] is not an object`);
      return;
    }
    const fee = f as Record<string, unknown>;
    if (typeof fee.className !== 'string' || fee.className === '') p.push(`fees[${i}].className must be a non-empty string`);
    if (!dateTimeOk(fee.classStartsAt)) p.push(`fees[${i}].classStartsAt must be an ISO date-time`);
    if (!dateTimeOk(fee.cancelledAt)) p.push(`fees[${i}].cancelledAt must be an ISO date-time`);
    if (typeof fee.amountCents !== 'number' || !Number.isInteger(fee.amountCents) || fee.amountCents <= 0) {
      p.push(`fees[${i}].amountCents must be a whole number of cents > 0`);
    }
  });
  return p;
}
