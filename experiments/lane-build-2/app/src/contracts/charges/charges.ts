/** What a charge item is for. */
export type ChargeKind = 'monthly-fee' | 'late-cancellation-fee';

export const CHARGE_KINDS: readonly ChargeKind[] = Object.freeze(['monthly-fee', 'late-cancellation-fee']);

/** One amount charged to a member in a billing month. */
export type ChargeItem = {
  memberId: string;
  /** Billing month, YYYY-MM. */
  billingMonth: string;
  kind: ChargeKind;
  /** Whole cents, integer, not negative. */
  amountCents: number;
  /** Stable id of what caused the charge (e.g. a cancellation id); unique per provider. Used to avoid charging twice. */
  reference: string;
  /** ISO date (YYYY-MM-DD) or ISO date-time; its date falls inside billingMonth. */
  chargedAt: string;
};

/** A lane that provides extra fees implements this; L-01 adds the items into the monthly charge. */
export interface ChargeProvider {
  /**
   * The charge items for this member in this billing month (YYYY-MM); [] if none.
   * Throws ChargesUnavailableError when its source cannot be read; never returns invented or partial items.
   */
  chargesFor(memberId: string, billingMonth: string): Promise<ChargeItem[]>;
}

/** Thrown by a ChargeProvider whose source system cannot be read. */
export class ChargesUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ChargesUnavailableError';
  }
}

const BILLING_MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DATE_PREFIX = /^(\d{4}-\d{2})-\d{2}(T.+)?$/;

export function isBillingMonth(s: unknown): s is string {
  return typeof s === 'string' && BILLING_MONTH.test(s);
}

/** Problems with a charge item, as readable strings; [] means it is valid. */
export function chargeItemProblems(item: ChargeItem): string[] {
  const p: string[] = [];
  if (typeof item.memberId !== 'string' || item.memberId === '') p.push('memberId must be a non-empty string');
  if (!isBillingMonth(item.billingMonth)) p.push('billingMonth must be YYYY-MM');
  if (!CHARGE_KINDS.includes(item.kind)) p.push(`kind must be one of ${CHARGE_KINDS.join(', ')}`);
  if (!Number.isSafeInteger(item.amountCents) || item.amountCents < 0) p.push('amountCents must be a non-negative integer');
  if (typeof item.reference !== 'string' || item.reference === '') p.push('reference must be a non-empty string');
  const m = typeof item.chargedAt === 'string' ? DATE_PREFIX.exec(item.chargedAt) : null;
  const date = item.chargedAt.slice(0, 10);
  const dateMs = Date.parse(`${date}T00:00:00Z`);
  if (m === null || Number.isNaN(Date.parse(item.chargedAt)) || Number.isNaN(dateMs) ||
    new Date(dateMs).toISOString().slice(0, 10) !== date) {
    p.push('chargedAt must be an ISO date or date-time');
  } else if (isBillingMonth(item.billingMonth) && m[1] !== item.billingMonth) {
    p.push('chargedAt must fall inside billingMonth');
  }
  return p;
}

/** Sum of amountCents. */
export function totalCents(items: readonly ChargeItem[]): number {
  return items.reduce((sum, i) => sum + i.amountCents, 0);
}
