// R-07: Flex Monthly includes guest passes each month, on allowed days only (values from config).
import { DAY_NAMES } from './config.ts';
import type { DayName, GuestPassConfig } from './config.ts';

/** One guest visit attempt recorded for a member. */
export type GuestVisit = {
  /** ISO date `YYYY-MM-DD` of the visit. */
  date: string;
  /** `used` = a pass was used; `refused` = the guest was turned away. */
  outcome: 'used' | 'refused';
  reason?: RefusalReason;
};

export type RefusalReason = 'not-included' | 'day-not-allowed' | 'none-left';

export type GuestVisitDecision =
  | { allowed: true; remaining: number }
  | { allowed: false; reason: RefusalReason; remaining: number; dayPassOffered: true; message: string };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

function checkDate(isoDate: string): Date {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (!ISO_DATE.test(isoDate) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== isoDate) {
    throw new Error(`guests: expected ISO date YYYY-MM-DD, got "${isoDate}"`);
  }
  return d;
}

/** Day of the week for an ISO date. */
export function dayName(isoDate: string): DayName {
  return DAY_NAMES[checkDate(isoDate).getUTCDay()];
}

/** Whether a membership plan includes guest passes. */
export function planHasGuestPasses(config: GuestPassConfig, plan: string | undefined): boolean {
  return plan !== undefined && config.plansWithGuestPasses.includes(plan);
}

/** Passes used in a month (`YYYY-MM`). Only that month's used visits count: passes reset each month. */
export function guestPassesUsed(visits: readonly GuestVisit[], month: string): number {
  if (!MONTH.test(month)) throw new Error(`guests: expected month YYYY-MM, got "${month}"`);
  return visits.filter((v) => v.outcome === 'used' && v.date.slice(0, 7) === month).length;
}

/** Passes left in a month; 0 for plans without guest passes. */
export function guestPassesRemaining(
  config: GuestPassConfig,
  plan: string | undefined,
  visits: readonly GuestVisit[],
  month: string,
): number {
  if (!planHasGuestPasses(config, plan)) return 0;
  return Math.max(0, config.passesPerMonth - guestPassesUsed(visits, month));
}

function allowedDaysText(config: GuestPassConfig): string {
  return config.allowedDays.length === 0 ? 'no days' : config.allowedDays.join(' and ');
}

/** Decide whether a guest visit on `visitDate` can use a pass. Records nothing. */
export function checkGuestVisit(
  config: GuestPassConfig,
  plan: string | undefined,
  visits: readonly GuestVisit[],
  visitDate: string,
): GuestVisitDecision {
  const day = dayName(visitDate);
  const month = visitDate.slice(0, 7);
  const remaining = guestPassesRemaining(config, plan, visits, month);
  const refuse = (reason: RefusalReason, why: string): GuestVisitDecision => ({
    allowed: false,
    reason,
    remaining,
    dayPassOffered: true,
    message: `Guest refused: ${why} Offer the guest a day pass.`,
  });
  if (!planHasGuestPasses(config, plan)) {
    return refuse('not-included', 'this membership does not include guest passes.');
  }
  if (!config.allowedDays.includes(day)) {
    return refuse('day-not-allowed', `guest passes can be used on ${allowedDaysText(config)} only, not ${day}.`);
  }
  if (remaining <= 0) {
    return refuse('none-left', `all ${config.passesPerMonth} guest passes for ${month} are used.`);
  }
  return { allowed: true, remaining: remaining - 1 };
}
