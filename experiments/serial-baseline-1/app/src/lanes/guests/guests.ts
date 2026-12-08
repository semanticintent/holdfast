import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FreezeRecord, MemberReader } from '../../contracts/members/index.ts';
import { REFUSE_VISITS_WHILE_FROZEN } from './decisions.ts';

export const DEFAULT_GUEST_CONFIG_FILE = fileURLToPath(new URL('../../../config/guest-passes.json', import.meta.url));

export interface GuestPassConfig {
  passesPerMonth: number;
  eligiblePlans: string[];
  allowedDays: string[];
  dayPassPriceCents: number;
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Reads config (every call, so a change needs no code change). */
export function loadGuestPassConfig(file: string): GuestPassConfig {
  const c = JSON.parse(readFileSync(file, 'utf8')) as Partial<GuestPassConfig>;
  if (!Number.isInteger(c.passesPerMonth) || (c.passesPerMonth as number) < 0) throw new Error(`${file}: passesPerMonth must be a whole number`);
  if (!Array.isArray(c.eligiblePlans)) throw new Error(`${file}: eligiblePlans must be a list`);
  if (!Array.isArray(c.allowedDays) || !c.allowedDays.every((d) => DAY_NAMES.includes(d))) throw new Error(`${file}: allowedDays must be day names`);
  if (!Number.isInteger(c.dayPassPriceCents)) throw new Error(`${file}: dayPassPriceCents must be whole cents`);
  return c as GuestPassConfig;
}

const LOCAL_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** Local visit time → date, month and day name. */
export function visitParts(at: string): { date: string; month: string; dayName: string } {
  const x = LOCAL_TIME.exec(at);
  if (!x) throw new Error(`visit time must be local YYYY-MM-DDTHH:mm, got ${at}`);
  const day = new Date(Date.UTC(Number(x[1]), Number(x[2]) - 1, Number(x[3]))).getUTCDay();
  return { date: `${x[1]}-${x[2]}-${x[3]}`, month: `${x[1]}-${x[2]}`, dayName: DAY_NAMES[day]! };
}

export interface GuestVisit {
  memberId: string;
  /** Local time YYYY-MM-DDTHH:mm. */
  at: string;
  guestName: string;
}

export type GuestVisitResult =
  | { accepted: true; visit: GuestVisit; passesLeft: number }
  | { accepted: false; reason: string; dayPassOffer?: { priceCents: number } };

export interface GuestPassStatus {
  eligible: boolean;
  plan?: string;
  passesPerMonth: number;
  used: number;
  remaining: number;
  allowedDays: string[];
  visits: GuestVisit[];
}

export interface GuestLaneDeps {
  dataDir: string;
  members: MemberReader;
  configFile: string;
}

function frozenOn(freezes: readonly FreezeRecord[], date: string): boolean {
  return freezes.some((f) => f.startDate <= date && date <= f.endDate);
}

export function createGuestPasses(deps: GuestLaneDeps) {
  mkdirSync(deps.dataDir, { recursive: true });
  const visitsFile = join(deps.dataDir, 'visits.json');
  const readVisits = (): GuestVisit[] => (existsSync(visitsFile) ? (JSON.parse(readFileSync(visitsFile, 'utf8')) as GuestVisit[]) : []);
  const writeVisits = (v: GuestVisit[]) => {
    writeFileSync(`${visitsFile}.tmp`, JSON.stringify(v, null, 2) + '\n');
    renameSync(`${visitsFile}.tmp`, visitsFile);
  };

  function status(memberId: string, month: string): GuestPassStatus {
    const config = loadGuestPassConfig(deps.configFile);
    const member = deps.members.getMember(memberId);
    const eligible = member !== undefined && config.eligiblePlans.includes(member.plan);
    const visits = readVisits().filter((v) => v.memberId === memberId && visitParts(v.at).month === month);
    const passesPerMonth = eligible ? config.passesPerMonth : 0;
    const s: GuestPassStatus = { eligible, passesPerMonth, used: visits.length, remaining: Math.max(0, passesPerMonth - visits.length), allowedDays: config.allowedDays, visits };
    if (member) s.plan = member.plan;
    return s;
  }

  function recordGuestVisit(visit: GuestVisit): GuestVisitResult {
    const config = loadGuestPassConfig(deps.configFile);
    const member = deps.members.getMember(visit.memberId);
    if (!member) return { accepted: false, reason: `unknown member ${visit.memberId}` };
    const { date, month, dayName } = visitParts(visit.at);
    const offer = { dayPassOffer: { priceCents: config.dayPassPriceCents } };
    if (!config.eligiblePlans.includes(member.plan)) return { accepted: false, reason: `plan ${member.plan} includes no guest passes`, ...offer };
    if (!config.allowedDays.includes(dayName)) return { accepted: false, reason: `guest passes are for ${config.allowedDays.join(' and ')} only; ${date} is a ${dayName}`, ...offer };
    if (REFUSE_VISITS_WHILE_FROZEN && frozenOn(deps.members.getFreezes(member.memberId), date)) return { accepted: false, reason: `membership is frozen on ${date}`, ...offer };
    const s = status(member.memberId, month);
    if (s.remaining <= 0) return { accepted: false, reason: `no guest passes left in ${month} (${s.passesPerMonth} a month)`, ...offer };
    const stored = { memberId: visit.memberId, at: visit.at, guestName: visit.guestName };
    writeVisits([...readVisits(), stored]);
    return { accepted: true, visit: stored, passesLeft: s.remaining - 1 };
  }

  return { status, recordGuestVisit };
}
