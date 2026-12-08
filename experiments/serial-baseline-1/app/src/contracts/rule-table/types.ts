/**
 * C-02 rule-table row shape.
 * One row per value under a rule key. Several rows may share a rule key and value
 * name with different effective-from dates; the latest one on or before a date is in force.
 */
export type RuleValue = number | string | boolean;

export interface RuleRow {
  /** Rule key, e.g. the rule ID the row belongs to. */
  ruleKey: string;
  /** Name of the value within the rule. */
  valueName: string;
  value: RuleValue;
  /** ISO date (YYYY-MM-DD) from which this row is in force. */
  effectiveFrom: string;
}
