import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { PACK_EXPIRY_DAYS, FREEZE_EXPIRY_POLICY, packExpiryDate, isExpiredOn } from '../../../src/lanes/training/index.ts';

// R-15 example
test('R-15 example: 5-pack bought 2 Nov 2026 expires 31 Jan 2027', () => {
  assert.equal(packExpiryDate('2026-11-02'), '2027-01-31');
});

test('R-15: expiry is 90 days after purchase', () => {
  assert.equal(PACK_EXPIRY_DAYS, 90);
});

// Check: expiry across a month end and a year end
test('expiry across month ends: bought 31 Jan 2026 expires 1 May 2026', () => {
  assert.equal(packExpiryDate('2026-01-31'), '2026-05-01');
});

test('expiry landing on a short month end: bought 30 Nov 2026 expires 28 Feb 2027', () => {
  assert.equal(packExpiryDate('2026-11-30'), '2027-02-28');
});

test('expiry across a year end: bought 31 Dec 2026 expires 31 Mar 2027', () => {
  assert.equal(packExpiryDate('2026-12-31'), '2027-03-31');
});

test('expiry landing on 1 January: bought 3 Oct 2026 expires 1 Jan 2027', () => {
  assert.equal(packExpiryDate('2026-10-03'), '2027-01-01');
});

test('expiry across a leap February: bought 1 Jan 2028 expires 31 Mar 2028', () => {
  assert.equal(packExpiryDate('2028-01-01'), '2028-03-31');
});

test('malformed purchase date throws', () => {
  assert.throws(() => packExpiryDate('2026-02-30'));
  assert.throws(() => packExpiryDate('2 Nov 2026'));
});

test('expiry date is the last usable day; expired from the next day', () => {
  assert.equal(isExpiredOn('2027-01-31', '2027-01-31'), false);
  assert.equal(isExpiredOn('2027-01-31', '2027-02-01'), true);
  assert.equal(isExpiredOn('2027-01-31', '2026-12-08'), false);
});

// R-15 open question: does a freeze move the expiry date? Current answer: expiry stays.
test('R-15 open option "expiry stays the same" is the current answer: a freeze does not move expiry', () => {
  assert.equal(FREEZE_EXPIRY_POLICY, 'expiry-stays');
  assert.equal(packExpiryDate('2026-11-02', [{ startDate: '2026-12-07', weeks: 2 }]), '2027-01-31');
});

test('R-15 open option "expiry moves later by the freeze length" is ready in the same function', () => {
  assert.equal(packExpiryDate('2026-11-02', [{ startDate: '2026-12-07', weeks: 2 }], 'moves-by-freeze'), '2027-02-14');
  // a freeze before purchase does not move it
  assert.equal(packExpiryDate('2026-11-02', [{ startDate: '2026-07-06', weeks: 3 }], 'moves-by-freeze'), '2027-01-31');
  // a freeze starting after the original expiry but inside the extended one still counts
  assert.equal(
    packExpiryDate('2026-11-02', [{ startDate: '2027-02-10', weeks: 1 }, { startDate: '2027-01-25', weeks: 3 }], 'moves-by-freeze'),
    '2027-02-28',
  );
});

// Check: expiry calculation sits in one function so the R-15 answer changes one place
test('expiry calculation sits in one place: only expiry.ts holds the 90 days and date-adding', () => {
  const dir = fileURLToPath(new URL('../../../src/lanes/training/', import.meta.url));
  const others = readdirSync(dir).filter((f) => f.endsWith('.ts') && f !== 'expiry.ts');
  for (const f of others) {
    const src = readFileSync(join(dir, f), 'utf8');
    assert.ok(!/\b90\b/.test(src), `${f} must not hold the R-15 day count`);
    assert.ok(!/86_?400_?000|setUTCDate|setDate\(/.test(src), `${f} must not do its own date maths`);
  }
  const expirySrc = readFileSync(join(dir, 'expiry.ts'), 'utf8');
  assert.equal((expirySrc.match(/export function packExpiryDate/g) ?? []).length, 1);
  assert.equal((expirySrc.match(/=\s*90\b/g) ?? []).length, 1);
});
