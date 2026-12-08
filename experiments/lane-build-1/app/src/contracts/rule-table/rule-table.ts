/** A single value of a rule-table row: a number (cents, months, hours, percent...) or a string. */
export type RuleValue = number | string;

/**
 * One row of a rule table. A rule has one row per value name and per effective-from date;
 * a later effective-from supersedes an earlier one from that date on.
 */
export type RuleTableRow = {
  /** Rule id, e.g. "R-04". */
  ruleKey: string;
  /** Name of the value within the rule, chosen by the lane that owns the rows. */
  valueName: string;
  value: RuleValue;
  /** ISO date `YYYY-MM-DD`: first day this value applies. */
  effectiveFrom: string;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isIsoDate(s: string): boolean {
  if (!ISO_DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/**
 * Check rows supplied by a lane (e.g. parsed JSON) and return them typed.
 * Throws an Error naming every problem: wrong shape, bad date, non-finite number,
 * or two rows for the same rule key, value name and effective-from.
 */
export function loadRuleRows(input: unknown): RuleTableRow[] {
  if (!Array.isArray(input)) throw new Error('rule table: rows must be an array');
  const problems: string[] = [];
  const seen = new Set<string>();
  const rows: RuleTableRow[] = [];
  input.forEach((raw: unknown, i: number) => {
    if (typeof raw !== 'object' || raw === null) {
      problems.push(`row ${i}: not an object`);
      return;
    }
    const r = raw as Record<string, unknown>;
    const { ruleKey, valueName, value, effectiveFrom } = r;
    if (typeof ruleKey !== 'string' || ruleKey === '') problems.push(`row ${i}: ruleKey must be a non-empty string`);
    if (typeof valueName !== 'string' || valueName === '') problems.push(`row ${i}: valueName must be a non-empty string`);
    if (!(typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value)))) {
      problems.push(`row ${i}: value must be a finite number or a string`);
    }
    if (typeof effectiveFrom !== 'string' || !isIsoDate(effectiveFrom)) {
      problems.push(`row ${i}: effectiveFrom must be an ISO date YYYY-MM-DD`);
    }
    if (
      typeof ruleKey === 'string' && typeof valueName === 'string' && typeof effectiveFrom === 'string' &&
      (typeof value === 'string' || typeof value === 'number')
    ) {
      const key = `${ruleKey}\u0000${valueName}\u0000${effectiveFrom}`;
      if (seen.has(key)) problems.push(`row ${i}: duplicate ${ruleKey}/${valueName} effective ${effectiveFrom}`);
      seen.add(key);
      rows.push({ ruleKey, valueName, value, effectiveFrom });
    }
  });
  if (problems.length > 0) throw new Error(`rule table: ${problems.join('; ')}`);
  return rows;
}

/**
 * The value of `ruleKey`/`valueName` in effect on `onDate`: the row with the latest
 * effective-from that is on or before that date. `onDate` is an ISO date; an ISO
 * date-time is accepted and only its date part is used.
 * Throws if no row is in effect on that date.
 */
export function valueInEffect(
  rows: readonly RuleTableRow[],
  ruleKey: string,
  valueName: string,
  onDate: string,
): RuleValue {
  const day = onDate.slice(0, 10);
  if (!isIsoDate(day)) throw new Error(`rule table: onDate must be an ISO date, got "${onDate}"`);
  let best: RuleTableRow | undefined;
  for (const row of rows) {
    if (row.ruleKey !== ruleKey || row.valueName !== valueName) continue;
    if (row.effectiveFrom > day) continue;
    if (best === undefined || row.effectiveFrom > best.effectiveFrom) best = row;
  }
  if (best === undefined) {
    throw new Error(`rule table: no value for ${ruleKey}/${valueName} in effect on ${day}`);
  }
  return best.value;
}

/** As `valueInEffect`, but throws unless the value is a number. */
export function numberInEffect(
  rows: readonly RuleTableRow[],
  ruleKey: string,
  valueName: string,
  onDate: string,
): number {
  const v = valueInEffect(rows, ruleKey, valueName, onDate);
  if (typeof v !== 'number') throw new Error(`rule table: ${ruleKey}/${valueName} is not a number`);
  return v;
}
