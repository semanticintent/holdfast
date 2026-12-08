// R-09 examples and edges. Member ids are TEST DATA ONLY.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Freeze } from '../members/index.ts';
import {
  FREEZE_WEEKS_PER_YEAR,
  checkFreezeRequest,
  freezeDaysRemaining,
  freezeWeeksRemaining,
  freezeWeeksUsed,
} from './index.ts';

const M = 'TEST-M-001';
const july3Weeks: Freeze = { memberId: M, start: '2026-07-01', end: '2026-07-21' };

test('R-09 allowance is 3 weeks', () => {
  assert.equal(FREEZE_WEEKS_PER_YEAR, 3);
});

test('R-09 example: 3 weeks frozen in July → no freeze left until 1 January', () => {
  assert.equal(freezeWeeksUsed([july3Weeks], 2026), 3);
  assert.equal(freezeWeeksRemaining([july3Weeks], 2026), 0);
  assert.deepEqual(checkFreezeRequest([july3Weeks], { memberId: M, start: '2026-12-31', end: '2026-12-31' }), {
    ok: false,
    reason: 'exceeds-allowance',
    year: 2026,
  });
  assert.equal(freezeWeeksRemaining([july3Weeks], 2027), 3);
  assert.deepEqual(checkFreezeRequest([july3Weeks], { memberId: M, start: '2027-01-01', end: '2027-01-07' }), { ok: true });
});

test('R-09 example: 4th week requested → refused', () => {
  assert.deepEqual(checkFreezeRequest([july3Weeks], { memberId: M, start: '2026-09-01', end: '2026-09-07' }), {
    ok: false,
    reason: 'exceeds-allowance',
    year: 2026,
  });
  const freshFourWeeks: Freeze = { memberId: M, start: '2026-03-01', end: '2026-03-28' };
  assert.equal(checkFreezeRequest([], freshFourWeeks).ok, false);
});

test('exactly reaching 3 weeks is allowed', () => {
  const twoWeeks: Freeze = { memberId: M, start: '2026-02-01', end: '2026-02-14' };
  assert.deepEqual(checkFreezeRequest([twoWeeks], { memberId: M, start: '2026-05-01', end: '2026-05-07' }), { ok: true });
  assert.equal(checkFreezeRequest([twoWeeks], { memberId: M, start: '2026-05-01', end: '2026-05-08' }).ok, false);
  assert.equal(freezeDaysRemaining([twoWeeks], 2026), 7);
  assert.equal(freezeWeeksRemaining([twoWeeks], 2026), 1);
});

test('a freeze across New Year counts in each calendar year', () => {
  const span: Freeze = { memberId: M, start: '2026-12-29', end: '2027-01-04' };
  assert.equal(freezeWeeksUsed([span], 2026), 3 / 7);
  assert.equal(freezeWeeksUsed([span], 2027), 4 / 7);
  // 3 weeks used in 2026 already: the 2026 part of a spanning request is refused.
  assert.deepEqual(checkFreezeRequest([july3Weeks], span), { ok: false, reason: 'exceeds-allowance', year: 2026 });
});

test('other members\' freezes are not counted', () => {
  const other: Freeze = { memberId: 'TEST-M-002', start: '2026-07-01', end: '2026-07-21' };
  assert.deepEqual(checkFreezeRequest([other], { memberId: M, start: '2026-08-01', end: '2026-08-21' }), { ok: true });
});

test('overlapping or invalid requests are refused', () => {
  assert.deepEqual(checkFreezeRequest([july3Weeks], { memberId: M, start: '2026-07-21', end: '2026-07-22' }), {
    ok: false,
    reason: 'overlaps-existing',
  });
  assert.deepEqual(checkFreezeRequest([], { memberId: M, start: '2026-07-10', end: '2026-07-09' }), {
    ok: false,
    reason: 'invalid-dates',
  });
  assert.deepEqual(checkFreezeRequest([], { memberId: M, start: '2026-02-30', end: '2026-03-02' }), {
    ok: false,
    reason: 'invalid-dates',
  });
});
