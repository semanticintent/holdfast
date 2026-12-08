// Date helpers for L-01. Dates are ISO strings (YYYY-MM-DD).
import { isIsoDate } from '../../contracts/rule-table/index.ts';
import { isBillingMonth } from '../../contracts/charges/index.ts';

const DAY_MS = 86_400_000;

export function assertIsoDate(s: string, what: string): void {
  if (!isIsoDate(s)) throw new Error(`${what} must be an ISO date (YYYY-MM-DD), got ${String(s)}`);
}

export function assertBillingMonth(s: string): void {
  if (!isBillingMonth(s)) throw new Error(`billingMonth must be YYYY-MM, got ${String(s)}`);
}

export function dayNumber(iso: string): number {
  assertIsoDate(iso, 'date');
  return Date.parse(`${iso}T00:00:00Z`) / DAY_MS;
}

export function addDays(iso: string, days: number): string {
  return new Date((dayNumber(iso) + days) * DAY_MS).toISOString().slice(0, 10);
}

/**
 * Whole calendar months completed from `start` to `on` (0 if `on` is before `start`).
 * 2025-12-01 → 2026-12-01 is 12; 2025-12-02 → 2026-12-01 is 11.
 */
export function completedMonths(start: string, on: string): number {
  assertIsoDate(start, 'start');
  assertIsoDate(on, 'date');
  if (on < start) return 0;
  const [sy, sm, sd] = start.split('-').map(Number) as [number, number, number];
  const [oy, om, od] = on.split('-').map(Number) as [number, number, number];
  let months = (oy - sy) * 12 + (om - sm);
  if (od < sd) months -= 1;
  return Math.max(0, months);
}
