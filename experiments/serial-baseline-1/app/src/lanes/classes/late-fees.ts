import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readRuleNumber } from '../../contracts/rule-table/index.ts';
import type { ChargeItem } from '../../contracts/charges/index.ts';
import type { ClassCancellation, ClassesPort } from './classes-port.ts';
import { isLate } from './decisions.ts';

export const DEFAULT_R12_FILE = fileURLToPath(new URL('../../../data/rules/R-12.json', import.meta.url));
export const LATE_CANCELLATION_KIND = 'late-cancellation';

const LOCAL_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

function minutesOf(local: string): number {
  const x = LOCAL_TIME.exec(local);
  if (!x) throw new Error(`time must be local YYYY-MM-DDTHH:mm, got ${local}`);
  return Date.UTC(Number(x[1]), Number(x[2]) - 1, Number(x[3]), Number(x[4]), Number(x[5])) / 60_000;
}

export function minutesBeforeStart(classStart: string, cancelledAt: string): number {
  return minutesOf(classStart) - minutesOf(cancelledAt);
}

export interface LateCancellationTerms {
  feeCents: number;
  windowMinutes: number;
}

/** R-12 values in force on a date, through the C-02 loader. */
export function lateTermsOn(rulesFile: string, onDate: string): LateCancellationTerms {
  return {
    feeCents: readRuleNumber(rulesFile, 'R-12', 'feeCents', onDate),
    windowMinutes: readRuleNumber(rulesFile, 'R-12', 'windowMinutes', onDate),
  };
}

/** Fee for one cancellation: the amount, or 0 when not late. Requires a class start. */
export function lateFeeCents(classStart: string, cancelledAt: string, terms: LateCancellationTerms): number {
  return isLate(minutesBeforeStart(classStart, cancelledAt), terms.windowMinutes) ? terms.feeCents : 0;
}

export interface LateFeeRecord {
  reference: string;
  memberId: string;
  bookingId: string;
  className: string;
  classStart: string;
  cancelledAt: string;
  billingMonth: string;
  amountCents: number;
}

export type SyncResult =
  | { available: true; recorded: LateFeeRecord[]; missing: ClassCancellation[] }
  | { available: false; reason: string };

export interface LateFeeDeps {
  dataDir: string;
  classes: ClassesPort;
  rulesFile: string;
}

export function createLateFees(deps: LateFeeDeps) {
  mkdirSync(deps.dataDir, { recursive: true });
  const feesFile = join(deps.dataDir, 'fees.json');
  const readFees = (): LateFeeRecord[] => (existsSync(feesFile) ? (JSON.parse(readFileSync(feesFile, 'utf8')) as LateFeeRecord[]) : []);
  const writeFees = (rows: LateFeeRecord[]) => {
    writeFileSync(`${feesFile}.tmp`, JSON.stringify(rows, null, 2) + '\n');
    renameSync(`${feesFile}.tmp`, feesFile);
  };

  function recordedFees(memberId: string, billingMonth: string): LateFeeRecord[] {
    return readFees().filter((f) => f.memberId === memberId && f.billingMonth === billingMonth);
  }

  /** Reads cancellations from Classes and records any new late fee. A booking already recorded is never charged twice. */
  async function sync(memberId: string, billingMonth: string): Promise<SyncResult> {
    let cancellations: ClassCancellation[];
    try {
      cancellations = await deps.classes.cancellationsFor(memberId, billingMonth);
    } catch (e) {
      return { available: false, reason: e instanceof Error ? e.message : String(e) };
    }
    const all = readFees();
    const missing: ClassCancellation[] = [];
    let changed = false;
    for (const c of cancellations) {
      if (c.memberId !== memberId) continue;
      if (all.some((f) => f.bookingId === c.bookingId)) continue;
      if (!c.classStart) {
        missing.push(c);
        continue;
      }
      const fee = lateFeeCents(c.classStart, c.cancelledAt, lateTermsOn(deps.rulesFile, c.cancelledAt.slice(0, 10)));
      if (fee === 0) continue;
      all.push({
        reference: `LC-${c.bookingId}`,
        memberId,
        bookingId: c.bookingId,
        className: c.className,
        classStart: c.classStart,
        cancelledAt: c.cancelledAt,
        billingMonth: c.cancelledAt.slice(0, 7),
        amountCents: fee,
      });
      changed = true;
    }
    if (changed) writeFees(all);
    return { available: true, recorded: recordedFees(memberId, billingMonth), missing };
  }

  function toChargeItem(f: LateFeeRecord): ChargeItem {
    return { memberId: f.memberId, billingMonth: f.billingMonth, kind: LATE_CANCELLATION_KIND, amountCents: f.amountCents, reference: f.reference, chargedAt: f.cancelledAt };
  }

  return { sync, recordedFees, toChargeItem };
}
