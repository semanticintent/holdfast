import { readFileSync } from 'node:fs';
import type { RuleRow, RuleValue } from './types.ts';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Checks one row and returns a list of problems (empty when the row is valid). */
export function validateRuleRow(row: unknown): string[] {
  const problems: string[] = [];
  if (typeof row !== 'object' || row === null) return ['row is not an object'];
  const r = row as Record<string, unknown>;
  if (typeof r.ruleKey !== 'string' || r.ruleKey === '') problems.push('ruleKey must be a non-empty string');
  if (typeof r.valueName !== 'string' || r.valueName === '') problems.push('valueName must be a non-empty string');
  if (!['number', 'string', 'boolean'].includes(typeof r.value)) problems.push('value must be a number, string or boolean');
  if (typeof r.effectiveFrom !== 'string' || !ISO_DATE.test(r.effectiveFrom)) problems.push('effectiveFrom must be an ISO date YYYY-MM-DD');
  return problems;
}

/** Parses rows from JSON text (an array of rows). Throws on any invalid row. */
export function parseRuleRows(json: string, source = 'rows'): RuleRow[] {
  const data: unknown = JSON.parse(json);
  if (!Array.isArray(data)) throw new Error(`${source}: expected an array of rule rows`);
  data.forEach((row, i) => {
    const problems = validateRuleRow(row);
    if (problems.length > 0) throw new Error(`${source}: row ${i}: ${problems.join('; ')}`);
  });
  return data as RuleRow[];
}

/** Reads a rows file (JSON array of rows). */
export function loadRuleRows(filePath: string): RuleRow[] {
  return parseRuleRows(readFileSync(filePath, 'utf8'), filePath);
}

/**
 * The value in force on a date: the row under ruleKey/valueName with the latest
 * effectiveFrom on or before onDate. Throws if no row is in force.
 */
export function valueInForce(rows: readonly RuleRow[], ruleKey: string, valueName: string, onDate: string): RuleValue {
  let best: RuleRow | undefined;
  for (const row of rows) {
    if (row.ruleKey !== ruleKey || row.valueName !== valueName) continue;
    if (row.effectiveFrom > onDate) continue;
    if (best === undefined || row.effectiveFrom >= best.effectiveFrom) best = row;
  }
  if (best === undefined) throw new Error(`no row for ${ruleKey}.${valueName} in force on ${onDate}`);
  return best.value;
}

/** Same as valueInForce, but the value must be a number. */
export function numberInForce(rows: readonly RuleRow[], ruleKey: string, valueName: string, onDate: string): number {
  const v = valueInForce(rows, ruleKey, valueName, onDate);
  if (typeof v !== 'number') throw new Error(`${ruleKey}.${valueName} is not a number`);
  return v;
}

/** Reads the file and returns the value in force on a date (re-reads every call, so a row change needs no code change). */
export function readRuleValue(filePath: string, ruleKey: string, valueName: string, onDate: string): RuleValue {
  return valueInForce(loadRuleRows(filePath), ruleKey, valueName, onDate);
}

export function readRuleNumber(filePath: string, ruleKey: string, valueName: string, onDate: string): number {
  return numberInForce(loadRuleRows(filePath), ruleKey, valueName, onDate);
}
