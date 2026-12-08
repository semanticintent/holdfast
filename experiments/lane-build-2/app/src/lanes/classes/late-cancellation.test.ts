import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isLateCancellation, lateCancellationFeeCents } from './late-cancellation.ts';
import { FEE_AT_EXACT_BOUNDARY } from './decisions.ts';
import { r12TermsOn } from './rules.ts';
import { DEFAULT_R12_ROWS_PATH } from './decisions.ts';
import { at, DAY } from './test-helpers.ts';

const terms = () => {
  const t = r12TermsOn(DEFAULT_R12_ROWS_PATH, DAY);
  assert.ok(t);
  return t;
};

test('R-12 example: 6:00 pm Spin cancelled at 3:05 pm -> $10 fee', () => {
  assert.equal(lateCancellationFeeCents(at('18:00'), at('15:05'), terms()), 1000);
});

test('R-12 example: 6:00 pm Spin cancelled at 1:00 pm -> no fee', () => {
  assert.equal(lateCancellationFeeCents(at('18:00'), at('13:00'), terms()), 0);
});

test('boundary: cancelled exactly 4 hours before start gets the one chosen result (FEE_AT_EXACT_BOUNDARY = no fee)', () => {
  assert.equal(FEE_AT_EXACT_BOUNDARY, false);
  assert.equal(isLateCancellation(at('18:00'), at('14:00'), 240), FEE_AT_EXACT_BOUNDARY);
  assert.equal(lateCancellationFeeCents(at('18:00'), at('14:00'), terms()), 0);
});

test('boundary: one second inside the window is late; one second outside is not', () => {
  assert.equal(isLateCancellation(at('18:00'), `${DAY}T14:00:01-05:00`, 240), true);
  assert.equal(isLateCancellation(at('18:00'), `${DAY}T13:59:59-05:00`, 240), false);
});

test('boundary uses real elapsed time across offsets', () => {
  // 18:00 -05:00 is 23:00Z; 19:00Z is exactly 4 hours before
  assert.equal(isLateCancellation(at('18:00'), `${DAY}T19:00:00Z`, 240), FEE_AT_EXACT_BOUNDARY);
});

test('cancelling at or after the start counts as late', () => {
  assert.equal(isLateCancellation(at('18:00'), at('18:00'), 240), true);
  assert.equal(isLateCancellation(at('18:00'), at('18:30'), 240), true);
});

test('times without an offset are refused', () => {
  assert.throws(() => isLateCancellation('2026-12-21T18:00:00', at('15:05'), 240));
});
