import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addMonths, discountedFee, loadR04Rows, R04_ROWS_URL } from '../../../src/lanes/billing/index.ts';
import { TEST_MEMBER_FROZE_3_WEEKS_JULY } from '../../fixtures/member/members.ts';
import { TEST_BASE_FEE_CENTS, testMember, testR04Rows } from './doubles.ts';

const rows = loadR04Rows();

test('R-04 rows file loads through the C-02 loader and holds threshold and percent', () => {
  const raw = JSON.parse(readFileSync(R04_ROWS_URL, 'utf8'));
  assert.deepEqual(rows, raw);
  assert.ok(rows.some((r) => r.ruleKey === 'R-04' && r.valueName === 'thresholdMonths'));
  assert.ok(rows.some((r) => r.ruleKey === 'R-04' && r.valueName === 'discountPercent'));
});

test('R-04 example: member 21 months, froze 3 weeks in July → 10% off', () => {
  // TEST member started 2024-10-01 and froze 3 weeks from 2026-07-06; on 2026-07-01 that is 21 months.
  // Freeze counts toward the months (current guess), so the July freeze does not change the outcome.
  const fee = discountedFee(TEST_BASE_FEE_CENTS, TEST_MEMBER_FROZE_3_WEEKS_JULY, '2026-07-01', rows);
  assert.equal(fee.discountApplied, true);
  assert.equal(fee.terms.discountPercent, 10);
  assert.equal(fee.feeCents, 4500);
  const august = discountedFee(TEST_BASE_FEE_CENTS, TEST_MEMBER_FROZE_3_WEEKS_JULY, '2026-08-01', rows);
  assert.equal(august.discountApplied, true);
});

test('R-04 example: member 11 months → full fee', () => {
  const fee = discountedFee(TEST_BASE_FEE_CENTS, testMember('2025-12-01'), '2026-11-01', rows);
  assert.equal(fee.discountApplied, false);
  assert.equal(fee.feeCents, TEST_BASE_FEE_CENTS);
});

test('check: exactly 12 months gets the discount', () => {
  const fee = discountedFee(TEST_BASE_FEE_CENTS, testMember('2025-12-08'), '2026-12-08', rows);
  assert.equal(fee.discountApplied, true);
  assert.equal(fee.feeCents, 4500);
});

test('check: 12 months less one day pays the full fee', () => {
  const fee = discountedFee(TEST_BASE_FEE_CENTS, testMember('2025-12-08'), '2026-12-07', rows);
  assert.equal(fee.discountApplied, false);
  assert.equal(fee.feeCents, TEST_BASE_FEE_CENTS);
});

test('check: threshold around month ends (31 Jan start, leap day start)', () => {
  assert.equal(addMonths('2025-01-31', 1), '2025-02-28');
  assert.equal(addMonths('2024-02-29', 12), '2025-02-28');
  assert.equal(discountedFee(1000, testMember('2024-02-29'), '2025-02-27', rows).discountApplied, false);
  assert.equal(discountedFee(1000, testMember('2024-02-29'), '2025-02-28', rows).discountApplied, true);
});

test('check: changing the threshold row changes the fee with no code change', () => {
  const member = testMember('2025-06-01'); // 6 months on 2025-12-01
  assert.equal(discountedFee(TEST_BASE_FEE_CENTS, member, '2025-12-01', testR04Rows(12, 10)).discountApplied, false);
  assert.equal(discountedFee(TEST_BASE_FEE_CENTS, member, '2025-12-01', testR04Rows(6, 10)).discountApplied, true);
});

test('check: changing the percent row changes the fee with no code change', () => {
  const member = testMember('2020-01-01');
  assert.equal(discountedFee(TEST_BASE_FEE_CENTS, member, '2026-12-01', testR04Rows(12, 10)).feeCents, 4500);
  assert.equal(discountedFee(TEST_BASE_FEE_CENTS, member, '2026-12-01', testR04Rows(12, 15)).feeCents, 4250);
  assert.equal(discountedFee(999, member, '2026-12-01', testR04Rows(12, 15)).discountCents, 150); // 149.85 rounds to 150
});

test('check: a rows change with a future effective-from does not apply before that date', () => {
  const r = testR04Rows(12, 10, [
    { ruleKey: 'R-04', valueName: 'discountPercent', value: 20, effectiveFrom: '2027-01-01' },
    { ruleKey: 'R-04', valueName: 'thresholdMonths', value: 24, effectiveFrom: '2027-01-01' },
  ]);
  const member = testMember('2025-06-01'); // 18 months on 2026-12-01, 19 on 2027-01-01
  const before = discountedFee(TEST_BASE_FEE_CENTS, member, '2026-12-31', r);
  assert.equal(before.discountApplied, true);
  assert.equal(before.feeCents, 4500);
  const from = discountedFee(TEST_BASE_FEE_CENTS, member, '2027-01-01', r);
  assert.equal(from.discountApplied, false, 'new 24-month threshold applies from its date');
  assert.equal(discountedFee(TEST_BASE_FEE_CENTS, testMember('2020-01-01'), '2027-01-01', r).feeCents, 4000);
});

test('no R-04 row in effect on the date is an error, not a silent default', () => {
  const r = testR04Rows(12, 10).map((row) => ({ ...row, effectiveFrom: '2030-01-01' }));
  assert.throws(() => discountedFee(TEST_BASE_FEE_CENTS, testMember('2020-01-01'), '2026-12-01', r), /no value for R-04/);
});
