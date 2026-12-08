import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FreezeRecord } from '../members/index.ts';
import { checkFreezeRequest, weeksRemaining, weeksUsed, frozenDaysInYear } from './index.ts';

// TEST DATA ONLY
const M = 'TEST-M-001';
const july3Weeks: FreezeRecord[] = [{ memberId: M, startDate: '2026-07-01', endDate: '2026-07-21' }];

test('R-09 example: 3 weeks frozen in July → no freeze left until 1 January', () => {
  assert.equal(weeksUsed(july3Weeks, 2026), 3);
  assert.equal(weeksRemaining(july3Weeks, 2026), 0);
  assert.deepEqual(checkFreezeRequest(july3Weeks, { memberId: M, startDate: '2026-12-31', endDate: '2026-12-31' }).fits, false);
  assert.equal(weeksRemaining(july3Weeks, 2027), 3);
  assert.deepEqual(checkFreezeRequest(july3Weeks, { memberId: M, startDate: '2027-01-01', endDate: '2027-01-07' }), { fits: true });
});

test('R-09 example: 4th week requested → refused', () => {
  const r = checkFreezeRequest(july3Weeks, { memberId: M, startDate: '2026-09-01', endDate: '2026-09-07' });
  assert.equal(r.fits, false);
});

test('a third week still fits after two', () => {
  const two: FreezeRecord[] = [{ memberId: M, startDate: '2026-03-01', endDate: '2026-03-14' }];
  assert.equal(weeksRemaining(two, 2026), 1);
  assert.deepEqual(checkFreezeRequest(two, { memberId: M, startDate: '2026-05-01', endDate: '2026-05-07' }), { fits: true });
  assert.equal(checkFreezeRequest(two, { memberId: M, startDate: '2026-05-01', endDate: '2026-05-08' }).fits, false);
});

test('a freeze across new year counts in each calendar year', () => {
  const f: FreezeRecord[] = [{ memberId: M, startDate: '2026-12-29', endDate: '2027-01-04' }];
  assert.equal(frozenDaysInYear(f, 2026), 3);
  assert.equal(frozenDaysInYear(f, 2027), 4);
});

test('other members, overlaps and reversed dates', () => {
  const other: FreezeRecord[] = [{ memberId: 'TEST-M-OTHER', startDate: '2026-01-01', endDate: '2026-01-21' }];
  assert.deepEqual(checkFreezeRequest(other, { memberId: M, startDate: '2026-02-01', endDate: '2026-02-07' }), { fits: true });
  assert.equal(checkFreezeRequest(july3Weeks, { memberId: M, startDate: '2026-07-21', endDate: '2026-07-21' }).fits, false);
  assert.equal(checkFreezeRequest([], { memberId: M, startDate: '2026-02-07', endDate: '2026-02-01' }).fits, false);
});
