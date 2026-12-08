import type { ChargeItem, FeeProvider } from '../../contracts/charges/index.ts';
import { sumCents, validateProviderAnswer } from '../../contracts/charges/index.ts';
import { computeMonthlyFee, loyaltyTermsOn, planFeeCents } from './fee.ts';
import type { MonthlyFee } from './fee.ts';
import { firstDayOf } from './dates.ts';
import type { PaymentsPort } from './payments.ts';
import { paymentLines } from './payments.ts';
import type { ChargeRecord, MemberStore } from './store.ts';

export interface MembershipDeps {
  store: MemberStore;
  rulesFile: string;
  planFeesFile: string;
  /** C-05 providers whose items join the monthly charge. */
  providers: FeeProvider[];
  payments: PaymentsPort;
  now: () => string;
}

export const MONTHLY_FEE_KIND = 'monthly-fee';

export function monthlyFeeFor(deps: MembershipDeps, memberId: string, billingMonth: string): MonthlyFee {
  const member = deps.store.getMember(memberId);
  if (!member) throw new Error(`unknown member ${memberId}`);
  const terms = loyaltyTermsOn(deps.rulesFile, firstDayOf(billingMonth));
  return computeMonthlyFee(member, deps.store.getFreezes(memberId), billingMonth, terms, planFeeCents(deps.planFeesFile, member.plan));
}

export type ChargePreview =
  | { complete: true; fee: MonthlyFee; items: ChargeItem[]; totalCents: number }
  | { complete: false; fee: MonthlyFee; items: ChargeItem[]; reason: string };

/** Fee plus every C-05 item for the month. Incomplete if any provider cannot answer or answers wrongly. */
export async function previewMonthlyCharge(deps: MembershipDeps, memberId: string, billingMonth: string): Promise<ChargePreview> {
  const fee = monthlyFeeFor(deps, memberId, billingMonth);
  const items: ChargeItem[] = [];
  const failures: string[] = [];
  const answers = await Promise.allSettled(deps.providers.map((p) => p.chargesFor(memberId, billingMonth)));
  answers.forEach((a, i) => {
    const name = deps.providers[i]!.name;
    if (a.status === 'rejected') {
      failures.push(`${name} could not answer (${a.reason instanceof Error ? a.reason.message : String(a.reason)})`);
      return;
    }
    const problems = validateProviderAnswer(a.value, memberId, billingMonth);
    if (problems.length > 0) failures.push(`${name} gave invalid items (${problems.join('; ')})`);
    else items.push(...a.value);
  });
  const refs = new Set<string>();
  for (const item of items) {
    if (refs.has(item.reference)) failures.push(`duplicate fee reference ${item.reference}`);
    refs.add(item.reference);
  }
  if (failures.length > 0) return { complete: false, fee, items, reason: failures.join('; ') };
  return { complete: true, fee, items, totalCents: fee.netCents + sumCents(items) };
}

export type ChargeRunResult =
  | { status: 'charged'; record: ChargeRecord }
  | { status: 'already-charged'; record: ChargeRecord }
  | { status: 'failed'; record: ChargeRecord };

export function chargeReference(memberId: string, billingMonth: string): string {
  return `MC-${memberId}-${billingMonth}`;
}

/**
 * Runs the monthly charge: one Payments request for fee + all C-05 items. All or nothing:
 * any provider failure or Payments failure stores a failed attempt and no charge.
 */
export async function runMonthlyCharge(deps: MembershipDeps, memberId: string, billingMonth: string): Promise<ChargeRunResult> {
  const done = deps.store.chargeRecords(memberId, billingMonth).find((r) => r.status === 'charged');
  if (done) return { status: 'already-charged', record: done };

  const fail = (reason: string, totalCents?: number): ChargeRunResult => {
    const record: ChargeRecord = { memberId, billingMonth, status: 'failed', reason, at: deps.now() };
    if (totalCents !== undefined) record.totalCents = totalCents;
    deps.store.addChargeRecord(record);
    return { status: 'failed', record };
  };

  const preview = await previewMonthlyCharge(deps, memberId, billingMonth);
  if (!preview.complete) return fail(`not sent to Payments: ${preview.reason}`);

  const reference = chargeReference(memberId, billingMonth);
  let result;
  try {
    result = await deps.payments.charge({
      memberId,
      billingMonth,
      reference,
      amountCents: preview.totalCents,
      lines: paymentLines(MONTHLY_FEE_KIND, preview.fee.netCents, `${reference}-FEE`, preview.items),
    });
  } catch (e) {
    return fail(`Payments error: ${e instanceof Error ? e.message : String(e)}`, preview.totalCents);
  }
  if (!result.ok) return fail(`Payments refused: ${result.reason}`, preview.totalCents);

  const record: ChargeRecord = {
    memberId,
    billingMonth,
    status: 'charged',
    totalCents: preview.totalCents,
    feeCents: preview.fee.netCents,
    items: preview.items,
    paymentId: result.paymentId,
    at: deps.now(),
  };
  deps.store.addChargeRecord(record);
  return { status: 'charged', record };
}
