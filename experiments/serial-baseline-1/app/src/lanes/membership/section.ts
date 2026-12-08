import type { AccountSection } from '../../contracts/account-section/index.ts';
import { dataTable, formatCents, keyValueList, notice, subheading, unavailableBlock } from '../../contracts/account-section/index.ts';
import { FREEZE_WEEKS_PER_YEAR, daysRemaining } from '../../contracts/freeze-allowance/index.ts';
import type { MembershipDeps } from './monthly-charge.ts';
import { previewMonthlyCharge } from './monthly-charge.ts';
import { isBillingMonth } from './dates.ts';

export const MEMBERSHIP_SECTION_ID = 'membership';
const TITLE = 'Membership and monthly fee';

/** "2 weeks", "1 week 3 days", "0 weeks". */
export function formatWeeksDays(days: number): string {
  const w = Math.floor(days / 7);
  const d = days % 7;
  const weeks = `${w} week${w === 1 ? '' : 's'}`;
  return d === 0 ? weeks : `${weeks} ${d} day${d === 1 ? '' : 's'}`;
}

/** L-01 section: monthly fee, discount applied, fees charged this month, charge status, freeze weeks remaining. */
export function createMembershipSection(deps: MembershipDeps): AccountSection {
  return async (memberId, billingMonth) => {
    if (!isBillingMonth(billingMonth)) return unavailableBlock(MEMBERSHIP_SECTION_ID, TITLE, `Not a billing month: ${billingMonth}`);
    const member = deps.store.getMember(memberId);
    if (!member) return unavailableBlock(MEMBERSHIP_SECTION_ID, TITLE, `Member ${memberId} not found`);

    let preview;
    try {
      preview = await previewMonthlyCharge(deps, memberId, billingMonth);
    } catch (e) {
      return unavailableBlock(MEMBERSHIP_SECTION_ID, TITLE, `Monthly fee unavailable: ${e instanceof Error ? e.message : String(e)}`);
    }
    const fee = preview.fee;
    const parts: string[] = [];

    parts.push(
      keyValueList([
        ['Plan', fee.plan],
        ['Base monthly fee', formatCents(fee.baseCents)],
        [
          'Discount applied',
          fee.discountCents > 0
            ? `${fee.discountPercent}% loyalty discount, -${formatCents(fee.discountCents)} (${fee.loyaltyMonths} consecutive months)`
            : `None (${fee.loyaltyMonths} consecutive months; discount from ${fee.monthsThreshold})`,
        ],
        ['Monthly fee', formatCents(fee.netCents)],
      ]),
    );

    parts.push(subheading(`Fees charged this month (${billingMonth})`));
    parts.push(
      dataTable(
        ['Fee', 'Date', 'Amount', 'Reference'],
        preview.items.map((i) => [i.kind, i.chargedAt, formatCents(i.amountCents), i.reference]),
        'No other fees this month',
      ),
    );
    if (preview.complete) {
      parts.push(keyValueList([['Monthly charge (fee + fees)', formatCents(preview.totalCents)]]));
    } else {
      parts.push(notice(`Some fees could not be read, so the monthly charge total is not known and will not be sent: ${preview.reason}`, 'warning'));
    }

    const records = deps.store.chargeRecords(memberId, billingMonth);
    const charged = records.find((r) => r.status === 'charged');
    const lastFailed = [...records].reverse().find((r) => r.status === 'failed');
    if (charged) {
      parts.push(notice(`Charged ${formatCents(charged.totalCents ?? 0)} for ${billingMonth} (payment ${charged.paymentId ?? '?'}, ${deps.payments.kind} Payments).`));
    } else if (lastFailed) {
      parts.push(notice(`Monthly charge for ${billingMonth} FAILED, nothing was charged: ${lastFailed.reason ?? 'unknown reason'}`, 'error'));
    } else {
      parts.push(notice(`Monthly charge for ${billingMonth} not yet run.`));
    }

    const year = Number(billingMonth.slice(0, 4));
    const left = daysRemaining(deps.store.getFreezes(memberId), year);
    parts.push(keyValueList([[`Freeze weeks remaining in ${year}`, `${formatWeeksDays(left)} of ${FREEZE_WEEKS_PER_YEAR} weeks`]]));

    return { id: MEMBERSHIP_SECTION_ID, title: TITLE, bodyHtml: parts.join('') };
  };
}
