// Reads R-12's amount and window from data/rules/R-12.json through the C-02 loader.
import { readRuleRows, numberInForce } from '../../contracts/rule-table/index.ts';
import type { R12Terms } from './late-cancellation.ts';

export const R12_KEY = 'R-12';
export const R12_FEE_CENTS = 'feeCents';
export const R12_WINDOW_MINUTES = 'windowMinutes';

/**
 * The R-12 terms in force on onDate (YYYY-MM-DD), read from the rows file on every call,
 * or undefined when no R-12 row is in force yet on that date.
 */
export function r12TermsOn(rowsPath: string, onDate: string): R12Terms | undefined {
  const rows = readRuleRows(rowsPath);
  const inForce = (name: string) => rows.some((r) => r.ruleKey === R12_KEY && r.valueName === name && r.effectiveFrom <= onDate);
  if (!inForce(R12_FEE_CENTS) || !inForce(R12_WINDOW_MINUTES)) return undefined;
  const feeCents = numberInForce(rows, R12_KEY, R12_FEE_CENTS, onDate);
  const windowMinutes = numberInForce(rows, R12_KEY, R12_WINDOW_MINUTES, onDate);
  if (!Number.isSafeInteger(feeCents) || feeCents < 0) throw new Error(`R-12 feeCents must be whole cents, got ${feeCents}`);
  if (!Number.isFinite(windowMinutes) || windowMinutes < 0) throw new Error(`R-12 windowMinutes must be >= 0, got ${windowMinutes}`);
  return { feeCents, windowMinutes };
}
