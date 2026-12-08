import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadRuleRows, numberInEffect, valueInEffect } from '../../../src/contracts/rule-table/index.ts';

// TEST DATA ONLY: invented rule key and values, not any lane's business values.
const TEST_ROWS = loadRuleRows([
  { ruleKey: 'R-TEST', valueName: 'alpha', value: 111, effectiveFrom: '2026-01-01' },
  { ruleKey: 'R-TEST', valueName: 'alpha', value: 222, effectiveFrom: '2026-06-01' },
  { ruleKey: 'R-TEST', valueName: 'beta', value: 'test-text', effectiveFrom: '2026-01-01' },
  { ruleKey: 'R-OTHER', valueName: 'alpha', value: 999, effectiveFrom: '2020-01-01' },
]);

test('returns the value in effect on a date', () => {
  assert.equal(valueInEffect(TEST_ROWS, 'R-TEST', 'alpha', '2026-03-15'), 111);
  assert.equal(valueInEffect(TEST_ROWS, 'R-TEST', 'beta', '2026-03-15'), 'test-text');
});

test('a later row applies from its effective-from date, not before', () => {
  assert.equal(valueInEffect(TEST_ROWS, 'R-TEST', 'alpha', '2026-05-31'), 111);
  assert.equal(valueInEffect(TEST_ROWS, 'R-TEST', 'alpha', '2026-06-01'), 222);
  assert.equal(valueInEffect(TEST_ROWS, 'R-TEST', 'alpha', '2027-01-01'), 222);
});

test('row order does not matter', () => {
  const reversed = [...TEST_ROWS].reverse();
  assert.equal(valueInEffect(reversed, 'R-TEST', 'alpha', '2026-07-01'), 222);
});

test('keys are not mixed up', () => {
  assert.equal(valueInEffect(TEST_ROWS, 'R-OTHER', 'alpha', '2026-07-01'), 999);
});

test('a date-time uses its date part', () => {
  assert.equal(valueInEffect(TEST_ROWS, 'R-TEST', 'alpha', '2026-06-01T08:30:00Z'), 222);
});

test('throws when nothing is in effect', () => {
  assert.throws(() => valueInEffect(TEST_ROWS, 'R-TEST', 'alpha', '2025-12-31'), /no value/);
  assert.throws(() => valueInEffect(TEST_ROWS, 'R-TEST', 'gamma', '2026-07-01'), /no value/);
  assert.throws(() => valueInEffect(TEST_ROWS, 'R-NONE', 'alpha', '2026-07-01'), /no value/);
  assert.throws(() => valueInEffect(TEST_ROWS, 'R-TEST', 'alpha', 'not-a-date'));
});

test('numberInEffect rejects non-number values', () => {
  assert.equal(numberInEffect(TEST_ROWS, 'R-TEST', 'alpha', '2026-07-01'), 222);
  assert.throws(() => numberInEffect(TEST_ROWS, 'R-TEST', 'beta', '2026-07-01'), /not a number/);
});

test('loadRuleRows accepts parsed JSON', () => {
  const rows = loadRuleRows(JSON.parse('[{"ruleKey":"R-TEST","valueName":"alpha","value":1,"effectiveFrom":"2026-01-01"}]'));
  assert.deepEqual(rows, [{ ruleKey: 'R-TEST', valueName: 'alpha', value: 1, effectiveFrom: '2026-01-01' }]);
});

test('loadRuleRows rejects bad rows', () => {
  assert.throws(() => loadRuleRows({}), /array/);
  assert.throws(() => loadRuleRows([null]), /not an object/);
  assert.throws(() => loadRuleRows([{ ruleKey: '', valueName: 'a', value: 1, effectiveFrom: '2026-01-01' }]), /ruleKey/);
  assert.throws(() => loadRuleRows([{ ruleKey: 'R', valueName: 'a', value: true, effectiveFrom: '2026-01-01' }]), /value/);
  assert.throws(() => loadRuleRows([{ ruleKey: 'R', valueName: 'a', value: Number.NaN, effectiveFrom: '2026-01-01' }]), /value/);
  assert.throws(() => loadRuleRows([{ ruleKey: 'R', valueName: 'a', value: 1, effectiveFrom: '2026-13-01' }]), /effectiveFrom/);
  assert.throws(() => loadRuleRows([{ ruleKey: 'R', valueName: 'a', value: 1 }]), /effectiveFrom/);
});

test('loadRuleRows rejects duplicate rule key + value name + effective-from', () => {
  assert.throws(
    () =>
      loadRuleRows([
        { ruleKey: 'R', valueName: 'a', value: 1, effectiveFrom: '2026-01-01' },
        { ruleKey: 'R', valueName: 'a', value: 2, effectiveFrom: '2026-01-01' },
      ]),
    /duplicate/,
  );
});
