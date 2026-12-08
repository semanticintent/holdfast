import type { FeeProvider } from '../../contracts/charges/index.ts';
import type { AccountSection } from '../../contracts/account-section/index.ts';
import { dataTable, formatCents, keyValueList, notice } from '../../contracts/account-section/index.ts';
import type { ClassesPort } from './classes-port.ts';
import { DEFAULT_R12_FILE, createLateFees } from './late-fees.ts';
import type { SyncResult } from './late-fees.ts';

export { createStandInClasses } from './classes-port.ts';
export type { ClassesPort, StandInClasses, ClassCancellation } from './classes-port.ts';
export { DEFAULT_R12_FILE, LATE_CANCELLATION_KIND, lateFeeCents, lateTermsOn, minutesBeforeStart } from './late-fees.ts';
export type { LateFeeRecord, LateCancellationTerms, SyncResult } from './late-fees.ts';

export const CLASSES_SECTION_ID = 'late-cancellations';
const TITLE = 'Class late-cancellation fees';

export interface ClassesLaneOptions {
  /** Folder of the late-fee store (required; shipped store is data/classes/). */
  dataDir: string;
  classes: ClassesPort;
  rulesFile?: string;
}

export interface ClassesLane {
  classes: ClassesPort;
  sync(memberId: string, billingMonth: string): Promise<SyncResult>;
  /** C-05 provider, for L-01's monthly charge. Rejects when Classes is unavailable. */
  feeProvider: FeeProvider;
  section: AccountSection;
}

export function createClassesLane(options: ClassesLaneOptions): ClassesLane {
  const fees = createLateFees({ dataDir: options.dataDir, classes: options.classes, rulesFile: options.rulesFile ?? DEFAULT_R12_FILE });

  const feeProvider: FeeProvider = {
    name: 'class late-cancellation fees',
    async chargesFor(memberId, billingMonth) {
      const s = await fees.sync(memberId, billingMonth);
      if (!s.available) throw new Error(`class data missing: ${s.reason}`);
      return s.recorded.map(fees.toChargeItem);
    },
  };

  const section: AccountSection = async (memberId, billingMonth) => {
    const s = await fees.sync(memberId, billingMonth);
    const recorded = s.available ? s.recorded : fees.recordedFees(memberId, billingMonth);
    const parts: string[] = [];
    if (!s.available) {
      parts.push(notice(`Class data missing: ${s.reason}. Only fees already recorded are shown; no fee is charged without class data.`, 'warning'));
    } else if (s.missing.length > 0) {
      parts.push(notice(`Class data missing for ${s.missing.length} cancellation(s) (booking not found in Classes: ${s.missing.map((m) => m.bookingId).join(', ')}); no fee charged for them.`, 'warning'));
    }
    parts.push(
      dataTable(
        ['Class', 'Class start', 'Cancelled', 'Fee'],
        recorded.map((f) => [f.className, f.classStart, f.cancelledAt, formatCents(f.amountCents)]),
        `No late-cancellation fees in ${billingMonth}`,
      ),
    );
    parts.push(keyValueList([['Late-cancellation fees this month', formatCents(recorded.reduce((t, f) => t + f.amountCents, 0))]]));
    return { id: CLASSES_SECTION_ID, title: TITLE, bodyHtml: parts.join('') };
  };

  return { classes: options.classes, sync: fees.sync, feeProvider, section };
}
