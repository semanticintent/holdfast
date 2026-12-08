/** C-05 charge items. Money is in whole cents. */

export interface ChargeItem {
  memberId: string;
  /** Billing month, YYYY-MM. */
  billingMonth: string;
  /** What the fee is for, chosen by the providing lane (e.g. "late-cancellation"). */
  kind: string;
  /** Whole cents, positive. */
  amountCents: number;
  /** The providing lane's reference; unique per charge item, so the same fee is never counted twice. */
  reference: string;
  /** When the fee was incurred, ISO date-time (YYYY-MM-DDTHH:mm, local time) or ISO date. */
  chargedAt: string;
}

/**
 * "Charges for a member in a month". A lane providing extra fees implements this; L-01 adds the
 * items to the monthly charge. If a provider cannot give a complete answer it must reject (throw),
 * never return a partial list; the consumer then must not send a charge for that month.
 */
export interface FeeProvider {
  /** Short name, for messages. */
  readonly name: string;
  chargesFor(memberId: string, billingMonth: string): Promise<ChargeItem[]>;
}
