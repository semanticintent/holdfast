const DAY_MS = 86_400_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function parseDate(iso: string): { y: number; m: number; d: number } {
  const x = ISO_DATE.exec(iso);
  if (!x) throw new Error(`not an ISO date: ${iso}`);
  return { y: Number(x[1]), m: Number(x[2]), d: Number(x[3]) };
}

export function isBillingMonth(s: string): boolean {
  return MONTH.test(s);
}

/** First day of a billing month (YYYY-MM → YYYY-MM-01). */
export function firstDayOf(billingMonth: string): string {
  if (!MONTH.test(billingMonth)) throw new Error(`not a billing month: ${billingMonth}`);
  return `${billingMonth}-01`;
}

export function dayNumber(iso: string): number {
  const { y, m, d } = parseDate(iso);
  return Date.UTC(y, m - 1, d) / DAY_MS;
}

export function fromDayNumber(n: number): string {
  return new Date(n * DAY_MS).toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  return fromDayNumber(dayNumber(iso) + days);
}

/** Whole months completed from `start` to `on` (0 if `on` is before `start`). */
export function completedMonths(start: string, on: string): number {
  const a = parseDate(start);
  const b = parseDate(on);
  const months = (b.y - a.y) * 12 + (b.m - a.m) - (b.d < a.d ? 1 : 0);
  return Math.max(0, months);
}
