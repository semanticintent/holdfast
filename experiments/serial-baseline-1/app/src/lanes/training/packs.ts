import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FreezeRecord, MemberReader } from '../../contracts/members/index.ts';
import { FREEZE_MOVES_EXPIRY, PACK_EXPIRY_DAYS, SESSION_ON_EXPIRY_DATE_ACCEPTED } from './decisions.ts';

const DAY_MS = 86_400_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function dayNumber(iso: string): number {
  const x = ISO_DATE.exec(iso);
  if (!x) throw new Error(`not an ISO date: ${iso}`);
  return Date.UTC(Number(x[1]), Number(x[2]) - 1, Number(x[3])) / DAY_MS;
}
const fromDayNumber = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10);

/** R-15: expiry date = purchase date + PACK_EXPIRY_DAYS (optionally later by frozen days, see decisions.ts). */
export function packExpiry(purchaseDate: string, freezes: readonly FreezeRecord[] = [], freezeMoves: boolean = FREEZE_MOVES_EXPIRY): string {
  const start = dayNumber(purchaseDate);
  let end = start + PACK_EXPIRY_DAYS;
  if (freezeMoves) {
    for (const f of [...freezes].sort((a, b) => a.startDate.localeCompare(b.startDate))) {
      const s = Math.max(start, dayNumber(f.startDate));
      const e = Math.min(end, dayNumber(f.endDate));
      if (e >= s) end += e - s + 1;
    }
  }
  return fromDayNumber(end);
}

/** Whether a session on `date` is within the pack's validity (boundary choice in decisions.ts). */
export function usableOn(date: string, purchaseDate: string, expiryDate: string): boolean {
  if (date < purchaseDate) return false;
  return SESSION_ON_EXPIRY_DATE_ACCEPTED ? date <= expiryDate : date < expiryDate;
}

export interface TrainingPack {
  packId: string;
  memberId: string;
  sessions: number;
  purchaseDate: string;
  /** Dates sessions were used. */
  used: string[];
}

export interface PackStatus extends TrainingPack {
  expiryDate: string;
  sessionsLeft: number;
  expired: boolean;
}

export type UseResult = { accepted: true; sessionsLeft: number } | { accepted: false; reason: string };
export type PurchaseResult = { recorded: true; pack: TrainingPack } | { recorded: false; reason: string };

export function createPackStore(dataDir: string, members: MemberReader) {
  mkdirSync(dataDir, { recursive: true });
  const file = join(dataDir, 'packs.json');
  const read = (): TrainingPack[] => (existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as TrainingPack[]) : []);
  const write = (rows: TrainingPack[]) => {
    writeFileSync(`${file}.tmp`, JSON.stringify(rows, null, 2) + '\n');
    renameSync(`${file}.tmp`, file);
  };
  const expiryOf = (p: TrainingPack) => packExpiry(p.purchaseDate, FREEZE_MOVES_EXPIRY ? members.getFreezes(p.memberId) : []);

  function recordPurchase(p: { packId: string; memberId: string; sessions: number; purchaseDate: string }): PurchaseResult {
    if (!members.getMember(p.memberId)) return { recorded: false, reason: `unknown member ${p.memberId}` };
    if (!Number.isInteger(p.sessions) || p.sessions <= 0) return { recorded: false, reason: 'sessions must be a positive whole number' };
    dayNumber(p.purchaseDate);
    const all = read();
    if (all.some((x) => x.packId === p.packId)) return { recorded: false, reason: `pack ${p.packId} already exists` };
    const pack: TrainingPack = { ...p, used: [] };
    write([...all, pack]);
    return { recorded: true, pack };
  }

  function status(p: TrainingPack, onDate: string): PackStatus {
    const expiryDate = expiryOf(p);
    return { ...p, expiryDate, sessionsLeft: p.sessions - p.used.length, expired: !usableOn(onDate, p.purchaseDate, expiryDate) && onDate >= p.purchaseDate };
  }

  function packsFor(memberId: string, onDate: string): PackStatus[] {
    return read()
      .filter((p) => p.memberId === memberId)
      .sort((a, b) => a.purchaseDate.localeCompare(b.purchaseDate))
      .map((p) => status(p, onDate));
  }

  function useSession(packId: string, date: string): UseResult {
    const all = read();
    const pack = all.find((p) => p.packId === packId);
    if (!pack) return { accepted: false, reason: `unknown pack ${packId}` };
    const s = status(pack, date);
    if (!usableOn(date, pack.purchaseDate, s.expiryDate)) {
      return { accepted: false, reason: date < pack.purchaseDate ? 'pack not yet bought on that date' : `pack expired on ${s.expiryDate}` };
    }
    if (s.sessionsLeft <= 0) return { accepted: false, reason: 'no sessions left' };
    pack.used.push(date);
    write(all);
    return { accepted: true, sessionsLeft: s.sessionsLeft - 1 };
  }

  return { recordPurchase, useSession, packsFor };
}
