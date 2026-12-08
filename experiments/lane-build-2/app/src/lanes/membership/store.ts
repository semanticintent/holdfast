// L-01 member store: member, freeze and monthly-charge records kept as JSON files in data/membership/.
// Implements the C-03 MemberReader read interface for the other lanes.
import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Freeze, Member, MemberReader } from '../../contracts/members/index.ts';
import type { ChargeItem } from '../../contracts/charges/index.ts';
import { assertIsoDate } from './dates.ts';

/** The lane's data folder in the repository (data/membership/). */
export const DEFAULT_MEMBERSHIP_DATA_DIR = fileURLToPath(new URL('../../../data/membership/', import.meta.url));

/** What happened to a member's monthly charge for a billing month. */
export type MonthlyChargeRecord =
  | {
      status: 'charged';
      memberId: string;
      billingMonth: string;
      totalCents: number;
      items: ChargeItem[];
      paymentId: string;
      payments: 'real' | 'stand-in';
      at: string;
    }
  | {
      status: 'failed';
      memberId: string;
      billingMonth: string;
      /** Where it failed: Payments refused or was down, or a C-05 fee provider could not be read. */
      failedAt: 'payments' | 'fee-provider';
      reason: string;
      at: string;
    };

const FILES = { members: 'members.json', freezes: 'freezes.json', charges: 'monthly-charges.json' } as const;

function byStart(a: Freeze, b: Freeze): number {
  return a.start < b.start ? -1 : a.start > b.start ? 1 : 0;
}

/** File-backed store. Every read goes to disk; every write replaces the file atomically. */
export class MembershipStore implements MemberReader {
  readonly dataDir: string;

  constructor(dataDir: string = DEFAULT_MEMBERSHIP_DATA_DIR) {
    this.dataDir = dataDir;
    mkdirSync(dataDir, { recursive: true });
  }

  private read<T>(file: string): T[] {
    const path = join(this.dataDir, file);
    if (!existsSync(path)) return [];
    const data: unknown = JSON.parse(readFileSync(path, 'utf8'));
    if (!Array.isArray(data)) throw new Error(`${path}: expected a JSON array`);
    return data as T[];
  }

  private write<T>(file: string, rows: readonly T[]): void {
    const path = join(this.dataDir, file);
    const tmp = `${path}.${process.pid}.tmp`;
    writeFileSync(tmp, `${JSON.stringify(rows, null, 2)}\n`);
    renameSync(tmp, path);
  }

  // ---- C-03 read interface ----

  async getMember(memberId: string): Promise<Member | undefined> {
    const m = this.read<Member>(FILES.members).find((x) => x.memberId === memberId);
    return m === undefined ? undefined : { memberId: m.memberId, plan: m.plan, continuousStart: m.continuousStart };
  }

  async getFreezes(memberId: string): Promise<Freeze[]> {
    return this.read<Freeze>(FILES.freezes)
      .filter((f) => f.memberId === memberId)
      .map((f) => ({ memberId: f.memberId, start: f.start, end: f.end }))
      .sort(byStart);
  }

  // ---- L-01 writes ----

  /** Adds or replaces a member. A re-join after a lapse is a put with a new continuousStart. */
  async putMember(member: Member): Promise<void> {
    if (typeof member.memberId !== 'string' || member.memberId === '') throw new Error('memberId must be a non-empty string');
    if (typeof member.plan !== 'string' || member.plan === '') throw new Error('plan must be a non-empty string');
    assertIsoDate(member.continuousStart, 'continuousStart');
    const rows = this.read<Member>(FILES.members).filter((x) => x.memberId !== member.memberId);
    rows.push({ memberId: member.memberId, plan: member.plan, continuousStart: member.continuousStart });
    this.write(FILES.members, rows);
  }

  /** Stores a freeze as given. Callers must check it first (use requestFreeze, which applies C-04). */
  async addFreeze(freeze: Freeze): Promise<void> {
    const rows = this.read<Freeze>(FILES.freezes);
    rows.push({ memberId: freeze.memberId, start: freeze.start, end: freeze.end });
    this.write(FILES.freezes, rows);
  }

  async getMonthlyCharge(memberId: string, billingMonth: string): Promise<MonthlyChargeRecord | undefined> {
    const r = this.read<MonthlyChargeRecord>(FILES.charges).find((x) => x.memberId === memberId && x.billingMonth === billingMonth);
    return r === undefined ? undefined : structuredClone(r);
  }

  /** Records the outcome for a member and month, replacing any earlier outcome (a retry replaces a failure). */
  async putMonthlyCharge(record: MonthlyChargeRecord): Promise<void> {
    const rows = this.read<MonthlyChargeRecord>(FILES.charges)
      .filter((x) => !(x.memberId === record.memberId && x.billingMonth === record.billingMonth));
    rows.push(structuredClone(record));
    this.write(FILES.charges, rows);
  }
}
