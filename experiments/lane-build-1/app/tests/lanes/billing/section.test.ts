import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBillingSection, formatCents, loadR04Rows, runMonthlyCharge } from '../../../src/lanes/billing/index.ts';
import type { AccountSection } from '../../../src/contracts/section/index.ts';
import { TEST_CLASS_FEES_TOTAL_CENTS, testClassFeeProvider, unavailableTestClassFeeProvider } from '../../fixtures/class-fees/index.ts';
import { TEST_MEMBER_FROZE_2_WEEKS, TEST_MEMBER_FROZE_3_WEEKS_JULY, TEST_MEMBER_NO_FREEZE } from '../../fixtures/member/members.ts';
import { testDeps, testMember } from './doubles.ts';

const rows = loadR04Rows();

test('section satisfies the C-04 AccountSection shape', () => {
  const s: AccountSection = createBillingSection(testDeps({ members: [], r04Rows: rows }));
  assert.equal(s.id, 'billing');
  assert.equal(typeof s.title, 'string');
});

test('check: section renders fee, fees charged this month and freeze weeks remaining', async () => {
  const deps = testDeps({ members: [TEST_MEMBER_FROZE_2_WEEKS], r04Rows: rows });
  const html = await createBillingSection(deps).render({ memberId: TEST_MEMBER_FROZE_2_WEEKS.memberId, billingMonth: '2026-12' });
  // started 2026-01-15: under 12 months on 2026-12-01 → full fee
  assert.match(html, /Monthly fee: <strong>\$50\.00<\/strong>/);
  assert.match(html, /Loyalty discount from 2027-01-15/);
  assert.match(html, new RegExp(`Fees charged this month: \\${formatCents(TEST_CLASS_FEES_TOTAL_CENTS)}`));
  assert.match(html, /TEST Spin/);
  assert.match(html, /Freeze weeks remaining in 2026: 1 of 3/);
});

test('section shows discounted fee and what was actually charged once the charge is sent', async () => {
  const deps = testDeps({ members: [TEST_MEMBER_NO_FREEZE], r04Rows: rows });
  await runMonthlyCharge(deps, TEST_MEMBER_NO_FREEZE.memberId, '2026-12');
  const html = await createBillingSection(deps).render({ memberId: TEST_MEMBER_NO_FREEZE.memberId, billingMonth: '2026-12' });
  assert.match(html, /Monthly fee: <strong>\$45\.00<\/strong>/);
  assert.match(html, /Loyalty discount 10%/);
  assert.match(html, /Fees charged this month: \$5\.79/);
  assert.match(html, /Monthly charge sent to Payments: \$50\.79 \(ref TEST-PAY-1\)/);
  assert.match(html, /Freeze weeks remaining in 2026: 3 of 3/);
});

test('section with no class fees says so', async () => {
  const deps = testDeps({ members: [TEST_MEMBER_NO_FREEZE], r04Rows: rows, classFees: testClassFeeProvider([]) });
  const html = await createBillingSection(deps).render({ memberId: TEST_MEMBER_NO_FREEZE.memberId, billingMonth: '2026-12' });
  assert.match(html, /Fees charged this month: \$0\.00/);
  assert.match(html, /No class fees this month/);
});

test('section does not throw when class fees cannot be read; it says so and still shows the fee', async () => {
  const deps = testDeps({ members: [TEST_MEMBER_NO_FREEZE], r04Rows: rows, classFees: unavailableTestClassFeeProvider() });
  const html = await createBillingSection(deps).render({ memberId: TEST_MEMBER_NO_FREEZE.memberId, billingMonth: '2026-12' });
  assert.match(html, /Fees charged this month could not be read/);
  assert.match(html, /Monthly fee:/);
});

test('section for an unknown member renders a message, not a throw', async () => {
  const html = await createBillingSection(testDeps({ members: [], r04Rows: rows })).render({ memberId: 'TEST-<NOBODY>', billingMonth: '2026-12' });
  assert.match(html, /No member account found for TEST-&lt;NOBODY&gt;/);
});

test('section escapes text from outside systems', async () => {
  const deps = testDeps({
    members: [TEST_MEMBER_NO_FREEZE],
    r04Rows: rows,
    classFees: testClassFeeProvider([{ className: 'TEST <script>x</script>', classStartsAt: '2026-12-03T18:00:00Z', cancelledAt: '2026-12-03T15:05:00Z', amountCents: 1 }]),
  });
  const html = await createBillingSection(deps).render({ memberId: TEST_MEMBER_NO_FREEZE.memberId, billingMonth: '2026-12' });
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
});

test('check / R-09 example: 3 weeks frozen in July → 4th week requested is refused in the section', async () => {
  const deps = testDeps({ members: [TEST_MEMBER_FROZE_3_WEEKS_JULY], r04Rows: rows });
  const section = createBillingSection(deps);
  const id = TEST_MEMBER_FROZE_3_WEEKS_JULY.memberId;
  const out = await section.requestFreeze({ memberId: id, billingMonth: '2026-12', startDate: '2026-12-07', weeks: 1 });
  assert.equal(out.decision.allowed, false);
  assert.match(out.html, /role="alert">Freeze refused: 1 week\(s\) requested in 2026, 0 of 3 left/);
  assert.match(out.html, /Freeze weeks remaining in 2026: 0 of 3/);
  const acct = await deps.accounts.getAccount(id);
  assert.equal(acct?.member.freezes.length, 1, 'refused freeze is not recorded');
});

test('check: freeze request over the allowance (2 used, 2 asked) is refused whole', async () => {
  const deps = testDeps({ members: [TEST_MEMBER_FROZE_2_WEEKS], r04Rows: rows });
  const out = await createBillingSection(deps).requestFreeze({ memberId: TEST_MEMBER_FROZE_2_WEEKS.memberId, billingMonth: '2026-12', startDate: '2026-12-07', weeks: 2 });
  assert.equal(out.decision.allowed, false);
  assert.match(out.html, /Freeze refused/);
  assert.match(out.html, /Freeze weeks remaining in 2026: 1 of 3/);
});

test('R-09 example: after 3 weeks in July, no freeze left until 1 January — next year is allowed', async () => {
  const deps = testDeps({ members: [TEST_MEMBER_FROZE_3_WEEKS_JULY], r04Rows: rows });
  const out = await createBillingSection(deps).requestFreeze({ memberId: TEST_MEMBER_FROZE_3_WEEKS_JULY.memberId, billingMonth: '2027-01', startDate: '2027-01-04', weeks: 1 });
  assert.equal(out.decision.allowed, true);
  assert.match(out.html, /Freeze recorded: 1 week\(s\) from 2027-01-04/);
  assert.match(out.html, /Freeze weeks remaining in 2027: 2 of 3/);
});

test('freeze within the allowance is recorded and freeze does not reset loyalty months', async () => {
  const m = testMember('2025-12-01'); // 12 months on 2026-12-01; a pausing freeze would push it to 2026-12-22
  const deps = testDeps({ members: [m], r04Rows: rows });
  const out = await createBillingSection(deps).requestFreeze({ memberId: m.memberId, billingMonth: '2026-12', startDate: '2026-11-02', weeks: 3 });
  assert.equal(out.decision.allowed, true);
  assert.match(out.html, /Freeze weeks remaining in 2026: 0 of 3/);
  assert.match(out.html, /Monthly fee: <strong>\$45\.00<\/strong>/, 'freeze counts toward the 12 months');
});

test('malformed freeze request is refused with a message, not a throw', async () => {
  const deps = testDeps({ members: [TEST_MEMBER_NO_FREEZE], r04Rows: rows });
  const out = await createBillingSection(deps).requestFreeze({ memberId: TEST_MEMBER_NO_FREEZE.memberId, billingMonth: '2026-12', startDate: 'not-a-date', weeks: 1 });
  assert.equal(out.decision.allowed, false);
  assert.match(out.html, /Freeze could not be recorded/);
});
