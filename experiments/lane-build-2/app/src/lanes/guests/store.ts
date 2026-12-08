import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

/** One guest visit that used a guest pass. */
export type GuestVisit = {
  memberId: string;
  /** Local wall-clock time as given at the desk. */
  at: string;
  /** ISO date of the visit (date part of `at`). */
  date: string;
  /** Guest's name as given at the desk; may be empty. */
  guestName: string;
};

/** Where L-02 keeps guest visits (data/guests/). */
export interface GuestVisitStore {
  /** That member's visits on dates whose period key (decisions.periodOf) is `period`, oldest first. */
  visitsInPeriod(memberId: string, period: string, periodOf: (date: string) => string): Promise<GuestVisit[]>;
  add(visit: GuestVisit): Promise<void>;
}

export const DEFAULT_VISITS_PATH = fileURLToPath(new URL('../../../data/guests/visits.json', import.meta.url));

function byDate(a: GuestVisit, b: GuestVisit): number {
  return a.at < b.at ? -1 : a.at > b.at ? 1 : 0;
}

/** In-memory store (for tests and stand-ins). */
export function memoryVisitStore(initial: readonly GuestVisit[] = []): GuestVisitStore {
  const visits = initial.map((v) => ({ ...v }));
  return {
    async visitsInPeriod(memberId, period, periodOf) {
      return visits.filter((v) => v.memberId === memberId && periodOf(v.date) === period).map((v) => ({ ...v })).sort(byDate);
    },
    async add(visit) {
      visits.push({ ...visit });
    },
  };
}

/** JSON-file store: an array of GuestVisit at `path` (default data/guests/visits.json). Writes are atomic (temp file + rename). */
export function fileVisitStore(path: string = DEFAULT_VISITS_PATH): GuestVisitStore {
  function readAll(): GuestVisit[] {
    let text: string;
    try {
      text = readFileSync(path, 'utf8');
    } catch (e) {
      if ((e as { code?: string }).code === 'ENOENT') return [];
      throw e;
    }
    const json: unknown = JSON.parse(text);
    if (!Array.isArray(json)) throw new Error(`guest visit store ${path}: must be a JSON array`);
    return json as GuestVisit[];
  }
  return {
    async visitsInPeriod(memberId, period, periodOf) {
      return readAll().filter((v) => v.memberId === memberId && periodOf(v.date) === period).sort(byDate);
    },
    async add(visit) {
      const all = readAll();
      all.push({ ...visit });
      mkdirSync(dirname(path), { recursive: true });
      const tmp = `${path}.${process.pid}.tmp`;
      writeFileSync(tmp, JSON.stringify(all, null, 2) + '\n');
      renameSync(tmp, path);
    },
  };
}
