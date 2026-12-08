import { readFileSync } from 'node:fs';

/** A value a rule-table row can hold. Money is whole cents; percents are plain numbers (10 = 10%). */
export type RuleValue = number | string | boolean;

/** One row of a rule table: one value, under one rule key, in force from a date. */
export type RuleRow = {
  /** Rule ID, e.g. "R-04". */
  ruleKey: string;
  /** Name of the value within the rule, e.g. "discountPercent". */
  valueName: string;
  value: RuleValue;
  /** ISO date (YYYY-MM-DD) from which this row is in force, inclusive. */
  effectiveFrom: string;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(s: unknown): s is string {
  if (typeof s !== 'string' || !ISO_DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/**
 * Validates parsed JSON as a list of rule rows. Throws on any malformed row
 * or on two rows with the same ruleKey, valueName and effectiveFrom.
 */
export function parseRuleRows(data: unknown): RuleRow[] {
  if (!Array.isArray(data)) throw new Error('rule rows: expected a JSON array of rows');
  const seen = new Set<string>();
  return data.map((raw, i) => {
    const r = raw as Partial<RuleRow> | null;
    if (r === null || typeof r !== 'object') throw new Error(`rule rows[${i}]: not an object`);
    if (typeof r.ruleKey !== 'string' || r.ruleKey === '') throw new Error(`rule rows[${i}]: ruleKey must be a non-empty string`);
    if (typeof r.valueName !== 'string' || r.valueName === '') throw new Error(`rule rows[${i}]: valueName must be a non-empty string`);
    const t = typeof r.value;
    if (t !== 'number' && t !== 'string' && t !== 'boolean') throw new Error(`rule rows[${i}]: value must be a number, string or boolean`);
    if (t === 'number' && !Number.isFinite(r.value)) throw new Error(`rule rows[${i}]: value must be finite`);
    if (!isIsoDate(r.effectiveFrom)) throw new Error(`rule rows[${i}]: effectiveFrom must be an ISO date (YYYY-MM-DD)`);
    const key = `${r.ruleKey}\u0000${r.valueName}\u0000${r.effectiveFrom}`;
    if (seen.has(key)) throw new Error(`rule rows[${i}]: duplicate row for ${r.ruleKey}/${r.valueName} from ${r.effectiveFrom}`);
    seen.add(key);
    return { ruleKey: r.ruleKey, valueName: r.valueName, value: r.value as RuleValue, effectiveFrom: r.effectiveFrom };
  });
}

/** Reads a rows file (a JSON array of RuleRow) and validates it. */
export function readRuleRows(path: string): RuleRow[] {
  return parseRuleRows(JSON.parse(readFileSync(path, 'utf8')));
}

/**
 * The value in force on `onDate`: the row for ruleKey/valueName with the latest
 * effectiveFrom that is on or before onDate. Throws if no row is in force.
 */
export function valueInForce(rows: readonly RuleRow[], ruleKey: string, valueName: string, onDate: string): RuleValue {
  if (!isIsoDate(onDate)) throw new Error(`valueInForce: onDate must be an ISO date, got ${String(onDate)}`);
  let best: RuleRow | undefined;
  for (const r of rows) {
    if (r.ruleKey !== ruleKey || r.valueName !== valueName || r.effectiveFrom > onDate) continue;
    if (best === undefined || r.effectiveFrom > best.effectiveFrom) best = r;
  }
  if (best === undefined) throw new Error(`no row for ${ruleKey}/${valueName} in force on ${onDate}`);
  return best.value;
}

/** Same as valueInForce, but throws unless the value is a number. */
export function numberInForce(rows: readonly RuleRow[], ruleKey: string, valueName: string, onDate: string): number {
  const v = valueInForce(rows, ruleKey, valueName, onDate);
  if (typeof v !== 'number') throw new Error(`${ruleKey}/${valueName} on ${onDate} is not a number`);
  return v;
}

/** Reads the rows file at `path` and returns the value in force on `onDate`. Reads the file on every call. */
export function loadValueInForce(path: string, ruleKey: string, valueName: string, onDate: string): RuleValue {
  return valueInForce(readRuleRows(path), ruleKey, valueName, onDate);
}
