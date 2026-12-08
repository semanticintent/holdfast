import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFixtureMemberReader } from '../../contracts/members/fixtures.ts';
import type { FreezeRecord, MemberRecord } from '../../contracts/members/index.ts';
import { renderSection } from '../../contracts/account-section/index.ts';
import { createGuestLane, DEFAULT_GUEST_CONFIG_FILE, visitParts } from './index.ts';

// All writes go to a temporary folder; shipped config/ and data/ are only read.
const root = mkdtempSync(join(tmpdir(), 'l02-'));
after(() => rmSync(root, { recursive: true, force: true }));
let n = 0;
const tempDir = () => mkdtempSync(join(root, `t${n++}-`));

// TEST DATA ONLY. The eligible plan name is read from the shipped config, not hard-coded.
const shipped = JSON.parse(readFileSync(DEFAULT_GUEST_CONFIG_FILE, 'utf8')) as { eligiblePlans: string[]; passesPerMonth: number };
const FLEX = shipped.eligiblePlans[0]!;
const members: MemberRecord[] = [
  { memberId: 'TEST-G-FLEX', plan: FLEX, continuousStart: '2025-01-01' },
  { memberId: 'TEST-G-OTHER', plan: 'TEST-PLAN-NO-GUESTS', continuousStart: '2025-01-01' },
];
const freezes: FreezeRecord[] = [{ memberId: 'TEST-G-FLEX', startDate: '2026-12-19', endDate: '2026-12-25' }];

function lane(configFile = DEFAULT_GUEST_CONFIG_FILE) {
  return createGuestLane({ dataDir: tempDir(), members: createFixtureMemberReader(members, freezes), configFile });
}
const visit = (at: string, memberId = 'TEST-G-FLEX') => ({ memberId, at, guestName: 'TEST GUEST' });

test('shipped config holds R-07: 2 passes a month, Saturday and Sunday', () => {
  assert.equal(shipped.passesPerMonth, 2);
});

test('R-07 example: Saturday guest visit → pass used, 1 left', () => {
  const g = lane();
  const r = g.recordGuestVisit(visit('2026-12-05T10:00'));
  assert.equal(r.accepted, true);
  assert.equal(r.accepted && r.passesLeft, 1);
});

test('R-07 example: Tuesday guest visit → refused, day pass offered', () => {
  const g = lane();
  const r = g.recordGuestVisit(visit('2026-12-08T10:00'));
  assert.equal(r.accepted, false);
  assert.ok(!r.accepted && r.dayPassOffer && r.dayPassOffer.priceCents > 0);
  assert.equal(g.status('TEST-G-FLEX', '2026-12').used, 0);
});

test('third weekend guest visit in a month is refused', () => {
  const g = lane();
  assert.equal(g.recordGuestVisit(visit('2026-12-05T10:00')).accepted, true);
  assert.equal(g.recordGuestVisit(visit('2026-12-06T10:00')).accepted, true);
  const third = g.recordGuestVisit(visit('2026-12-12T10:00'));
  assert.equal(third.accepted, false);
  assert.ok(!third.accepted && third.dayPassOffer);
});

test('member on a plan other than Flex Monthly gets no guest passes (plan read through C-03)', () => {
  const g = lane();
  const r = g.recordGuestVisit(visit('2026-12-05T10:00', 'TEST-G-OTHER'));
  assert.equal(r.accepted, false);
  assert.equal(g.status('TEST-G-OTHER', '2026-12').remaining, 0);
  assert.equal(g.recordGuestVisit(visit('2026-12-05T10:00', 'TEST-NOBODY')).accepted, false);
});

test('midnight Friday→Saturday and Sunday→Monday land on the right side', () => {
  assert.equal(visitParts('2026-12-04T23:59').dayName, 'Friday');
  const g = lane();
  assert.equal(g.recordGuestVisit(visit('2026-12-04T23:59')).accepted, false);
  assert.equal(g.recordGuestVisit(visit('2026-12-05T00:00')).accepted, true);
  assert.equal(g.recordGuestVisit(visit('2026-12-06T23:59')).accepted, true);
  const h = lane();
  assert.equal(h.recordGuestVisit(visit('2026-12-07T00:00')).accepted, false);
});

test('passes reset at the start of each month: 31 Oct 23:59 (Sat) vs 1 Nov 00:00 (Sun)', () => {
  const g = lane();
  assert.equal(g.recordGuestVisit(visit('2026-10-24T12:00')).accepted, true);
  assert.equal(g.recordGuestVisit(visit('2026-10-31T23:59')).accepted, true);
  assert.equal(g.recordGuestVisit(visit('2026-10-31T23:59')).accepted, false);
  const nov = g.recordGuestVisit(visit('2026-11-01T00:00'));
  assert.equal(nov.accepted, true);
  assert.equal(nov.accepted && nov.passesLeft, 1);
  assert.equal(g.status('TEST-G-FLEX', '2026-10').remaining, 0);
});

test('a guest visit on a day the member is frozen is refused (decisions.ts)', () => {
  const g = lane();
  assert.equal(g.recordGuestVisit(visit('2026-12-19T10:00')).accepted, false);
  assert.equal(g.recordGuestVisit(visit('2026-12-26T10:00')).accepted, true);
});

test('passes per month, eligible plan and allowed days come from config; changing them changes behaviour', () => {
  const cfg = join(tempDir(), 'guest-passes.json');
  writeFileSync(cfg, JSON.stringify({ passesPerMonth: 3, eligiblePlans: ['TEST-PLAN-NO-GUESTS'], allowedDays: ['Tuesday'], dayPassPriceCents: 1 }));
  const g = lane(cfg);
  assert.equal(g.recordGuestVisit(visit('2026-12-05T10:00', 'TEST-G-OTHER')).accepted, false); // Saturday no longer allowed
  for (const d of ['01', '08', '15']) assert.equal(g.recordGuestVisit(visit(`2026-12-${d}T10:00`, 'TEST-G-OTHER')).accepted, true);
  assert.equal(g.recordGuestVisit(visit('2026-12-22T10:00', 'TEST-G-OTHER')).accepted, false); // 4th
  assert.equal(g.recordGuestVisit(visit('2026-12-08T10:00')).accepted, false); // FLEX no longer eligible
});

test('account section shows guest passes remaining this month', async () => {
  const g = lane();
  g.recordGuestVisit(visit('2026-12-05T10:00'));
  const html = renderSection(await g.section('TEST-G-FLEX', '2026-12'));
  assert.match(html, /data-section="guest-passes"/);
  assert.match(html, /<dt>Guest passes remaining this month<\/dt><dd>1 of 2<\/dd>/);
  assert.match(renderSection(await g.section('TEST-G-FLEX', '2027-01')), /<dd>2 of 2<\/dd>/);
  assert.match(renderSection(await g.section('TEST-G-OTHER', '2026-12')), /<dd>0<\/dd>.*includes no guest passes/);
});
