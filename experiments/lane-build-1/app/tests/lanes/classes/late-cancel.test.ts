import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classFeesResultProblems } from '../../../src/contracts/class-fees/index.ts';
import { createClassFeeProvider, lateCancelFeeCents, lateCancelFees } from '../../../src/lanes/classes/index.ts';
import { fakeClasses, realR12Rows, testRows, unavailableClasses } from './classes-double.ts';

const SPIN_6PM = '2026-12-03T18:00:00-05:00';

// R-12 examples
test('R-12 example: 6:00 pm Spin cancelled at 3:05 pm costs $10', () => {
  assert.equal(lateCancelFeeCents(realR12Rows(), SPIN_6PM, '2026-12-03T15:05:00-05:00'), 1000);
});

test('R-12 example: 6:00 pm Spin cancelled at 1:00 pm costs nothing', () => {
  assert.equal(lateCancelFeeCents(realR12Rows(), SPIN_6PM, '2026-12-03T13:00:00-05:00'), 0);
});

// Check: amount and window are two R-12 rows read through C-02
test('rows file holds the amount and the window as two rows under R-12', () => {
  const raw = JSON.parse(
    readFileSync(new URL('../../../data/rule-table/R-12.rows.json', import.meta.url), 'utf8'),
  ) as { ruleKey: string; valueName: string }[];
  assert.equal(raw.length, 2);
  assert.ok(raw.every((r) => r.ruleKey === 'R-12'));
  assert.deepEqual(raw.map((r) => r.valueName).sort(), ['lateCancelFeeCents', 'lateCancelWindowHours']);
});

test('changing the amount row changes the fee with no code change', () => {
  assert.equal(lateCancelFeeCents(testRows(1500, 4), SPIN_6PM, '2026-12-03T15:05:00-05:00'), 1500);
});

test('changing the window row changes which cancellations are late', () => {
  // 1:00 pm is 5 hours before: no fee with a 4-hour window, fee with a 6-hour window.
  assert.equal(lateCancelFeeCents(testRows(1000, 4), SPIN_6PM, '2026-12-03T13:00:00-05:00'), 0);
  assert.equal(lateCancelFeeCents(testRows(1000, 6), SPIN_6PM, '2026-12-03T13:00:00-05:00'), 1000);
  // 3:05 pm is 2h55 before: late with 4 hours, not late with 2 hours.
  assert.equal(lateCancelFeeCents(testRows(1000, 2), SPIN_6PM, '2026-12-03T15:05:00-05:00'), 0);
});

test('a row with a later effective-from applies only from that date', () => {
  const rows = [...testRows(1000, 4, '2026-01-01'), ...testRows(1200, 4, '2026-12-10')];
  assert.equal(lateCancelFeeCents(rows, '2026-12-09T18:00:00Z', '2026-12-09T17:00:00Z'), 1000);
  assert.equal(lateCancelFeeCents(rows, '2026-12-10T18:00:00Z', '2026-12-10T17:00:00Z'), 1200);
});

// Check: cancellation exactly at the window boundary
test('cancelled exactly 4 hours before: no fee ("less than 4 hours")', () => {
  assert.equal(lateCancelFeeCents(realR12Rows(), SPIN_6PM, '2026-12-03T14:00:00-05:00'), 0);
});

test('cancelled 4 hours less one second before: fee', () => {
  assert.equal(lateCancelFeeCents(realR12Rows(), SPIN_6PM, '2026-12-03T14:00:01-05:00'), 1000);
});

test('cancelled at or after the class start: fee', () => {
  assert.equal(lateCancelFeeCents(realR12Rows(), SPIN_6PM, SPIN_6PM), 1000);
  assert.equal(lateCancelFeeCents(realR12Rows(), SPIN_6PM, '2026-12-03T18:10:00-05:00'), 1000);
});

test('window is measured in real time across offsets', () => {
  // 18:00-05:00 is 23:00Z; 19:30Z is 3.5 hours before.
  assert.equal(lateCancelFeeCents(realR12Rows(), SPIN_6PM, '2026-12-03T19:30:00Z'), 1000);
});

test('lateCancelFees keeps only late cancellations in the billing month', () => {
  const fees = lateCancelFees(
    realR12Rows(),
    [
      { bookingId: 'b1', className: 'Spin', classStartsAt: SPIN_6PM, cancelledAt: '2026-12-03T15:05:00-05:00' },
      { bookingId: 'b2', className: 'Spin', classStartsAt: SPIN_6PM, cancelledAt: '2026-12-03T13:00:00-05:00' },
      { bookingId: 'b3', className: 'Yoga', classStartsAt: '2026-12-05T07:00:00-05:00', cancelledAt: null },
      { bookingId: 'b4', className: 'Yoga', classStartsAt: '2026-11-30T07:00:00-05:00', cancelledAt: '2026-11-30T06:00:00-05:00' },
    ],
    '2026-12',
  );
  assert.deepEqual(fees, [
    { className: 'Spin', classStartsAt: SPIN_6PM, cancelledAt: '2026-12-03T15:05:00-05:00', amountCents: 1000 },
  ]);
});

// Check: provider output matches the C-05 type (contract test)
test('provider output passes the C-05 runtime check (fees, none, unavailable)', async () => {
  const withFees = await createClassFeeProvider({
    classes: fakeClasses([
      { bookingId: 'b1', className: 'Spin', classStartsAt: SPIN_6PM, cancelledAt: '2026-12-03T15:05:00-05:00' },
    ]),
    rows: realR12Rows(),
  }).classFeesFor('TEST-MEMBER-001', '2026-12');
  assert.deepEqual(classFeesResultProblems(withFees), []);
  assert.equal(withFees.ok, true);
  assert.equal(withFees.ok && withFees.fees.length, 1);

  const none = await createClassFeeProvider({ classes: fakeClasses([]), rows: realR12Rows() }).classFeesFor(
    'TEST-MEMBER-001',
    '2026-12',
  );
  assert.deepEqual(classFeesResultProblems(none), []);
  assert.deepEqual(none, { ok: true, memberId: 'TEST-MEMBER-001', billingMonth: '2026-12', fees: [] });

  const down = await createClassFeeProvider({ classes: unavailableClasses(), rows: realR12Rows() }).classFeesFor(
    'TEST-MEMBER-001',
    '2026-12',
  );
  assert.deepEqual(classFeesResultProblems(down), []);
});

test('provider asks the Classes adapter for the given member and month', async () => {
  const classes = fakeClasses([]);
  await createClassFeeProvider({ classes, rows: realR12Rows() }).classFeesFor('TEST-MEMBER-002', '2026-11');
  assert.deepEqual(classes.calls, ['TEST-MEMBER-002 2026-11']);
});

// Check: Classes adapter unavailable -> no fee charged
test('Classes unavailable: provider resolves ok:false with no fees, never rejects', async () => {
  const r = await createClassFeeProvider({ classes: unavailableClasses(), rows: realR12Rows() }).classFeesFor(
    'TEST-MEMBER-001',
    '2026-12',
  );
  assert.equal(r.ok, false);
  assert.ok(!('fees' in r));
  assert.match(r.ok ? '' : r.error, /Classes system unavailable/);
});

test('bad data from Classes or missing R-12 rows: ok:false, no fee charged', async () => {
  const bad = await createClassFeeProvider({
    classes: fakeClasses([{ bookingId: 'b1', className: 'Spin', classStartsAt: 'tonight', cancelledAt: '2026-12-03T15:05:00Z' }]),
    rows: realR12Rows(),
  }).classFeesFor('TEST-MEMBER-001', '2026-12');
  assert.equal(bad.ok, false);
  assert.deepEqual(classFeesResultProblems(bad), []);

  const noRows = await createClassFeeProvider({
    classes: fakeClasses([{ bookingId: 'b1', className: 'Spin', classStartsAt: SPIN_6PM, cancelledAt: '2026-12-03T15:05:00-05:00' }]),
    rows: [],
  }).classFeesFor('TEST-MEMBER-001', '2026-12');
  assert.equal(noRows.ok, false);
});
