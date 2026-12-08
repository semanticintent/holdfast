import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runMemberReaderContractTests } from '../../contracts/members/conformance.ts';
import { TEST_FREEZES, TEST_MEMBERS, TEST_PLAN_A } from '../../contracts/members/fixtures.ts';
import { fixtureChargeProvider, unavailableChargeProvider, TEST_CHARGE_ITEMS } from '../../contracts/charges/fixtures.ts';
import { readRuleRows } from '../../contracts/rule-table/index.ts';
import type { Member } from '../../contracts/members/index.ts';
import {
  MembershipStore,
  requestFreeze,
  monthlyFee,
  loyaltyMonths,
  buildMonthlyCharge,
  runMonthlyCharge,
  createMembershipSection,
  formatFreezeDays,
  DEFAULT_R04_PATH,
  DEFAULT_PLAN_FEES_PATH,
  DEFAULT_MEMBERSHIP_DATA_DIR,
  membershipChoices,
} from './index.ts';
import { completedMonths } from './dates.ts';
import { makeTestEnv, TEST_FEE_A_CENTS } from './test-env.ts';

const member = (memberId: string, continuousStart: string, plan = TEST_PLAN_A): Member => ({ memberId, plan, continuousStart });

// ---- Check: member store implements the C-03 read interface; C-03 contract tests pass against it ----
runMemberReaderContractTests('L-01 MembershipStore', async ({ members, freezes }) => {
  const store = new MembershipStore(mkdtempSync(join(tmpdir(), 'l01-c03-')));
  for (const m of members) await store.putMember(m);
  for (const f of freezes) await store.addFreeze(f);
  return store;
});

test('store: data persists across store instances on the same folder', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'l01-persist-'));
  const a = new MembershipStore(dir);
  for (const m of TEST_MEMBERS) await a.putMember(m);
  for (const f of TEST_FREEZES) await a.addFreeze(f);
  const b = new MembershipStore(dir);
  assert.deepEqual(await b.getMember('TEST-M-002'), TEST_MEMBERS[1]);
  assert.equal((await b.getFreezes('TEST-M-001')).length, 2);
});

test('store: the shipped data/membership files are empty JSON arrays (no invented business data)', () => {
  for (const f of ['members.json', 'freezes.json', 'monthly-charges.json']) {
    assert.deepEqual(JSON.parse(readFileSync(join(DEFAULT_MEMBERSHIP_DATA_DIR, f), 'utf8')), []);
  }
  assert.deepEqual(readRuleRows(DEFAULT_PLAN_FEES_PATH), []);
});

// ---- R-04 examples ----
test('R-04 example: member 21 months, froze 3 weeks in July → 10% off', async () => {
  const m = member('TEST-M-R04-21', '2025-03-01');
  const freezes = [{ memberId: m.memberId, start: '2026-07-01', end: '2026-07-21' }];
  const env = await makeTestEnv({ members: [m], freezes });
  const fee = monthlyFee(m, freezes, '2026-12', env.deps.paths);
  assert.equal(fee.loyaltyMonths, 21);
  assert.equal(fee.discountApplied, true);
  assert.equal(fee.discountPercent, 10);
  assert.equal(fee.feeCents, TEST_FEE_A_CENTS - TEST_FEE_A_CENTS / 10);
});

test('R-04 example: member 11 months → full fee', async () => {
  const m = member('TEST-M-R04-11', '2026-01-01');
  const env = await makeTestEnv({ members: [m] });
  const fee = monthlyFee(m, [], '2026-12', env.deps.paths);
  assert.equal(fee.loyaltyMonths, 11);
  assert.equal(fee.discountApplied, false);
  assert.equal(fee.feeCents, TEST_FEE_A_CENTS);
});

test('R-04 open question choice: a freeze counts toward the 12 months (kept in choices.ts)', async () => {
  assert.equal(membershipChoices.FREEZE_COUNTS_TOWARD_LOYALTY, true);
  // 12 months exactly, 3 of them weeks frozen: still discounted because freezes count.
  const m = member('TEST-M-R04-FRZ', '2025-12-01');
  const freezes = [{ memberId: m.memberId, start: '2026-07-01', end: '2026-07-21' }];
  const env = await makeTestEnv({ members: [m], freezes });
  assert.equal(monthlyFee(m, freezes, '2026-12', env.deps.paths).discountApplied, true);
});

test('R-04 alternative ready: if a freeze pauses the count, frozen days push the start forward', () => {
  const m = member('TEST-M-PAUSE', '2025-12-01');
  const freezes = [{ memberId: m.memberId, start: '2026-07-01', end: '2026-07-21' }];
  assert.equal(loyaltyMonths(m, freezes, '2026-12-01', true), 12);
  assert.equal(loyaltyMonths(m, freezes, '2026-12-01', false), 11);
  assert.equal(loyaltyMonths(m, [], '2026-12-01', false), 12);
});

// ---- Check: percent and threshold read from data/rules/R-04.json through the C-02 loader ----
test('R-04 rows: the shipped file holds 10% and 12 months as C-02 rows', () => {
  const rows = readRuleRows(DEFAULT_R04_PATH);
  assert.deepEqual(rows.map((r) => [r.ruleKey, r.valueName, r.value]).sort(), [
    ['R-04', 'discountPercent', 10],
    ['R-04', 'thresholdMonths', 12],
  ]);
});

test('R-04 rows: changing a row changes the fee with no code change', async () => {
  const m = member('TEST-M-ROWS', '2025-03-01');
  const env = await makeTestEnv({ members: [m] });
  assert.equal(monthlyFee(m, [], '2026-12', env.deps.paths).feeCents, 4500);
  const rows = JSON.parse(readFileSync(env.r04Path, 'utf8')) as Array<{ valueName: string; value: number }>;
  for (const r of rows) if (r.valueName === 'discountPercent') r.value = 20;
  writeFileSync(env.r04Path, JSON.stringify(rows));
  assert.equal(monthlyFee(m, [], '2026-12', env.deps.paths).feeCents, 4000);
  for (const r of rows) if (r.valueName === 'thresholdMonths') r.value = 24;
  writeFileSync(env.r04Path, JSON.stringify(rows));
  assert.equal(monthlyFee(m, [], '2026-12', env.deps.paths).feeCents, TEST_FEE_A_CENTS);
});

test('R-04 rows: a new row takes effect from its effectiveFrom date', async () => {
  const m = member('TEST-M-ROWS2', '2025-03-01');
  const env = await makeTestEnv({ members: [m] });
  const rows = JSON.parse(readFileSync(env.r04Path, 'utf8')) as unknown[];
  rows.push({ ruleKey: 'R-04', valueName: 'discountPercent', value: 15, effectiveFrom: '2027-02-01' });
  writeFileSync(env.r04Path, JSON.stringify(rows));
  assert.equal(monthlyFee(m, [], '2027-01', env.deps.paths).feeCents, 4500);
  assert.equal(monthlyFee(m, [], '2027-02', env.deps.paths).feeCents, 4250);
});

test('plan fee: a plan with no base fee row is an error, never a guessed fee', async () => {
  const m = member('TEST-M-NOPLAN', '2025-03-01', 'TEST-PLAN-NONE');
  const env = await makeTestEnv({ members: [m] });
  assert.throws(() => monthlyFee(m, [], '2026-12', env.deps.paths), /no base monthly fee for plan "TEST-PLAN-NONE"/);
});

// ---- Check: exactly 12 months on the first day of the billing month (boundary), kept in one place ----
test('R-04 boundary: exactly 12 consecutive months on the 1st of the billing month gets the discount (choices.ts)', async () => {
  assert.equal(membershipChoices.DISCOUNT_AT_EXACT_THRESHOLD, true);
  assert.equal(membershipChoices.countingDate('2026-12'), '2026-12-01');
  const exact = member('TEST-M-EXACT', '2025-12-01');
  const dayShort = member('TEST-M-SHORT', '2025-12-02');
  const env = await makeTestEnv({ members: [exact, dayShort] });
  const a = monthlyFee(exact, [], '2026-12', env.deps.paths);
  assert.equal(a.loyaltyMonths, 12);
  assert.equal(a.discountApplied, membershipChoices.DISCOUNT_AT_EXACT_THRESHOLD);
  const b = monthlyFee(dayShort, [], '2026-12', env.deps.paths);
  assert.equal(b.loyaltyMonths, 11);
  assert.equal(b.discountApplied, false);
});

test('completedMonths counts whole calendar months', () => {
  assert.equal(completedMonths('2025-12-01', '2026-12-01'), 12);
  assert.equal(completedMonths('2025-12-02', '2026-12-01'), 11);
  assert.equal(completedMonths('2025-01-31', '2025-02-28'), 0);
  assert.equal(completedMonths('2026-12-05', '2026-12-01'), 0);
});

// ---- Check: monthly charge = discounted fee + every C-05 item for the month (fixture provider, no L-03 code) ----
test('monthly charge equals the discounted fee plus every C-05 item for the month', async () => {
  const env = await makeTestEnv({ members: TEST_MEMBERS, feeProviders: [fixtureChargeProvider()] });
  const charge = await buildMonthlyCharge(env.deps, 'TEST-M-001', '2026-12');
  assert.ok(charge);
  assert.equal(charge.fee.feeCents, 4500); // TEST-M-001 started 2025-03-01: 21 months, 10% off
  const extras = TEST_CHARGE_ITEMS.filter((i) => i.memberId === 'TEST-M-001' && i.billingMonth === '2026-12');
  assert.equal(extras.length, 2);
  assert.equal(charge.totalCents, 4500 + extras.reduce((s, i) => s + i.amountCents, 0));
  assert.deepEqual(charge.items.slice(1).map((i) => i.reference), extras.map((i) => i.reference));
  assert.equal(charge.items[0]?.kind, 'monthly-fee');
});

test('monthly charge with no extra fees is the discounted fee alone; items from two providers are all added', async () => {
  const env = await makeTestEnv({ members: TEST_MEMBERS, feeProviders: [] });
  assert.equal((await buildMonthlyCharge(env.deps, 'TEST-M-003', '2026-12'))?.totalCents, TEST_FEE_A_CENTS);
  const env2 = await makeTestEnv({ members: TEST_MEMBERS, feeProviders: [fixtureChargeProvider(), fixtureChargeProvider([
    { memberId: 'TEST-M-003', billingMonth: '2026-12', kind: 'late-cancellation-fee', amountCents: 7, reference: 'TEST-X', chargedAt: '2026-12-02' },
  ])] });
  assert.equal((await buildMonthlyCharge(env2.deps, 'TEST-M-003', '2026-12'))?.totalCents, TEST_FEE_A_CENTS + 7);
});

test('monthly charge refuses a provider item for another member (nothing charged)', async () => {
  const bad = { chargesFor: async () => [{ ...TEST_CHARGE_ITEMS[3]! }] }; // TEST-M-002's item
  const env = await makeTestEnv({ members: TEST_MEMBERS, feeProviders: [bad] });
  const r = await runMonthlyCharge(env.deps, 'TEST-M-001', '2026-12');
  assert.equal(r.status, 'failed');
  assert.equal(env.payments.accepted.size, 0);
});

// ---- Check: Payments adapter (real or stand-in, and which was used) ----
test('Payments adapter: STAND-IN used — the real Payments system is unavailable (no API description, no network)', async () => {
  const env = await makeTestEnv({ members: TEST_MEMBERS, feeProviders: [fixtureChargeProvider()] });
  assert.equal(env.payments.kind, 'stand-in');
  const r = await runMonthlyCharge(env.deps, 'TEST-M-001', '2026-12');
  assert.equal(r.status, 'charged');
  if (r.status !== 'charged') return;
  assert.equal(r.record.payments, 'stand-in');
  assert.equal(r.record.totalCents, 4500 + 123 + 456);
  const sent = env.payments.accepted.get('TEST-M-001:2026-12');
  assert.equal(sent?.totalCents, 5079);
  assert.equal(sent?.items.length, 3);
});

test('monthly charge is not charged twice for the same month, and not before the month starts', async () => {
  const env = await makeTestEnv({ members: TEST_MEMBERS });
  assert.equal((await runMonthlyCharge(env.deps, 'TEST-M-001', '2026-12')).status, 'charged');
  assert.equal((await runMonthlyCharge(env.deps, 'TEST-M-001', '2026-12')).status, 'already-charged');
  assert.equal((await runMonthlyCharge(env.deps, 'TEST-M-001', '2027-01')).status, 'not-due');
  assert.equal((await runMonthlyCharge(env.deps, 'TEST-M-UNKNOWN', '2026-12')).status, 'unknown-member');
  assert.equal(env.payments.accepted.size, 1);
});

// ---- Check: Payments failure leaves no partial charge and is shown at the front desk ----
test('Payments failure leaves no partial charge and is shown at the front desk', async () => {
  const env = await makeTestEnv({ members: TEST_MEMBERS, feeProviders: [fixtureChargeProvider()] });
  env.payments.failWith('TEST: card declined');
  const r = await runMonthlyCharge(env.deps, 'TEST-M-001', '2026-12');
  assert.equal(r.status, 'failed');
  assert.equal(env.payments.accepted.size, 0);
  const rec = await env.store.getMonthlyCharge('TEST-M-001', '2026-12');
  assert.equal(rec?.status, 'failed');
  assert.ok(rec && !('items' in rec), 'a failed charge records no items');

  const html = (await createMembershipSection(env.deps)('TEST-M-001', '2026-12')).bodyHtml;
  assert.match(html, /notice-warning/);
  assert.match(html, /Monthly charge failed on 2026-12-08 \(Payments\): TEST: card declined\. Nothing was charged\./);
  assert.match(html, /Not charged yet/);

  env.payments.failWith(undefined); // retry succeeds and replaces the failure
  assert.equal((await runMonthlyCharge(env.deps, 'TEST-M-001', '2026-12')).status, 'charged');
  assert.equal((await env.store.getMonthlyCharge('TEST-M-001', '2026-12'))?.status, 'charged');
  assert.doesNotMatch((await createMembershipSection(env.deps)('TEST-M-001', '2026-12')).bodyHtml, /notice-warning/);
});

test('a fee provider that cannot be read: nothing is sent to Payments and the front desk is told', async () => {
  const env = await makeTestEnv({ members: TEST_MEMBERS, feeProviders: [unavailableChargeProvider()] });
  const r = await runMonthlyCharge(env.deps, 'TEST-M-001', '2026-12');
  assert.equal(r.status, 'failed');
  assert.equal(env.payments.accepted.size, 0);
  const html = (await createMembershipSection(env.deps)('TEST-M-001', '2026-12')).bodyHtml;
  assert.match(html, /\(another system\)/);
  assert.match(html, /notice-missing/);
  assert.match(html, /\$45\.00/); // the fee alone is still shown
});

test('a Payments adapter that throws a non-Payments error is still a recorded failure with no charge', async () => {
  const env = await makeTestEnv({ members: TEST_MEMBERS });
  const broken = { kind: 'stand-in' as const, submitCharge: async () => { throw new Error('socket hang up'); } };
  const r = await runMonthlyCharge({ ...env.deps, payments: broken }, 'TEST-M-001', '2026-12');
  assert.equal(r.status, 'failed');
  if (r.status === 'failed') assert.match(r.record.reason, /Payments could not be reached: socket hang up/);
});

// ---- Check: freeze request refused by C-04 is not stored (R-09 examples) ----
test('R-09 example: 4th week requested → refused and not stored', async () => {
  const m = member('TEST-M-FRZ4', '2025-03-01');
  const env = await makeTestEnv({ members: [m] });
  assert.equal((await requestFreeze(env.store, { memberId: m.memberId, start: '2026-07-01', end: '2026-07-21' })).ok, true);
  const before = await env.store.getFreezes(m.memberId);
  const r = await requestFreeze(env.store, { memberId: m.memberId, start: '2026-08-01', end: '2026-08-07' });
  assert.deepEqual(r, { ok: false, reason: 'exceeds-allowance', year: 2026 });
  assert.deepEqual(await env.store.getFreezes(m.memberId), before);
});

test('R-09 example: 3 weeks frozen in July → no freeze left until 1 January', async () => {
  const m = member('TEST-M-FRZJ', '2025-03-01');
  const env = await makeTestEnv({ members: [m] });
  await requestFreeze(env.store, { memberId: m.memberId, start: '2026-07-01', end: '2026-07-21' });
  assert.equal((await requestFreeze(env.store, { memberId: m.memberId, start: '2026-12-31', end: '2026-12-31' })).ok, false);
  assert.equal((await requestFreeze(env.store, { memberId: m.memberId, start: '2027-01-01', end: '2027-01-07' })).ok, true);
  assert.equal((await env.store.getFreezes(m.memberId)).length, 2);
});

test('freeze requests refused for overlap, bad dates or an unknown member are not stored', async () => {
  const m = member('TEST-M-FRZX', '2025-03-01');
  const env = await makeTestEnv({ members: [m], freezes: [{ memberId: m.memberId, start: '2026-03-01', end: '2026-03-07' }] });
  assert.equal((await requestFreeze(env.store, { memberId: m.memberId, start: '2026-03-05', end: '2026-03-06' })).ok, false);
  assert.equal((await requestFreeze(env.store, { memberId: m.memberId, start: '2026-05-10', end: '2026-05-01' })).ok, false);
  assert.deepEqual(await requestFreeze(env.store, { memberId: 'TEST-M-NOBODY', start: '2026-05-01', end: '2026-05-02' }), { ok: false, reason: 'unknown-member' });
  assert.equal((await env.store.getFreezes(m.memberId)).length, 1);
  assert.deepEqual(await env.store.getFreezes('TEST-M-NOBODY'), []);
});

// ---- Check: account section shows monthly fee, discount applied, fees charged this month, freeze weeks remaining ----
test('account section shows monthly fee, discount applied, fees charged this month and freeze weeks remaining', async () => {
  const env = await makeTestEnv({ members: TEST_MEMBERS, freezes: TEST_FREEZES, feeProviders: [fixtureChargeProvider()] });
  await runMonthlyCharge(env.deps, 'TEST-M-001', '2026-12');
  const block = await createMembershipSection(env.deps)('TEST-M-001', '2026-12');
  assert.equal(block.id, 'membership');
  const html = block.bodyHtml;
  assert.match(html, /<dt>Monthly fee<\/dt><dd>\$50\.00<\/dd>/);
  assert.match(html, /<dt>Discount<\/dt><dd>10% loyalty discount applied \(-\$5\.00\); 21 consecutive months<\/dd>/);
  assert.match(html, /<dt>Monthly fee after discount<\/dt><dd>\$45\.00<\/dd>/);
  assert.match(html, /Fees charged in 2026-12/);
  assert.match(html, /Late cancellation fee.*TEST-REF-1.*\$1\.23/);
  assert.match(html, /TEST-REF-2.*\$4\.56/);
  assert.doesNotMatch(html, /TEST-REF-3/); // November item
  assert.match(html, /<dt>Total this month<\/dt><dd>\$50\.79<\/dd>/);
  // TEST-M-001 froze 2025-12-29..2026-01-04 (4 days in 2026) and 2026-07-01..07-21 (21 days): 25 > 21 → 0 left.
  assert.match(html, /<dt>Freeze weeks remaining in 2026<\/dt><dd>0 weeks of 3 weeks<\/dd>/);
});

test('account section: no discount, nothing charged yet, part-week freeze remaining', async () => {
  const env = await makeTestEnv({ members: TEST_MEMBERS, freezes: TEST_FREEZES });
  const html = (await createMembershipSection(env.deps)('TEST-M-002', '2026-12')).bodyHtml;
  assert.match(html, /No discount: 10 of 12 consecutive months/);
  assert.match(html, /Not charged yet/);
  assert.match(html, /<dd>2 weeks of 3 weeks<\/dd>/);
});

test('account section: unknown member and bad month give a notice, not an error; text is escaped', async () => {
  const env = await makeTestEnv({ members: TEST_MEMBERS });
  const section = createMembershipSection(env.deps);
  const a = await section('<script>x</script>', '2026-12');
  assert.match(a.bodyHtml, /notice-missing/);
  assert.doesNotMatch(a.bodyHtml, /<script>/);
  assert.match((await section('TEST-M-001', 'December')).bodyHtml, /notice-missing/);
});

test('formatFreezeDays', () => {
  assert.equal(formatFreezeDays(21), '3 weeks');
  assert.equal(formatFreezeDays(14), '2 weeks');
  assert.equal(formatFreezeDays(10), '1 week 3 days');
  assert.equal(formatFreezeDays(1), '0 weeks 1 day');
  assert.equal(formatFreezeDays(0), '0 weeks');
});
