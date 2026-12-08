// TEST DATA ONLY: every rule key, name and value here is invented for tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { parseRuleRows, readRuleRows, valueInForce, numberInForce, loadValueInForce, isIsoDate } from './index.ts';

const ROWS_FILE = fileURLToPath(new URL('./fixtures/test-rows.json', import.meta.url));

test('reads a rows file into rows', () => {
  const rows = readRuleRows(ROWS_FILE);
  assert.equal(rows.length, 4);
  assert.deepEqual(rows[0], { ruleKey: 'TEST-RULE', valueName: 'testAmountCents', value: 111, effectiveFrom: '2000-01-01' });
});

test('returns the latest row on or before the date', () => {
  const rows = readRuleRows(ROWS_FILE);
  assert.equal(valueInForce(rows, 'TEST-RULE', 'testAmountCents', '2000-05-31'), 111);
  assert.equal(valueInForce(rows, 'TEST-RULE', 'testAmountCents', '2000-06-01'), 222); // effectiveFrom is inclusive
  assert.equal(valueInForce(rows, 'TEST-RULE', 'testAmountCents', '2030-01-01'), 222);
});

test('keeps rule keys and value names apart', () => {
  const rows = readRuleRows(ROWS_FILE);
  assert.equal(valueInForce(rows, 'TEST-OTHER', 'testAmountCents', '2000-06-01'), 999);
  assert.equal(valueInForce(rows, 'TEST-RULE', 'testLabel', '2000-06-01'), 'test-label');
});

test('row order in the file does not matter', () => {
  const rows = readRuleRows(ROWS_FILE).reverse();
  assert.equal(valueInForce(rows, 'TEST-RULE', 'testAmountCents', '2000-07-01'), 222);
});

test('throws when no row is in force', () => {
  const rows = readRuleRows(ROWS_FILE);
  assert.throws(() => valueInForce(rows, 'TEST-RULE', 'testAmountCents', '1999-12-31'), /no row/);
  assert.throws(() => valueInForce(rows, 'TEST-RULE', 'missingName', '2000-06-01'), /no row/);
  assert.throws(() => valueInForce(rows, 'TEST-RULE', 'testAmountCents', '2000-6-1'), /ISO date/);
});

test('numberInForce rejects non-numbers', () => {
  const rows = readRuleRows(ROWS_FILE);
  assert.equal(numberInForce(rows, 'TEST-RULE', 'testAmountCents', '2000-01-01'), 111);
  assert.throws(() => numberInForce(rows, 'TEST-RULE', 'testLabel', '2000-01-01'), /not a number/);
});

test('loadValueInForce reads the file and picks the value', () => {
  assert.equal(loadValueInForce(ROWS_FILE, 'TEST-RULE', 'testAmountCents', '2001-01-01'), 222);
});

test('rejects malformed rows', () => {
  assert.throws(() => parseRuleRows({}), /array/);
  assert.throws(() => parseRuleRows([{ ruleKey: 'T', valueName: 'n', value: 1 }]), /effectiveFrom/);
  assert.throws(() => parseRuleRows([{ ruleKey: 'T', valueName: 'n', value: 1, effectiveFrom: '2000-02-30' }]), /effectiveFrom/);
  assert.throws(() => parseRuleRows([{ ruleKey: '', valueName: 'n', value: 1, effectiveFrom: '2000-01-01' }]), /ruleKey/);
  assert.throws(() => parseRuleRows([{ ruleKey: 'T', valueName: 'n', value: null, effectiveFrom: '2000-01-01' }]), /value/);
  const dup = { ruleKey: 'T', valueName: 'n', value: 1, effectiveFrom: '2000-01-01' };
  assert.throws(() => parseRuleRows([dup, { ...dup, value: 2 }]), /duplicate/);
});

test('isIsoDate', () => {
  assert.equal(isIsoDate('2026-12-08'), true);
  assert.equal(isIsoDate('2026-02-29'), false);
  assert.equal(isIsoDate('2026-12-08T00:00:00Z'), false);
});
