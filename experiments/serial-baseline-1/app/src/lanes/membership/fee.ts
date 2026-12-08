import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { FreezeRecord, MemberRecord } from '../../contracts/members/index.ts';
import { readRuleNumber } from '../../contracts/rule-table/index.ts';
import { DISCOUNT_AT_EXACT_THRESHOLD, FREEZE_COUNTS_TOWARD_LOYALTY, discountCents } from './decisions.ts';
import { addDays, completedMonths, dayNumber, firstDayOf } from './dates.ts';

/** Shipped R-04 rows (read only). */
export const DEFAULT_R04_FILE = fileURLToPath(new URL('../../../data/rules/R-04.json', import.meta.url));
/** Shipped plan fees (read only). */
export const DEFAULT_PLAN_FEES_FILE = fileURLToPath(new URL('../../../data/membership/plan-fees.json', import.meta.url));

export interface LoyaltyTerms {
  discountPercent: number;
  monthsThreshold: number;
}

/** R-04 values in force on a date, read through the C-02 loader. */
export function loyaltyTermsOn(rulesFile: string, onDate: string): LoyaltyTerms {
  return {
    discountPercent: readRuleNumber(rulesFile, 'R-04', 'discountPercent', onDate),
    monthsThreshold: readRuleNumber(rulesFile, 'R-04', 'monthsThreshold', onDate),
  };
}

/** Base monthly fee for a plan, in cents. Throws for an unknown plan. */
export function planFeeCents(planFeesFile: string, plan: string): number {
  const data = JSON.parse(readFileSync(planFeesFile, 'utf8')) as { plans?: Record<string, unknown> };
  const fee = data.plans?.[plan];
  if (typeof fee !== 'number' || !Number.isInteger(fee)) throw new Error(`no monthly fee for plan "${plan}"`);
  return fee;
}

/** Days frozen in [from, before) — used only when freezes pause the loyalty count. */
function frozenDaysBetween(freezes: readonly FreezeRecord[], from: string, before: string): number {
  const a = dayNumber(from);
  const b = dayNumber(before) - 1;
  let days = 0;
  for (const f of freezes) {
    const s = Math.max(a, dayNumber(f.startDate));
    const e = Math.min(b, dayNumber(f.endDate));
    if (e >= s) days += e - s + 1;
  }
  return days;
}

/** Consecutive months counted on the first day of the billing month. */
export function loyaltyMonths(
  member: MemberRecord,
  freezes: readonly FreezeRecord[],
  billingMonth: string,
  freezeCounts: boolean = FREEZE_COUNTS_TOWARD_LOYALTY,
): number {
  const on = firstDayOf(billingMonth);
  const start = freezeCounts ? member.continuousStart : addDays(member.continuousStart, frozenDaysBetween(freezes, member.continuousStart, on));
  return completedMonths(start, on);
}

/** Whether `months` qualifies; the boundary choice is DISCOUNT_AT_EXACT_THRESHOLD. */
export function qualifiesForLoyalty(months: number, threshold: number): boolean {
  return DISCOUNT_AT_EXACT_THRESHOLD ? months >= threshold : months > threshold;
}

export interface MonthlyFee {
  memberId: string;
  billingMonth: string;
  plan: string;
  baseCents: number;
  loyaltyMonths: number;
  monthsThreshold: number;
  discountPercent: number;
  /** 0 when no discount applies. */
  discountCents: number;
  netCents: number;
}

/** Monthly fee with the R-04 loyalty discount. Pure given the terms and base fee. */
export function computeMonthlyFee(
  member: MemberRecord,
  freezes: readonly FreezeRecord[],
  billingMonth: string,
  terms: LoyaltyTerms,
  baseCents: number,
  freezeCounts: boolean = FREEZE_COUNTS_TOWARD_LOYALTY,
): MonthlyFee {
  const months = loyaltyMonths(member, freezes, billingMonth, freezeCounts);
  const applies = qualifiesForLoyalty(months, terms.monthsThreshold);
  const discount = applies ? discountCents(baseCents, terms.discountPercent) : 0;
  return {
    memberId: member.memberId,
    billingMonth,
    plan: member.plan,
    baseCents,
    loyaltyMonths: months,
    monthsThreshold: terms.monthsThreshold,
    discountPercent: applies ? terms.discountPercent : 0,
    discountCents: discount,
    netCents: baseCents - discount,
  };
}
