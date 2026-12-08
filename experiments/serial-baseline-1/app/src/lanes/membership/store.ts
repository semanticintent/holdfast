import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FreezeRecord, MemberReader, MemberRecord } from '../../contracts/members/index.ts';
import type { ChargeItem } from '../../contracts/charges/index.ts';

/** A stored outcome of a monthly charge run. */
export interface ChargeRecord {
  memberId: string;
  billingMonth: string;
  status: 'charged' | 'failed';
  /** Total sent (charged) or that would have been sent (failed; undefined if unknown). */
  totalCents?: number;
  feeCents?: number;
  items?: ChargeItem[];
  paymentId?: string;
  reason?: string;
  at: string;
}

/** L-01 member store: JSON files in one folder (members.json, freezes.json, charges.json). Implements C-03. */
export interface MemberStore extends MemberReader {
  readonly dir: string;
  addMember(member: MemberRecord): void;
  /** Stores a freeze as given. Use requestFreeze (freeze.ts) for front-desk requests; it checks C-04 first. */
  storeFreeze(freeze: FreezeRecord): void;
  chargeRecords(memberId: string, billingMonth?: string): ChargeRecord[];
  addChargeRecord(record: ChargeRecord): void;
}

function readJson<T>(file: string): T[] {
  if (!existsSync(file)) return [];
  const data: unknown = JSON.parse(readFileSync(file, 'utf8'));
  if (!Array.isArray(data)) throw new Error(`${file}: expected an array`);
  return data as T[];
}

function writeJson(file: string, rows: unknown[]): void {
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(rows, null, 2) + '\n');
  renameSync(tmp, file);
}

/** Opens (creating if needed) the store in `dir`. No default folder: the caller says where data lives. */
export function createMemberStore(dir: string): MemberStore {
  mkdirSync(dir, { recursive: true });
  const membersFile = join(dir, 'members.json');
  const freezesFile = join(dir, 'freezes.json');
  const chargesFile = join(dir, 'charges.json');

  return {
    dir,
    getMember(memberId) {
      const m = readJson<MemberRecord>(membersFile).find((x) => x.memberId === memberId);
      return m ? { ...m } : undefined;
    },
    getFreezes(memberId) {
      return readJson<FreezeRecord>(freezesFile)
        .filter((f) => f.memberId === memberId)
        .map((f) => ({ ...f }))
        .sort((a, b) => a.startDate.localeCompare(b.startDate));
    },
    addMember(member) {
      const all = readJson<MemberRecord>(membersFile);
      if (all.some((m) => m.memberId === member.memberId)) throw new Error(`member ${member.memberId} already exists`);
      writeJson(membersFile, [...all, { ...member }]);
    },
    storeFreeze(freeze) {
      writeJson(freezesFile, [...readJson<FreezeRecord>(freezesFile), { ...freeze }]);
    },
    chargeRecords(memberId, billingMonth) {
      return readJson<ChargeRecord>(chargesFile).filter(
        (c) => c.memberId === memberId && (billingMonth === undefined || c.billingMonth === billingMonth),
      );
    },
    addChargeRecord(record) {
      writeJson(chargesFile, [...readJson<ChargeRecord>(chargesFile), record]);
    },
  };
}
