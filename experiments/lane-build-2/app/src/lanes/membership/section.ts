// The L-01 section of the membership.account screen: monthly fee, discount applied (R-04),
// fees charged this month, monthly-charge status, and freeze weeks remaining (R-09).
import type { AccountSection, SectionBlock } from '../../contracts/account-section/index.ts';
import { formatCents, join, keyValueList, notice, paragraph, table } from '../../contracts/account-section/index.ts';
import { freezeDaysRemaining, FREEZE_WEEKS_PER_YEAR } from '../../contracts/freeze-allowance/index.ts';
import type { ChargeItem } from '../../contracts/charges/index.ts';
import { isBillingMonth, totalCents } from '../../contracts/charges/index.ts';
import type { MembershipDeps, MonthlyCharge } from './monthly-charge.ts';
import { buildMonthlyCharge, FeeProviderError } from './monthly-charge.ts';
import type { MonthlyFee } from './fee.ts';

export const MEMBERSHIP_SECTION_ID = 'membership';
export const MEMBERSHIP_SECTION_TITLE = 'Membership and monthly fee';

const KIND_LABEL: Record<ChargeItem['kind'], string> = {
  'monthly-fee': 'Monthly fee',
  'late-cancellation-fee': 'Late cancellation fee',
};

/** "3 weeks", "1 week 3 days", "0 weeks". */
export function formatFreezeDays(days: number): string {
  const weeks = Math.floor(days / 7);
  const rest = days % 7;
  const w = `${weeks} ${weeks === 1 ? 'week' : 'weeks'}`;
  return rest === 0 ? w : `${w} ${rest} ${rest === 1 ? 'day' : 'days'}`;
}

function discountText(fee: MonthlyFee): string {
  if (fee.discountApplied) {
    return `${fee.discountPercent}% loyalty discount applied (-${formatCents(fee.discountCents)}); ${fee.loyaltyMonths} consecutive months`;
  }
  return `No discount: ${fee.loyaltyMonths} of ${fee.thresholdMonths} consecutive months`;
}

function itemsTable(items: readonly ChargeItem[]): string {
  const rows = items.map((i) => [KIND_LABEL[i.kind], i.chargedAt.slice(0, 10), i.reference, formatCents(i.amountCents)]);
  return join(
    table(['Fee', 'Date', 'Reference', 'Amount'], rows, 'No fees this month'),
    keyValueList([['Total this month', formatCents(totalCents(items))]]),
  );
}

/** Creates the L-01 AccountSection. */
export function createMembershipSection(deps: MembershipDeps): AccountSection {
  return async (memberId: string, billingMonth: string): Promise<SectionBlock> => {
    const block = (bodyHtml: string): SectionBlock => ({ id: MEMBERSHIP_SECTION_ID, title: MEMBERSHIP_SECTION_TITLE, bodyHtml });
    if (!isBillingMonth(billingMonth)) return block(notice('missing', `Billing month "${billingMonth}" is not a month (YYYY-MM).`));
    const member = await deps.store.getMember(memberId);
    if (member === undefined) return block(notice('missing', `No member found with id ${memberId}.`));

    const year = Number(billingMonth.slice(0, 4));
    const freezes = await deps.store.getFreezes(memberId);
    const freezeHtml = keyValueList([
      [`Freeze weeks remaining in ${year}`, `${formatFreezeDays(freezeDaysRemaining(freezes, year))} of ${FREEZE_WEEKS_PER_YEAR} weeks`],
    ]);

    const record = await deps.store.getMonthlyCharge(memberId, billingMonth);
    const parts: string[] = [];
    let charge: MonthlyCharge | undefined;
    let providerProblem: string | undefined;
    try {
      charge = await buildMonthlyCharge(deps, memberId, billingMonth);
    } catch (e) {
      if (e instanceof FeeProviderError) providerProblem = e.message;
      else parts.push(notice('missing', `Monthly fee cannot be worked out: ${(e as Error).message}`));
    }
    if (charge === undefined && providerProblem !== undefined) {
      // Fee alone, without other systems' fees.
      try {
        charge = await buildMonthlyCharge({ ...deps, feeProviders: [] }, memberId, billingMonth);
      } catch (e) {
        parts.push(notice('missing', `Monthly fee cannot be worked out: ${(e as Error).message}`));
      }
    }

    if (charge !== undefined) {
      const fee = charge.fee;
      parts.push(keyValueList([
        ['Plan', fee.plan],
        ['Monthly fee', formatCents(fee.baseFeeCents)],
        ['Discount', discountText(fee)],
        ['Monthly fee after discount', formatCents(fee.feeCents)],
      ]));
    }

    parts.push(paragraph(`Fees charged in ${billingMonth}`));
    if (record?.status === 'charged') {
      parts.push(notice('info', `Charged to Payments on ${record.at} (payment ${record.paymentId}).`));
      parts.push(itemsTable(record.items));
    } else {
      if (record?.status === 'failed') {
        const where = record.failedAt === 'payments' ? 'Payments' : 'another system';
        parts.push(notice('warning', `Monthly charge failed on ${record.at} (${where}): ${record.reason}. Nothing was charged.`));
      }
      if (providerProblem !== undefined) {
        parts.push(notice('missing', `Other fees for ${billingMonth} cannot be read right now; the list below shows the monthly fee only.`));
      }
      if (charge !== undefined) {
        parts.push(paragraph('Not charged yet. Due this month:'));
        parts.push(itemsTable(charge.items));
      }
    }
    parts.push(freezeHtml);
    return block(join(...parts));
  };
}
