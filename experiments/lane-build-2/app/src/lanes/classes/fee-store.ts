// The record of late-cancellation fees L-03 has charged (data/classes/late-fees.json by default).
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/** One recorded late-cancellation fee. Its cancellationId is the C-05 reference. */
export type LateFee = {
  cancellationId: string;
  bookingId: string;
  memberId: string;
  /** YYYY-MM: the month of the cancellation's local date. */
  billingMonth: string;
  amountCents: number;
  className: string;
  classStartsAt: string;
  cancelledAt: string;
};

export interface LateFeeStore {
  /** Fees for that member and month, oldest cancellation first. */
  feesFor(memberId: string, billingMonth: string): Promise<LateFee[]>;
  /** True when a fee for this cancellation, or for this booking, is already recorded. */
  hasFeeFor(cancellationId: string, bookingId: string): Promise<boolean>;
  /** Records the fee; returns false (and changes nothing) if one is already recorded for the cancellation or booking. */
  record(fee: LateFee): Promise<boolean>;
}

function sortFees(fees: LateFee[]): LateFee[] {
  return fees.sort((a, b) => Date.parse(a.cancelledAt) - Date.parse(b.cancelledAt) || a.cancellationId.localeCompare(b.cancellationId));
}

function storeOver(read: () => LateFee[], write: (fees: LateFee[]) => void): LateFeeStore {
  const has = (fees: LateFee[], cancellationId: string, bookingId: string) =>
    fees.some((f) => f.cancellationId === cancellationId || f.bookingId === bookingId);
  return {
    async feesFor(memberId, billingMonth) {
      return sortFees(read().filter((f) => f.memberId === memberId && f.billingMonth === billingMonth).map((f) => ({ ...f })));
    },
    async hasFeeFor(cancellationId, bookingId) {
      return has(read(), cancellationId, bookingId);
    },
    async record(fee) {
      const fees = read();
      if (has(fees, fee.cancellationId, fee.bookingId)) return false;
      write([...fees, { ...fee }]);
      return true;
    },
  };
}

/** A store kept in a JSON file. The file is created on the first record. */
export function fileLateFeeStore(path: string): LateFeeStore {
  return storeOver(
    () => (existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as LateFee[]) : []),
    (fees) => {
      mkdirSync(dirname(path), { recursive: true });
      const tmp = `${path}.tmp`;
      writeFileSync(tmp, `${JSON.stringify(fees, null, 2)}\n`);
      renameSync(tmp, path);
    },
  );
}

/** An in-memory store (for tests or a throwaway review build). */
export function memoryLateFeeStore(initial: readonly LateFee[] = []): LateFeeStore {
  let fees = initial.map((f) => ({ ...f }));
  return storeOver(() => fees.map((f) => ({ ...f })), (next) => { fees = next; });
}
