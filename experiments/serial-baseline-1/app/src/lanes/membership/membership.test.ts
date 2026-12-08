import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { memberReaderContractTests } from '../../contracts/members/conformance.ts';
import { createFixtureFeeProvider, createFailingFeeProvider } from '../../contracts/charges/fixtures.ts';
import type { ChargeItem } from '../../contracts/charges/index.ts';
import { renderSection } from '../../contracts/account-section/index.ts';
import { createMemberStore, createMembershipLane, createStandInPayments, computeMonthlyFee, DEFAULT_R04_FILE } from './index.ts';
import type { MembershipLane, StandInPayments } from './index.ts';
import { DISCOUNT_AT_EXACT_THRESHOLD } from './decisions.ts';

// All writes go to a temporary folder; shipped data/ is only read.
const root = mkdtempSync(join(tmpdir(), 'l01-'));
after(() => rmSync(root, { recursive: true, force: true }));
let n = 0;
const tempDir = () => mkdtempSync(join(root, `t${n++}-`));

// TEST DATA ONLY: a test plan with a round test fee.
const TEST_PLAN = 'TEST-PLAN';
const TEST_FEE = 10000;
const planFeesFile = join(root, 'plan-fees.json');
writeFileSync(planFeesFile, JSON.stringify({ plans: { [TEST_PLAN]: TEST_FEE } }));

function makeLane(opts: { rulesFile?: string } = {}): { lane: MembershipLane; payments: StandInPayments } {
  const payments = createStandInPayments();
  const lane = createMembershipLane({
    dataDir: tempDir(),
    payments,
    planFeesFile,
    rulesFile: opts.rulesFile ?? DEFAULT_R04_FILE,
    now: () => '2026-12-01T09:00:00.000Z',
  });
  return { lane, payments };
}

// Check: member store implements the C-03 read interface; C-03 contract tests pass against it.
memberReaderContractTests('L-01 member store', (members, freezes) => {
  const store = createMemberStore(tempDir());
  members.forEach((m) => store.addMember(m));
  freezes.forEach((f) => store.storeFreeze(f));
  return store;
});

test('R-04 example: member 21 months, froze 3 weeks in July → 10% off', () => {
  const { lane } = makeLane();
  lane.store.addMember({ memberId: 'TEST-M-21', plan: TEST_PLAN, continuousStart: '2025-03-01' });
  assert.equal(lane.requestFreeze({ memberId: 'TEST-M-21', startDate: '2026-07-01', endDate: '2026-07-21' }).stored, true);
  const fee = lane.monthlyFee('TEST-M-21', '2026-12');
  assert.equal(fee.loyaltyMonths, 21);
  assert.equal(fee.discountPercent, 10);
  assert.equal(fee.netCents, 9000);
});

test('R-04 example: member 11 months → full fee', () => {
  const { lane } = makeLane();
  lane.store.addMember({ memberId: 'TEST-M-11', plan: TEST_PLAN, continuousStart: '2026-01-01' });
  const fee = lane.monthlyFee('TEST-M-11', '2026-12');
  assert.equal(fee.loyaltyMonths, 11);
  assert.equal(fee.discountCents, 0);
  assert.equal(fee.netCents, TEST_FEE);
});

test('R-04 values come from data/rules/R-04.json via C-02; changing a row changes the fee with no code change', () => {
  const dir = tempDir();
  const rulesFile = join(dir, 'R-04.json');
  writeFileSync(rulesFile, readFileSync(DEFAULT_R04_FILE, 'utf8'));
  const { lane } = makeLane({ rulesFile });
  lane.store.addMember({ memberId: 'TEST-M-18', plan: TEST_PLAN, continuousStart: '2025-06-01' });
  assert.equal(lane.monthlyFee('TEST-M-18', '2026-12').netCents, 9000);

  const rows = JSON.parse(readFileSync(rulesFile, 'utf8')) as { valueName: string; value: number }[];
  rows.find((r) => r.valueName === 'discountPercent')!.value = 20;
  writeFileSync(rulesFile, JSON.stringify(rows));
  assert.equal(lane.monthlyFee('TEST-M-18', '2026-12').netCents, 8000);

  rows.find((r) => r.valueName === 'monthsThreshold')!.value = 24;
  writeFileSync(rulesFile, JSON.stringify(rows));
  assert.equal(lane.monthlyFee('TEST-M-18', '2026-12').netCents, TEST_FEE);
});

test('R-04 a later-dated row takes effect from its date', () => {
  const dir = tempDir();
  const rulesFile = join(dir, 'R-04.json');
  const rows = JSON.parse(readFileSync(DEFAULT_R04_FILE, 'utf8')) as object[];
  rows.push({ ruleKey: 'R-04', valueName: 'discountPercent', value: 15, effectiveFrom: '2027-01-01' });
  writeFileSync(rulesFile, JSON.stringify(rows));
  const { lane } = makeLane({ rulesFile });
  lane.store.addMember({ memberId: 'TEST-M-X', plan: TEST_PLAN, continuousStart: '2024-01-01' });
  assert.equal(lane.monthlyFee('TEST-M-X', '2026-12').discountCents, 1000);
  assert.equal(lane.monthlyFee('TEST-M-X', '2027-01').discountCents, 1500);
});

test(`boundary: exactly 12 consecutive months on the first day of the billing month → discount ${DISCOUNT_AT_EXACT_THRESHOLD ? 'applies' : 'does not apply'} (decisions.ts)`, () => {
  const { lane } = makeLane();
  lane.store.addMember({ memberId: 'TEST-M-12', plan: TEST_PLAN, continuousStart: '2025-12-01' });
  lane.store.addMember({ memberId: 'TEST-M-12m1d', plan: TEST_PLAN, continuousStart: '2025-12-02' });
  const exact = lane.monthlyFee('TEST-M-12', '2026-12');
  assert.equal(exact.loyaltyMonths, 12);
  assert.equal(exact.discountCents > 0, DISCOUNT_AT_EXACT_THRESHOLD);
  const dayShort = lane.monthlyFee('TEST-M-12m1d', '2026-12');
  assert.equal(dayShort.loyaltyMonths, 11);
  assert.equal(dayShort.discountCents, 0);
});

test('freeze counts toward the 12 months (decisions.ts); the "freeze pauses" option is one switch away', () => {
  const member = { memberId: 'TEST-M-F', plan: TEST_PLAN, continuousStart: '2025-12-01' };
  const freezes = [{ memberId: 'TEST-M-F', startDate: '2026-07-01', endDate: '2026-07-21' }];
  const terms = { discountPercent: 10, monthsThreshold: 12 };
  assert.equal(computeMonthlyFee(member, freezes, '2026-12', terms, TEST_FEE).discountCents, 1000);
  const paused = computeMonthlyFee(member, freezes, '2026-12', terms, TEST_FEE, false);
  assert.equal(paused.loyaltyMonths, 11);
  assert.equal(paused.discountCents, 0);
});

// TEST DATA ONLY
const fixtureItems: ChargeItem[] = [
  { memberId: 'TEST-M-C', billingMonth: '2026-12', kind: 'test-fee', amountCents: 1000, reference: 'TEST-A', chargedAt: '2026-12-03T15:05' },
  { memberId: 'TEST-M-C', billingMonth: '2026-12', kind: 'test-fee', amountCents: 250, reference: 'TEST-B', chargedAt: '2026-12-09T08:00' },
  { memberId: 'TEST-M-C', billingMonth: '2026-11', kind: 'test-fee', amountCents: 777, reference: 'TEST-C', chargedAt: '2026-11-09T08:00' },
];

function chargeLane() {
  const made = makeLane();
  made.lane.store.addMember({ memberId: 'TEST-M-C', plan: TEST_PLAN, continuousStart: '2020-01-01' });
  made.lane.registerFeeProvider(createFixtureFeeProvider(fixtureItems));
  return made;
}

test('monthly charge = discounted fee + every C-05 item for the month (fixture provider, no L-03 code)', async () => {
  const { lane, payments } = chargeLane();
  const preview = await lane.previewMonthlyCharge('TEST-M-C', '2026-12');
  assert.equal(preview.complete, true);
  assert.equal(preview.complete && preview.totalCents, 9000 + 1000 + 250);
  const run = await lane.runMonthlyCharge('TEST-M-C', '2026-12');
  assert.equal(run.status, 'charged');
  assert.equal(payments.received.length, 1);
  assert.equal(payments.received[0]!.amountCents, 10250);
  assert.deepEqual(payments.received[0]!.lines.map((l) => l.reference), ['MC-TEST-M-C-2026-12-FEE', 'TEST-A', 'TEST-B']);
});

test('Payments adapter: STAND-IN used (no real Payments system or API description available to this build)', async () => {
  const { lane, payments } = chargeLane();
  assert.equal(lane.payments.kind, 'stand-in');
  await lane.runMonthlyCharge('TEST-M-C', '2026-12');
  assert.equal(payments.received.length, 1);
});

test('a month already charged is not charged again', async () => {
  const { lane, payments } = chargeLane();
  await lane.runMonthlyCharge('TEST-M-C', '2026-12');
  const again = await lane.runMonthlyCharge('TEST-M-C', '2026-12');
  assert.equal(again.status, 'already-charged');
  assert.equal(payments.received.length, 1);
});

test('Payments failure leaves no partial charge and is shown at the front desk', async () => {
  const { lane, payments } = chargeLane();
  payments.failWith('card declined (test)');
  const run = await lane.runMonthlyCharge('TEST-M-C', '2026-12');
  assert.equal(run.status, 'failed');
  assert.equal(payments.received.length, 0);
  assert.deepEqual(lane.store.chargeRecords('TEST-M-C', '2026-12').map((r) => r.status), ['failed']);
  const html = renderSection(await lane.section('TEST-M-C', '2026-12'));
  assert.match(html, /FAILED, nothing was charged: Payments refused: card declined \(test\)/);

  payments.failWith('network down (test)', 'throw');
  assert.equal((await lane.runMonthlyCharge('TEST-M-C', '2026-12')).status, 'failed');
  assert.equal(lane.store.chargeRecords('TEST-M-C', '2026-12').filter((r) => r.status === 'charged').length, 0);

  payments.failWith(null);
  assert.equal((await lane.runMonthlyCharge('TEST-M-C', '2026-12')).status, 'charged');
  assert.equal(payments.received.length, 1);
});

test('a fee provider that cannot answer: nothing is sent to Payments', async () => {
  const { lane, payments } = chargeLane();
  lane.registerFeeProvider(createFailingFeeProvider());
  const run = await lane.runMonthlyCharge('TEST-M-C', '2026-12');
  assert.equal(run.status, 'failed');
  assert.equal(payments.received.length, 0);
  assert.match(renderSection(await lane.section('TEST-M-C', '2026-12')), /monthly charge total is not known/);
});

test('freeze request refused by C-04 is not stored', () => {
  const { lane } = makeLane();
  lane.store.addMember({ memberId: 'TEST-M-Z', plan: TEST_PLAN, continuousStart: '2024-01-01' });
  assert.equal(lane.requestFreeze({ memberId: 'TEST-M-Z', startDate: '2026-07-01', endDate: '2026-07-21' }).stored, true);
  const refused = lane.requestFreeze({ memberId: 'TEST-M-Z', startDate: '2026-09-01', endDate: '2026-09-07' });
  assert.equal(refused.stored, false);
  assert.equal(lane.store.getFreezes('TEST-M-Z').length, 1);
  assert.equal(lane.requestFreeze({ memberId: 'TEST-NOBODY', startDate: '2026-09-01', endDate: '2026-09-07' }).stored, false);
});

test('account section shows monthly fee, discount applied, fees charged this month and freeze weeks remaining', async () => {
  const { lane } = chargeLane();
  lane.requestFreeze({ memberId: 'TEST-M-C', startDate: '2026-03-02', endDate: '2026-03-08' });
  const html = renderSection(await lane.section('TEST-M-C', '2026-12'));
  assert.match(html, /data-section="membership"/);
  assert.match(html, /<dt>Monthly fee<\/dt><dd>\$90\.00<\/dd>/);
  assert.match(html, /<dt>Discount applied<\/dt><dd>10% loyalty discount, -\$10\.00/);
  assert.match(html, /Fees charged this month \(2026-12\)/);
  assert.match(html, /<td>TEST-A<\/td>/);
  assert.match(html, /<td>TEST-B<\/td>/);
  assert.doesNotMatch(html, /TEST-C/);
  assert.match(html, /\$102\.50/);
  assert.match(html, /<dt>Freeze weeks remaining in 2026<\/dt><dd>2 weeks of 3 weeks<\/dd>/);
});

test('account section for an unknown member says so', async () => {
  const { lane } = makeLane();
  assert.match(renderSection(await lane.section('TEST-NOBODY', '2026-12')), /not found/);
});
