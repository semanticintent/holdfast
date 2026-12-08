import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createFixtureMemberReader } from '../../contracts/members/fixtures.ts';
import { renderSection } from '../../contracts/account-section/index.ts';
import { createTrainingLane, packExpiry, PACK_EXPIRY_DAYS } from './index.ts';
import { SESSION_ON_EXPIRY_DATE_ACCEPTED } from './decisions.ts';

// All writes go to a temporary folder; shipped data/ is never touched.
const root = mkdtempSync(join(tmpdir(), 'l04-'));
after(() => rmSync(root, { recursive: true, force: true }));
let n = 0;

// TEST DATA ONLY: fixture members TEST-M-001 / TEST-M-002 from C-03.
function lane(today = '2026-12-08') {
  return createTrainingLane({ dataDir: mkdtempSync(join(root, `t${n++}-`)), members: createFixtureMemberReader(), today: () => today });
}

test('R-15 example: 5-pack bought 2 Nov 2026 → expires 31 Jan 2027', () => {
  assert.equal(packExpiry('2026-11-02'), '2027-01-31');
  const l = lane();
  assert.equal(l.recordPurchase({ packId: 'TEST-P1', memberId: 'TEST-M-001', sessions: 5, purchaseDate: '2026-11-02' }).recorded, true);
  assert.equal(l.packsFor('TEST-M-001', '2026-12-08')[0]!.expiryDate, '2027-01-31');
});

test('expiry length is a single named value in the lane (decisions.ts)', () => {
  assert.equal(PACK_EXPIRY_DAYS, 90);
  const here = fileURLToPath(new URL('.', import.meta.url));
  const files = readdirSync(here).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));
  const holding = files.filter((f) => /\b90\b/.test(readFileSync(join(here, f), 'utf8')));
  assert.deepEqual(holding, ['decisions.ts']);
});

test(`a session used on the expiry date is ${SESSION_ON_EXPIRY_DATE_ACCEPTED ? 'accepted' : 'refused'}; the day after is refused (decisions.ts)`, () => {
  const l = lane();
  l.recordPurchase({ packId: 'TEST-P1', memberId: 'TEST-M-001', sessions: 5, purchaseDate: '2026-11-02' });
  assert.equal(l.useSession('TEST-P1', '2027-01-31').accepted, SESSION_ON_EXPIRY_DATE_ACCEPTED);
  const after = l.useSession('TEST-P1', '2027-02-01');
  assert.equal(after.accepted, false);
});

test('sessions count down and run out', () => {
  const l = lane();
  l.recordPurchase({ packId: 'TEST-P2', memberId: 'TEST-M-001', sessions: 2, purchaseDate: '2026-12-01' });
  assert.deepEqual(l.useSession('TEST-P2', '2026-12-02'), { accepted: true, sessionsLeft: 1 });
  assert.deepEqual(l.useSession('TEST-P2', '2026-12-03'), { accepted: true, sessionsLeft: 0 });
  assert.equal(l.useSession('TEST-P2', '2026-12-04').accepted, false);
  assert.equal(l.useSession('TEST-NOPACK', '2026-12-04').accepted, false);
  assert.equal(l.recordPurchase({ packId: 'TEST-P3', memberId: 'TEST-NOBODY', sessions: 2, purchaseDate: '2026-12-01' }).recorded, false);
});

test('freeze does not move expiry (decisions.ts); the other option is one switch away', () => {
  const freezes = [{ memberId: 'TEST-M-001', startDate: '2026-12-01', endDate: '2026-12-07' }];
  assert.equal(packExpiry('2026-11-02', freezes), '2027-01-31');
  assert.equal(packExpiry('2026-11-02', freezes, true), '2027-02-07');
});

test('expired packs are shown as expired, not hidden', async () => {
  const l = lane('2026-12-08');
  l.recordPurchase({ packId: 'TEST-OLD', memberId: 'TEST-M-001', sessions: 10, purchaseDate: '2026-08-01' });
  l.recordPurchase({ packId: 'TEST-NEW', memberId: 'TEST-M-001', sessions: 5, purchaseDate: '2026-11-02' });
  const html = renderSection(await l.section('TEST-M-001', '2026-12'));
  assert.match(html, /TEST-OLD\)<\/td><td>2026-08-01<\/td><td>10 of 10<\/td><td>2026-10-30<\/td><td>Expired<\/td>/);
  assert.match(html, /TEST-NEW\)<\/td><td>2026-11-02<\/td><td>5 of 5<\/td><td>2027-01-31<\/td><td>Active<\/td>/);
});

test('account section lists each pack with sessions left and expiry date', async () => {
  const l = lane();
  l.recordPurchase({ packId: 'TEST-P1', memberId: 'TEST-M-001', sessions: 5, purchaseDate: '2026-11-02' });
  l.useSession('TEST-P1', '2026-11-10');
  const html = renderSection(await l.section('TEST-M-001', '2026-12'));
  assert.match(html, /data-section="training-packs"/);
  assert.match(html, /<th>Sessions left<\/th><th>Expiry date<\/th>/);
  assert.match(html, /<td>4 of 5<\/td><td>2027-01-31<\/td>/);
  assert.match(renderSection(await l.section('TEST-M-002', '2026-12')), /No training packs/);
});
