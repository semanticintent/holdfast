// Payments boundary (spec: Payments → monthly charge).
// No description of the real Payments system (API, auth, error codes) was supplied and there is no network,
// so only the stand-in is built. A real adapter implements PaymentsGateway with kind 'real'.
import type { ChargeItem } from '../../contracts/charges/index.ts';

/** One monthly charge sent to Payments as a single request: all items or nothing. */
export type PaymentRequest = {
  /** memberId + billingMonth; Payments must treat a repeat with the same key as the same charge. */
  idempotencyKey: string;
  memberId: string;
  billingMonth: string;
  totalCents: number;
  items: ChargeItem[];
};

export type PaymentReceipt = { paymentId: string };

/** Payments refused the charge or could not be reached. Nothing was charged. */
export class PaymentsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PaymentsError';
  }
}

export interface PaymentsGateway {
  /** Which adapter this is, shown in records and checks. */
  readonly kind: 'real' | 'stand-in';
  /** Charges the whole request or throws PaymentsError having charged nothing. */
  submitCharge(request: PaymentRequest): Promise<PaymentReceipt>;
}

export type StandInPayments = PaymentsGateway & {
  readonly kind: 'stand-in';
  /** Charges accepted, by idempotency key. */
  readonly accepted: ReadonlyMap<string, PaymentRequest>;
  /** Makes the next submits fail with this message (undefined: succeed). */
  failWith(message: string | undefined): void;
};

/** In-memory stand-in for Payments: accepts every charge unless told to fail; idempotent by key. */
export function createStandInPayments(): StandInPayments {
  const accepted = new Map<string, PaymentRequest>();
  let failure: string | undefined;
  return {
    kind: 'stand-in',
    accepted,
    failWith(message) {
      failure = message;
    },
    async submitCharge(request) {
      if (failure !== undefined) throw new PaymentsError(failure);
      if (!accepted.has(request.idempotencyKey)) accepted.set(request.idempotencyKey, structuredClone(request));
      return { paymentId: `STAND-IN-${request.idempotencyKey}` };
    },
  };
}
