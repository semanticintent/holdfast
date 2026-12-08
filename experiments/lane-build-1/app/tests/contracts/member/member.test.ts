import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FREEZE_WEEKS_PER_CALENDAR_YEAR,
  checkFreezeRequest,
  freezeEndDate,
  freezeWeekStarts,
  freezeWeeksRemaining,
  freezeWeeksUsed,
} from '../../../src/contracts/member/index.ts';
import {
  TEST_MEMBER_FREEZE_ACROSS_NEW_YEAR,
  TEST_MEMBER_FROZE_2_WEEKS,
  TEST_MEMBER_FROZE_3_WEEKS_JULY,
  TEST_MEMBER_NO_FREEZE,
} from '../../fixtures/member/members.ts';

test('R-09 allowance is 3 weeks per calendar year', () => {
  assert.equal(FREEZE_WEEKS_PER_CALENDAR_YEAR, 3);
  assert.equal(freezeWeeksRemaining(TEST_MEMBER_NO_FREEZE, 2026), 3);
});

// R-09 example: "3 weeks frozen in July → no freeze left until 1 January"
test('R-09 example 1: 3 weeks frozen in July leaves no freeze for the rest of the year', () => {
  const m = TEST_MEMBER_FROZE_3_WEEKS_JULY;
  assert.equal(freezeWeeksUsed(m, 2026), 3);
  assert.equal(freezeWeeksRemaining(m, 2026), 0);
  assert.equal(checkFreezeRequest(m, { startDate: '2026-08-03', weeks: 1 }).allowed, false);
  assert.equal(checkFreezeRequest(m, { startDate: '2026-12-31', weeks: 1 }).allowed, false);
});

test('R-09 example 1: freeze is available again from 1 January', () => {
  const m = TEST_MEMBER_FROZE_3_WEEKS_JULY;
  assert.equal(freezeWeeksRemaining(m, 2027), 3);
  assert.deepEqual(checkFreezeRequest(m, { startDate: '2027-01-01', weeks: 1 }), { allowed: true });
  assert.deepEqual(checkFreezeRequest(m, { startDate: '2027-01-01', weeks: 3 }), { allowed: true });
});

// R-09 example: "4th week requested → refused"
test('R-09 example 2: a 4th week requested in the same year is refused', () => {
  const d = checkFreezeRequest(TEST_MEMBER_FROZE_3_WEEKS_JULY, { startDate: '2026-10-05', weeks: 1 });
  assert.equal(d.allowed, false);
  if (!d.allowed) {
    assert.equal(d.year, 2026);
    assert.equal(d.remaining, 0);
    assert.match(d.reason, /refused/i);
  }
});

test('R-09 example 2: 4 weeks in one request is refused', () => {
  assert.equal(checkFreezeRequest(TEST_MEMBER_NO_FREEZE, { startDate: '2026-03-02', weeks: 4 }).allowed, false);
});

test('R-09 example 2: 2 used + 2 requested is refused whole; 2 used + 1 requested is allowed', () => {
  const m = TEST_MEMBER_FROZE_2_WEEKS;
  assert.equal(freezeWeeksRemaining(m, 2026), 1);
  const refused = checkFreezeRequest(m, { startDate: '2026-11-02', weeks: 2 });
  assert.equal(refused.allowed, false);
  if (!refused.allowed) assert.equal(refused.remaining, 1);
  assert.deepEqual(checkFreezeRequest(m, { startDate: '2026-11-02', weeks: 1 }), { allowed: true });
});

test('a freeze week counts toward the year it starts in', () => {
  const m = TEST_MEMBER_FREEZE_ACROSS_NEW_YEAR; // weeks start 2025-12-22, 2025-12-29, 2026-01-05
  assert.equal(freezeWeeksUsed(m, 2025), 2);
  assert.equal(freezeWeeksUsed(m, 2026), 1);
  assert.equal(freezeWeeksRemaining(m, 2026), 2);
});

test('a request spanning new year is checked against each year', () => {
  // 2 weeks used in 2026 → 1 left in 2026; request weeks start 2026-12-21, 2026-12-28, 2027-01-04
  const d = checkFreezeRequest(TEST_MEMBER_FROZE_2_WEEKS, { startDate: '2026-12-21', weeks: 3 });
  assert.equal(d.allowed, false);
  if (!d.allowed) assert.equal(d.year, 2026);
  // 1 week in 2026 + 1 week in 2027 fits
  assert.deepEqual(checkFreezeRequest(TEST_MEMBER_FROZE_2_WEEKS, { startDate: '2026-12-28', weeks: 2 }), { allowed: true });
});

test('freezeWeekStarts and freezeEndDate give dated weeks', () => {
  assert.deepEqual(freezeWeekStarts({ startDate: '2026-07-06', weeks: 3 }), ['2026-07-06', '2026-07-13', '2026-07-20']);
  assert.equal(freezeEndDate({ startDate: '2026-07-06', weeks: 3 }), '2026-07-26');
  assert.equal(freezeEndDate({ startDate: '2026-12-28', weeks: 1 }), '2027-01-03');
});

test('malformed input throws', () => {
  assert.throws(() => checkFreezeRequest(TEST_MEMBER_NO_FREEZE, { startDate: '2026-02-30', weeks: 1 }));
  assert.throws(() => checkFreezeRequest(TEST_MEMBER_NO_FREEZE, { startDate: '2026-02-02', weeks: 0 }));
  assert.throws(() => checkFreezeRequest(TEST_MEMBER_NO_FREEZE, { startDate: '2026-02-02', weeks: 1.5 }));
});

test('functions do not change the member record', () => {
  const before = JSON.stringify(TEST_MEMBER_FROZE_2_WEEKS);
  checkFreezeRequest(TEST_MEMBER_FROZE_2_WEEKS, { startDate: '2026-11-02', weeks: 1 });
  assert.equal(JSON.stringify(TEST_MEMBER_FROZE_2_WEEKS), before);
});
