// R-04: 10% off the monthly fee after 12 consecutive months of membership.
// The percent and the month threshold are rows in data/rules/R-04.json, read through the C-02 loader.
import { fileURLToPath } from 'node:url';
import { loadValueInForce } from '../../contracts/rule-table/index.ts';
import type { Freeze, Member } from '../../contracts/members/index.ts';
import {
  DISCOUNT_AT_EXACT_THRESHOLD,
  FREEZE_COUNTS_TOWARD_LOYALTY,
  PLAN_FEE_RULE_KEY,
  countingDate,
  roundDiscountCents,
} from './choices.ts';
import { addDays, assertBillingMonth, completedMonths, dayNumber } from './dates.ts';

export const DEFAULT_R04_PATH = fileURLToPath(new URL('../../../data/rules/R-04.json', import.meta.url));
export const DEFAULT_PLAN_FEES_PATH = fileURLToPath(new URL('../../../data/membership/plan-fees.json', import.meta.url));

export type FeePaths = { r04Path?: string; planFeesPath?: string };

export type MonthlyFee = {
  memberId: string;
  billingMonth: string;
  plan: string;
  baseFeeCents: number;
  /** Months counted toward R-04 on the counting date. */
  loyaltyMonths: number;
  thresholdMonths: number;
  discountPercent: number;
  discountApplied: boolean;
  discountCents: number;
  /** Fee after any discount. */
  feeCents: number;
};

function numberRow(path: string, ruleKey: string, valueName: string, onDate: string): number {
  const v = loadValueInForce(path, ruleKey, valueName, onDate);
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${ruleKey}/${valueName} on ${onDate} is not a number`);
  return v;
}

/** Base monthly fee for a plan on a date, from data/membership/plan-fees.json. */
export function baseFeeCents(plan: string, onDate: string, planFeesPath: string = DEFAULT_PLAN_FEES_PATH): number {
  let v: number;
  try {
    v = numberRow(planFeesPath, PLAN_FEE_RULE_KEY, plan, onDate);
  } catch (e) {
    throw new Error(`no base monthly fee for plan "${plan}" on ${onDate}: ${(e as Error).message}`);
  }
  if (!Number.isSafeInteger(v) || v < 0) throw new Error(`base monthly fee for plan "${plan}" must be whole cents`);
  return v;
}

/** Frozen days strictly before `on`. */
function frozenDaysBefore(freezes: readonly Freeze[], on: string): number {
  const limit = dayNumber(on) - 1;
  let days = 0;
  for (const f of freezes) {
    const from = dayNumber(f.start);
    const to = Math.min(dayNumber(f.end), limit);
    if (to >= from) days += to - from + 1;
  }
  return days;
}

/** Months counted toward R-04 on `on`, applying the freeze choice. */
export function loyaltyMonths(
  member: Member,
  freezes: readonly Freeze[],
  on: string,
  freezeCounts: boolean = FREEZE_COUNTS_TOWARD_LOYALTY,
): number {
  if (freezeCounts) return completedMonths(member.continuousStart, on);
  const mine = freezes.filter((f) => f.memberId === member.memberId && f.start >= member.continuousStart);
  return completedMonths(addDays(member.continuousStart, frozenDaysBefore(mine, on)), on);
}

export function qualifiesForDiscount(months: number, thresholdMonths: number): boolean {
  return DISCOUNT_AT_EXACT_THRESHOLD ? months >= thresholdMonths : months > thresholdMonths;
}

/** The member's monthly fee for a billing month (YYYY-MM), with R-04 applied. */
export function monthlyFee(member: Member, freezes: readonly Freeze[], billingMonth: string, paths: FeePaths = {}): MonthlyFee {
  assertBillingMonth(billingMonth);
  const on = countingDate(billingMonth);
  const r04 = paths.r04Path ?? DEFAULT_R04_PATH;
  const discountPercent = numberRow(r04, 'R-04', 'discountPercent', on);
  const thresholdMonths = numberRow(r04, 'R-04', 'thresholdMonths', on);
  const base = baseFeeCents(member.plan, on, paths.planFeesPath);
  const months = loyaltyMonths(member, freezes, on);
  const discountApplied = qualifiesForDiscount(months, thresholdMonths);
  const discountCents = discountApplied ? roundDiscountCents((base * discountPercent) / 100) : 0;
  return {
    memberId: member.memberId,
    billingMonth,
    plan: member.plan,
    baseFeeCents: base,
    loyaltyMonths: months,
    thresholdMonths,
    discountPercent,
    discountApplied,
    discountCents,
    feeCents: base - discountCents,
  };
}
