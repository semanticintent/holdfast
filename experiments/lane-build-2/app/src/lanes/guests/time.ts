import { DAY_NAMES, type DayName } from './config.ts';

const VISIT_TIME = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?$/;

/**
 * Parses a local wall-clock visit time (see decisions.ts, choice 4).
 * Returns the visit's ISO date and day of week, or throws on anything else (including offsets / "Z").
 */
export function parseVisitTime(at: string): { date: string; day: DayName } {
  const m = VISIT_TIME.exec(at);
  if (!m) throw new Error(`visit time must be local "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm[:ss]" with no offset: ${at}`);
  const [y, mo, d, hh = '00', mi = '00', ss = '00'] = m.slice(1).map((x) => x) as string[];
  const year = Number(y), month = Number(mo), day = Number(d);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) {
    throw new Error(`not a calendar date: ${at}`);
  }
  if (Number(hh) > 23 || Number(mi) > 59 || Number(ss) > 59) throw new Error(`not a time of day: ${at}`);
  return { date: `${y}-${mo}-${d}`, day: DAY_NAMES[utc.getUTCDay()] as DayName };
}

/** True for a YYYY-MM month string. */
export function isMonth(s: string): boolean {
  const m = /^(\d{4})-(\d{2})$/.exec(s);
  return m !== null && Number(m[2]) >= 1 && Number(m[2]) <= 12;
}
