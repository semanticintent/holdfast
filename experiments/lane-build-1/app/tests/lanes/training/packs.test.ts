import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookSession, packStatus, sessionsLeft } from '../../../src/lanes/training/index.ts';
import { TEST_PACK_5_NOV } from './fixtures.ts';

test('sessions left is total minus used', () => {
  assert.equal(sessionsLeft(TEST_PACK_5_NOV), 3);
});

test('packStatus gives sessions left, expiry and expired flag', () => {
  assert.deepEqual(packStatus(TEST_PACK_5_NOV, '2026-12-08'), {
    pack: TEST_PACK_5_NOV, sessionsLeft: 3, expiryDate: '2027-01-31', expired: false,
  });
  assert.equal(packStatus(TEST_PACK_5_NOV, '2027-02-01').expired, true);
});

test('booking from a live pack uses one session and does not change the input', () => {
  const r = bookSession(TEST_PACK_5_NOV, '2026-12-10');
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.pack.sessionsUsed, 3);
    assert.equal(r.sessionsLeft, 2);
  }
  assert.equal(TEST_PACK_5_NOV.sessionsUsed, 2);
});

test('booking on the expiry date itself is allowed', () => {
  assert.equal(bookSession(TEST_PACK_5_NOV, '2027-01-31').ok, true);
});

// Check: sessions cannot be booked from an expired pack
test('sessions cannot be booked from an expired pack', () => {
  const r = bookSession(TEST_PACK_5_NOV, '2027-02-01');
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.reason, /expired on 2027-01-31/);
});

test('an expired pack with sessions left still refuses, across a year end', () => {
  const pack = { ...TEST_PACK_5_NOV, purchaseDate: '2026-12-31', sessionsUsed: 0 };
  assert.equal(bookSession(pack, '2027-03-31').ok, true);
  assert.equal(bookSession(pack, '2027-04-01').ok, false);
});

test('a used-up pack refuses', () => {
  const r = bookSession({ ...TEST_PACK_5_NOV, sessionsUsed: 5 }, '2026-12-10');
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.reason, /No sessions left/);
});

test('a session before the purchase date refuses', () => {
  assert.equal(bookSession(TEST_PACK_5_NOV, '2026-11-01').ok, false);
});

test('invalid packs and dates throw', () => {
  assert.throws(() => sessionsLeft({ ...TEST_PACK_5_NOV, sessionsUsed: 6 }));
  assert.throws(() => sessionsLeft({ ...TEST_PACK_5_NOV, sessionsTotal: 0 }));
  assert.throws(() => bookSession(TEST_PACK_5_NOV, '2026-13-01'));
});
