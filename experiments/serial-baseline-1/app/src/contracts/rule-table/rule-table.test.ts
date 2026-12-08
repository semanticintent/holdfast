import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { valueInForce, numberInForce, parseRuleRows, loadRuleRows, readRuleNumber, validateRuleRow } from './index.ts';
import { TEST_RULE_ROWS } from './fixtures.ts';

test('value in force is the latest row on or before the date', () => {
  assert.equal(valueInForce(TEST_RULE_ROWS, 'TEST-RULE', 'testAmount', '2026-12-08'), 111);
  assert.equal(valueInForce(TEST_RULE_ROWS, 'TEST-RULE', 'testAmount', '2030-01-01'), 222);
  assert.equal(valueInForce(TEST_RULE_ROWS, 'TEST-RULE', 'testAmount', '2029-12-31'), 111);
});

test('no row in force throws', () => {
  assert.throws(() => valueInForce(TEST_RULE_ROWS, 'TEST-RULE', 'testAmount', '1999-12-31'));
  assert.throws(() => valueInForce(TEST_RULE_ROWS, 'TEST-RULE', 'missing', '2026-01-01'));
});

test('numberInForce refuses a non-number', () => {
  assert.throws(() => numberInForce(TEST_RULE_ROWS, 'TEST-RULE', 'testLabel', '2026-01-01'));
});

test('invalid rows are rejected', () => {
  assert.deepEqual(validateRuleRow(TEST_RULE_ROWS[0]), []);
  assert.ok(validateRuleRow({ ruleKey: 'X', valueName: 'y', value: 1, effectiveFrom: '1 Jan' }).length > 0);
  assert.throws(() => parseRuleRows('{}'));
  assert.throws(() => parseRuleRows('[{"ruleKey":"X"}]'));
});

test('loader reads a rows file and sees a changed row without code change', () => {
  const dir = mkdtempSync(join(tmpdir(), 'c02-'));
  try {
    const file = join(dir, 'rows.json');
    writeFileSync(file, JSON.stringify(TEST_RULE_ROWS));
    assert.equal(loadRuleRows(file).length, 3);
    assert.equal(readRuleNumber(file, 'TEST-RULE', 'testAmount', '2026-01-01'), 111);
    writeFileSync(file, JSON.stringify([{ ...TEST_RULE_ROWS[0], value: 333 }]));
    assert.equal(readRuleNumber(file, 'TEST-RULE', 'testAmount', '2026-01-01'), 333);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
