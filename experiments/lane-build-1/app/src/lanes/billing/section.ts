// C-04 section for the membership.account screen: fee, fees charged this month, freeze weeks remaining,
// the monthly charge status, and a freeze request (R-09 via C-03).
import { escapeHtml } from '../../shell/index.ts';
import type { AccountSection, SectionInput } from '../../contracts/section/index.ts';
import { checkFreezeRequest, freezeWeeksRemaining, FREEZE_WEEKS_PER_CALENDAR_YEAR } from '../../contracts/member/index.ts';
import type { FreezeDecision, FreezePeriod } from '../../contracts/member/index.ts';
import type { ClassFee } from '../../contracts/class-fees/index.ts';
import { chargeDateFor } from './charge.ts';
import type { BillingDeps } from './charge.ts';
import { discountedFee } from './loyalty.ts';

export function formatCents(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const p = (cls: string, text: string, alert = false) =>
  `<p class="${cls}"${alert ? ' role="alert"' : ''}>${escapeHtml(text)}</p>`;

export type FreezeRequestInput = SectionInput & FreezePeriod;
export type FreezeRequestOutcome = { decision: FreezeDecision | { allowed: false; reason: string }; html: string };

export type BillingSection = AccountSection & {
  /** Front-desk freeze request. Refused requests record nothing; the returned html is the section with the outcome on top. */
  requestFreeze(input: FreezeRequestInput): Promise<FreezeRequestOutcome>;
};

export type BillingSectionOptions = {
  /** Form action for the freeze request (integration's route). Default "#". */
  freezeRequestAction?: string;
};

function feesList(fees: readonly ClassFee[]): string {
  if (fees.length === 0) return p('billing-class-fees-none', 'No class fees this month.');
  const items = fees
    .map((f) => `<li>${escapeHtml(`${f.className}, cancelled ${f.cancelledAt}: ${formatCents(f.amountCents)}`)}</li>`)
    .join('');
  return `<ul class="billing-class-fees">${items}</ul>`;
}

export function createBillingSection(deps: BillingDeps, options: BillingSectionOptions = {}): BillingSection {
  const action = options.freezeRequestAction ?? '#';

  async function body(input: SectionInput): Promise<string> {
    const { memberId, billingMonth } = input;
    let account;
    let chargeDate;
    try {
      chargeDate = chargeDateFor(billingMonth);
      account = await deps.accounts.getAccount(memberId);
    } catch (e) {
      return p('billing-error', `Billing could not be read: ${msg(e)}`, true);
    }
    if (account === undefined) return p('billing-error', `No member account found for ${memberId}.`, true);
    const out: string[] = [];

    // Monthly fee (R-04)
    try {
      const fee = discountedFee(account.monthlyFeeCents, account.member, chargeDate, deps.r04Rows);
      out.push(`<p class="billing-fee">Monthly fee: <strong>${escapeHtml(formatCents(fee.feeCents))}</strong></p>`);
      out.push(
        fee.discountApplied
          ? p('billing-discount', `Loyalty discount ${fee.terms.discountPercent}% (${formatCents(fee.discountCents)} off ${formatCents(fee.baseCents)}) after ${fee.terms.thresholdMonths} months.`)
          : p('billing-discount', `Full fee. Loyalty discount from ${fee.qualifiesFrom}.`),
      );
    } catch (e) {
      out.push(p('billing-error', `Monthly fee could not be worked out: ${msg(e)}`, true));
    }

    // Fees charged this month (C-05) and the monthly charge status
    const record = await deps.ledger.get(memberId, billingMonth).catch(() => undefined);
    if (record?.status === 'charged') {
      out.push(p('billing-fees-charged', `Fees charged this month: ${formatCents(record.charge.classFeesCents)}`));
      out.push(feesList(record.charge.classFees));
      out.push(p('billing-charge-status', `Monthly charge sent to Payments: ${formatCents(record.charge.totalCents)} (ref ${record.paymentRef}).`));
    } else {
      try {
        const fees = await deps.classFees.classFeesFor(memberId, billingMonth);
        if (fees.ok) {
          const total = fees.fees.reduce((s, f) => s + f.amountCents, 0);
          out.push(p('billing-fees-charged', `Fees charged this month: ${formatCents(total)}`));
          out.push(feesList(fees.fees));
        } else {
          out.push(p('billing-error', `Fees charged this month could not be read: ${fees.error}`, true));
        }
      } catch (e) {
        out.push(p('billing-error', `Fees charged this month could not be read: ${msg(e)}`, true));
      }
      out.push(
        record?.status === 'failed'
          ? p('billing-error billing-charge-failed', `Monthly charge failed: ${record.error}`, true)
          : p('billing-charge-status', 'Monthly charge not sent yet.'),
      );
    }

    // Freeze weeks remaining (R-09 via C-03), counted in the billing month's calendar year
    const year = Number(billingMonth.slice(0, 4));
    try {
      const left = freezeWeeksRemaining(account.member, year);
      out.push(p('billing-freeze-remaining', `Freeze weeks remaining in ${year}: ${left} of ${FREEZE_WEEKS_PER_CALENDAR_YEAR}`));
    } catch (e) {
      out.push(p('billing-error', `Freeze weeks could not be read: ${msg(e)}`, true));
    }
    out.push(
      `<form class="billing-freeze-request" method="post" action="${escapeHtml(action)}">` +
        `<input type="hidden" name="memberId" value="${escapeHtml(memberId)}">` +
        `<input type="hidden" name="billingMonth" value="${escapeHtml(billingMonth)}">` +
        `<label>Freeze from <input type="date" name="startDate" required></label> ` +
        `<label>Weeks <input type="number" name="weeks" min="1" step="1" required></label> ` +
        `<button type="submit">Request freeze</button></form>`,
    );
    return out.join('\n');
  }

  async function render(input: SectionInput): Promise<string> {
    try {
      return await body(input);
    } catch (e) {
      return p('billing-error', `Billing could not be read: ${msg(e)}`, true);
    }
  }

  return {
    id: 'billing',
    title: 'Membership',
    render,
    async requestFreeze(input) {
      const { memberId, billingMonth, startDate, weeks } = input;
      let decision: FreezeRequestOutcome['decision'];
      try {
        const account = await deps.accounts.getAccount(memberId);
        if (account === undefined) {
          decision = { allowed: false, reason: `No member account found for ${memberId}.` };
        } else {
          decision = checkFreezeRequest(account.member, { startDate, weeks });
          if (decision.allowed) await deps.accounts.recordFreeze(memberId, { startDate, weeks });
        }
      } catch (e) {
        decision = { allowed: false, reason: `Freeze could not be recorded: ${msg(e)}` };
      }
      const notice = decision.allowed
        ? p('billing-freeze-ok', `Freeze recorded: ${weeks} week(s) from ${startDate}.`)
        : p('billing-error billing-freeze-refused', decision.reason, true);
      return { decision, html: `${notice}\n${await render({ memberId, billingMonth })}` };
    },
  };
}
