// Adapters L-01 talks through. Integration supplies real ones; tests use doubles.
import type { FreezePeriod, MemberRecord } from '../../contracts/member/index.ts';
import type { ClassFee } from '../../contracts/class-fees/index.ts';

/** One member's billing account: the C-03 member record plus the member's base monthly fee. */
export type BillingAccount = {
  member: MemberRecord;
  /** Base monthly fee in whole cents, before any R-04 discount. No rule gives this amount; it is account data. */
  monthlyFeeCents: number;
};

/** Where member accounts are read and freezes recorded. */
export interface MemberAccounts {
  getAccount(memberId: string): Promise<BillingAccount | undefined>;
  /** Append an allowed freeze period to the member's record. */
  recordFreeze(memberId: string, period: FreezePeriod): Promise<void>;
}

/** The single monthly charge sent to Payments: one total, with its lines for the statement. */
export type MonthlyCharge = {
  memberId: string;
  billingMonth: string;
  /** Payments must charge at most once per key. */
  idempotencyKey: string;
  chargeDate: string;
  feeCents: number;
  classFees: ClassFee[];
  classFeesCents: number;
  totalCents: number;
};

export type PaymentResult = { ok: true; paymentRef: string } | { ok: false; error: string };

/**
 * The Payments boundary (spec: "Payments → monthly charge"). One call charges the whole total
 * or nothing. An adapter may resolve `ok: false` or reject; L-01 treats both as "not charged".
 */
export interface PaymentsAdapter {
  submitMonthlyCharge(charge: MonthlyCharge): Promise<PaymentResult>;
}

export type ChargeRecord =
  | { status: 'charged'; charge: MonthlyCharge; paymentRef: string }
  | { status: 'failed'; memberId: string; billingMonth: string; error: string };

/** What L-01 remembers about each member's monthly charge. */
export interface ChargeLedger {
  get(memberId: string, billingMonth: string): Promise<ChargeRecord | undefined>;
  put(record: ChargeRecord): Promise<void>;
}

/** Simple in-memory ledger (usable by integration for the review build; nothing persists). */
export function createInMemoryChargeLedger(): ChargeLedger {
  const map = new Map<string, ChargeRecord>();
  const key = (m: string, b: string) => `${m}\u0000${b}`;
  return {
    async get(memberId, billingMonth) {
      return map.get(key(memberId, billingMonth));
    },
    async put(record) {
      const id = record.status === 'charged' ? record.charge : record;
      map.set(key(id.memberId, id.billingMonth), record);
    },
  };
}

/** Simple in-memory member accounts (usable by integration for the review build; nothing persists). */
export function createInMemoryMemberAccounts(accounts: readonly BillingAccount[]): MemberAccounts {
  const map = new Map<string, BillingAccount>();
  for (const a of accounts) map.set(a.member.memberId, { ...a, member: { ...a.member, freezes: [...a.member.freezes] } });
  return {
    async getAccount(memberId) {
      return map.get(memberId);
    },
    async recordFreeze(memberId, period) {
      const a = map.get(memberId);
      if (a === undefined) throw new Error(`billing: unknown member "${memberId}"`);
      map.set(memberId, { ...a, member: { ...a.member, freezes: [...a.member.freezes, { ...period }] } });
    },
  };
}
