// The monthly charge: discounted fee (R-04) plus this month's class fees (C-05), sent to Payments once.
import type { ClassFeeProvider } from '../../contracts/class-fees/index.ts';
import type { RuleTableRow } from '../../contracts/rule-table/index.ts';
import { discountedFee } from './loyalty.ts';
import type { DiscountedFee } from './loyalty.ts';
import type { ChargeLedger, ChargeRecord, MemberAccounts, MonthlyCharge, PaymentsAdapter } from './ports.ts';

const BILLING_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** The date a billing month is charged and its fee worked out: the first day of the month. */
export function chargeDateFor(billingMonth: string): string {
  if (!BILLING_MONTH.test(billingMonth)) throw new Error(`billing: billingMonth must be YYYY-MM, got "${billingMonth}"`);
  return `${billingMonth}-01`;
}

export type BillingDeps = {
  accounts: MemberAccounts;
  /** C-05 provider (L-03's in the assembled app). */
  classFees: ClassFeeProvider;
  payments: PaymentsAdapter;
  ledger: ChargeLedger;
  /** R-04 rows, loaded through C-02 (see loadR04Rows). */
  r04Rows: readonly RuleTableRow[];
};

export type ChargePreview =
  | { ok: true; fee: DiscountedFee; charge: MonthlyCharge }
  | { ok: false; error: string };

/** Work out the monthly charge without sending it. Fails (no charge) if class fees cannot be read. */
export async function buildMonthlyCharge(deps: BillingDeps, memberId: string, billingMonth: string): Promise<ChargePreview> {
  const chargeDate = chargeDateFor(billingMonth);
  const account = await deps.accounts.getAccount(memberId);
  if (account === undefined) return { ok: false, error: `No member account found for ${memberId}.` };
  const fee = discountedFee(account.monthlyFeeCents, account.member, chargeDate, deps.r04Rows);
  let fees;
  try {
    fees = await deps.classFees.classFeesFor(memberId, billingMonth);
  } catch (e) {
    fees = { ok: false as const, error: e instanceof Error ? e.message : String(e) };
  }
  if (!fees.ok) return { ok: false, error: `Class fees could not be read (${fees.error}).` };
  const classFeesCents = fees.fees.reduce((s, f) => s + f.amountCents, 0);
  return {
    ok: true,
    fee,
    charge: {
      memberId,
      billingMonth,
      idempotencyKey: `monthly:${memberId}:${billingMonth}`,
      chargeDate,
      feeCents: fee.feeCents,
      classFees: [...fees.fees],
      classFeesCents,
      totalCents: fee.feeCents + classFeesCents,
    },
  };
}

export type ChargeOutcome =
  | { status: 'charged'; charge: MonthlyCharge; paymentRef: string }
  | { status: 'already-charged'; charge: MonthlyCharge; paymentRef: string }
  | { status: 'failed'; error: string };

/**
 * Send the member's monthly charge to Payments, once. Payments gets one call with the whole total;
 * on any failure (class fees unreadable, Payments refuses or errors) nothing is recorded as charged,
 * the failure is recorded for the section to show, and a later run may try again.
 */
export async function runMonthlyCharge(deps: BillingDeps, memberId: string, billingMonth: string): Promise<ChargeOutcome> {
  const existing = await deps.ledger.get(memberId, billingMonth);
  if (existing?.status === 'charged') {
    return { status: 'already-charged', charge: existing.charge, paymentRef: existing.paymentRef };
  }
  const fail = async (error: string): Promise<ChargeOutcome> => {
    const rec: ChargeRecord = { status: 'failed', memberId, billingMonth, error };
    await deps.ledger.put(rec);
    return { status: 'failed', error };
  };
  let preview: ChargePreview;
  try {
    preview = await buildMonthlyCharge(deps, memberId, billingMonth);
  } catch (e) {
    return fail(`Monthly charge could not be worked out (${e instanceof Error ? e.message : String(e)}).`);
  }
  if (!preview.ok) return fail(`${preview.error} Nothing was charged.`);
  let result;
  try {
    result = await deps.payments.submitMonthlyCharge(preview.charge);
  } catch (e) {
    result = { ok: false as const, error: e instanceof Error ? e.message : String(e) };
  }
  if (!result.ok) return fail(`Payments did not take the monthly charge (${result.error}). Nothing was charged.`);
  await deps.ledger.put({ status: 'charged', charge: preview.charge, paymentRef: result.paymentRef });
  return { status: 'charged', charge: preview.charge, paymentRef: result.paymentRef };
}
