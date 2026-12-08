import type { RuleRow } from './types.ts';

/** TEST DATA ONLY. Not business values; rule rows live in the files owned by the lanes. */
export const TEST_RULE_ROWS: readonly RuleRow[] = [
  { ruleKey: 'TEST-RULE', valueName: 'testAmount', value: 111, effectiveFrom: '2000-01-01' },
  { ruleKey: 'TEST-RULE', valueName: 'testAmount', value: 222, effectiveFrom: '2030-01-01' },
  { ruleKey: 'TEST-RULE', valueName: 'testLabel', value: 'test-label', effectiveFrom: '2000-01-01' },
];
