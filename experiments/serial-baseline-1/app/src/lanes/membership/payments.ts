import type { ChargeItem } from '../../contracts/charges/index.ts';

/** One monthly charge sent to Payments: the whole amount in one request. */
export interface PaymentRequest {
  memberId: string;
  billingMonth: string;
  /** Idempotency key: one per member and billing month. */
  reference: string;
  amountCents: number;
  lines: { kind: string; amountCents: number; reference: string }[];
}

export type PaymentResult = { ok: true; paymentId: string } | { ok: false; reason: string };

/** What L-01 needs from the Payments system. */
export interface PaymentsPort {
  /** 'real' or 'stand-in', so checks and screens can say which was used. */
  readonly kind: 'real' | 'stand-in';
  charge(request: PaymentRequest): Promise<PaymentResult>;
}

export interface StandInPayments extends PaymentsPort {
  readonly kind: 'stand-in';
  /** Requests accepted so far. */
  readonly received: PaymentRequest[];
  /** Make the next charges fail with this reason (null to succeed again). `throw` makes it throw instead. */
  failWith(reason: string | null, mode?: 'refuse' | 'throw'): void;
}

/**
 * STAND-IN Payments. No real Payments system or API description is available to this build,
 * so no real adapter is built; this stand-in keeps charges in memory. Same reference is accepted once.
 */
export function createStandInPayments(): StandInPayments {
  const received: PaymentRequest[] = [];
  let failure: { reason: string; mode: 'refuse' | 'throw' } | null = null;
  return {
    kind: 'stand-in',
    received,
    failWith(reason, mode = 'refuse') {
      failure = reason === null ? null : { reason, mode };
    },
    async charge(request) {
      if (failure?.mode === 'throw') throw new Error(failure.reason);
      if (failure) return { ok: false, reason: failure.reason };
      const existing = received.findIndex((r) => r.reference === request.reference);
      if (existing >= 0) return { ok: true, paymentId: `STANDIN-PAY-${existing + 1}` };
      received.push(structuredClone(request));
      return { ok: true, paymentId: `STANDIN-PAY-${received.length}` };
    },
  };
}

export function paymentLines(feeKind: string, feeCents: number, feeRef: string, items: readonly ChargeItem[]): PaymentRequest['lines'] {
  return [{ kind: feeKind, amountCents: feeCents, reference: feeRef }, ...items.map((i) => ({ kind: i.kind, amountCents: i.amountCents, reference: i.reference }))];
}
