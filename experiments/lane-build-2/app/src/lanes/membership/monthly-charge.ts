// The monthly charge: the discounted monthly fee plus every C-05 item for the month, sent to Payments as one charge.
import type { ChargeItem, ChargeProvider } from '../../contracts/charges/index.ts';
import { chargeItemProblems, totalCents } from '../../contracts/charges/index.ts';
import { chargeMayRun, countingDate } from './choices.ts';
import { assertBillingMonth, assertIsoDate } from './dates.ts';
import type { FeePaths, MonthlyFee } from './fee.ts';
import { monthlyFee } from './fee.ts';
import type { PaymentsGateway } from './payments.ts';
import { PaymentsError } from './payments.ts';
import type { MembershipStore, MonthlyChargeRecord } from './store.ts';

export type MembershipDeps = {
  store: MembershipStore;
  /** C-05 fee providers (the integration pass registers L-03 here). */
  feeProviders: readonly ChargeProvider[];
  payments: PaymentsGateway;
  paths?: FeePaths;
  /** Today's ISO date; defaults to the system date. */
  today?: () => string;
};

/** A fee provider could not be read, or returned items that break C-05. Nothing is charged. */
export class FeeProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FeeProviderError';
  }
}

export type MonthlyCharge = { fee: MonthlyFee; items: ChargeItem[]; totalCents: number };

export function monthlyFeeReference(memberId: string, billingMonth: string): string {
  return `monthly-fee:${memberId}:${billingMonth}`;
}

export function idempotencyKey(memberId: string, billingMonth: string): string {
  return `${memberId}:${billingMonth}`;
}

/** Everything due for the month. Throws FeeProviderError if any provider fails (never a partial list). */
export async function buildMonthlyCharge(deps: MembershipDeps, memberId: string, billingMonth: string): Promise<MonthlyCharge | undefined> {
  assertBillingMonth(billingMonth);
  const member = await deps.store.getMember(memberId);
  if (member === undefined) return undefined;
  const fee = monthlyFee(member, await deps.store.getFreezes(memberId), billingMonth, deps.paths);
  const items: ChargeItem[] = [{
    memberId,
    billingMonth,
    kind: 'monthly-fee',
    amountCents: fee.feeCents,
    reference: monthlyFeeReference(memberId, billingMonth),
    chargedAt: countingDate(billingMonth),
  }];
  for (const provider of deps.feeProviders) {
    let extra: ChargeItem[];
    try {
      extra = await provider.chargesFor(memberId, billingMonth);
    } catch (e) {
      throw new FeeProviderError(`fees from another system could not be read: ${(e as Error).message}`);
    }
    const refs = new Set<string>();
    for (const item of extra) {
      const problems = chargeItemProblems(item);
      if (item.memberId !== memberId) problems.push('item for another member');
      if (item.billingMonth !== billingMonth) problems.push('item for another billing month');
      if (item.kind === 'monthly-fee') problems.push('a fee provider may not send a monthly fee');
      if (refs.has(item.reference)) problems.push(`duplicate reference ${item.reference}`);
      refs.add(item.reference);
      if (problems.length > 0) throw new FeeProviderError(`a fee provider returned an invalid item: ${problems.join('; ')}`);
      items.push({ ...item });
    }
  }
  return { fee, items, totalCents: totalCents(items) };
}

export type RunResult =
  | { status: 'charged'; record: Extract<MonthlyChargeRecord, { status: 'charged' }> }
  | { status: 'already-charged'; record: Extract<MonthlyChargeRecord, { status: 'charged' }> }
  | { status: 'failed'; record: Extract<MonthlyChargeRecord, { status: 'failed' }> }
  | { status: 'not-due' }
  | { status: 'unknown-member' };

function systemToday(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Runs the member's monthly charge. Idempotent: a month already charged is not charged again.
 * On a Payments or fee-provider failure nothing is recorded as charged; the failure is recorded for the front desk.
 */
export async function runMonthlyCharge(deps: MembershipDeps, memberId: string, billingMonth: string): Promise<RunResult> {
  assertBillingMonth(billingMonth);
  const today = (deps.today ?? systemToday)();
  assertIsoDate(today, 'today');
  if (!chargeMayRun(billingMonth, today)) return { status: 'not-due' };
  const earlier = await deps.store.getMonthlyCharge(memberId, billingMonth);
  if (earlier?.status === 'charged') return { status: 'already-charged', record: earlier };

  let charge: MonthlyCharge | undefined;
  try {
    charge = await buildMonthlyCharge(deps, memberId, billingMonth);
  } catch (e) {
    if (!(e instanceof FeeProviderError)) throw e;
    const record = { status: 'failed', memberId, billingMonth, failedAt: 'fee-provider', reason: e.message, at: today } as const;
    await deps.store.putMonthlyCharge(record);
    return { status: 'failed', record };
  }
  if (charge === undefined) return { status: 'unknown-member' };

  let receipt: { paymentId: string };
  try {
    receipt = await deps.payments.submitCharge({
      idempotencyKey: idempotencyKey(memberId, billingMonth),
      memberId,
      billingMonth,
      totalCents: charge.totalCents,
      items: charge.items.map((i) => ({ ...i })),
    });
  } catch (e) {
    const reason = e instanceof PaymentsError ? e.message : `Payments could not be reached: ${(e as Error).message}`;
    const record = { status: 'failed', memberId, billingMonth, failedAt: 'payments', reason, at: today } as const;
    await deps.store.putMonthlyCharge(record);
    return { status: 'failed', record };
  }
  const record = {
    status: 'charged', memberId, billingMonth, totalCents: charge.totalCents, items: charge.items,
    paymentId: receipt.paymentId, payments: deps.payments.kind, at: today,
  } as const;
  await deps.store.putMonthlyCharge(record);
  return { status: 'charged', record: { ...record, items: [...record.items] } };
}
