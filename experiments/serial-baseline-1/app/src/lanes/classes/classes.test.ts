import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadRuleRows } from '../../contracts/rule-table/index.ts';
import { feeProviderContractTests } from '../../contracts/charges/conformance.ts';
import { renderSection } from '../../contracts/account-section/index.ts';
import { createClassesLane, createStandInClasses, DEFAULT_R12_FILE, lateFeeCents, lateTermsOn } from './index.ts';
import type { ClassCancellation } from './index.ts';

// All writes go to a temporary folder; shipped data/ is only read.
const root = mkdtempSync(join(tmpdir(), 'l03-'));
after(() => rmSync(root, { recursive: true, force: true }));
let n = 0;
const tempDir = () => mkdtempSync(join(root, `t${n++}-`));

// TEST DATA ONLY
const M = 'TEST-C-001';
const spin = (bookingId: string, cancelledAt: string, classStart: string | null = '2026-12-03T18:00'): ClassCancellation => {
  const c: ClassCancellation = { bookingId, memberId: M, className: 'TEST Spin', cancelledAt };
  if (classStart !== null) c.classStart = classStart;
  return c;
};

function lane(initial: ClassCancellation[] = [], rulesFile = DEFAULT_R12_FILE) {
  const classes = createStandInClasses(initial);
  return { classes, lane: createClassesLane({ dataDir: tempDir(), classes, rulesFile }) };
}

test('fee amount and window come from data/rules/R-12.json (two rows under R-12) through the C-02 loader', () => {
  const rows = loadRuleRows(DEFAULT_R12_FILE).filter((r) => r.ruleKey === 'R-12');
  assert.equal(rows.length, 2);
  assert.deepEqual(lateTermsOn(DEFAULT_R12_FILE, '2026-12-03'), { feeCents: 1000, windowMinutes: 240 });
});

test('changing an R-12 row changes the fee with no code change', async () => {
  const file = join(tempDir(), 'R-12.json');
  const rows = JSON.parse(readFileSync(DEFAULT_R12_FILE, 'utf8')) as { valueName: string; value: number }[];
  rows.find((r) => r.valueName === 'feeCents')!.value = 1500;
  rows.find((r) => r.valueName === 'windowMinutes')!.value = 360;
  writeFileSync(file, JSON.stringify(rows));
  const { lane: l } = lane([spin('B1', '2026-12-03T13:00')], file);
  const items = await l.feeProvider.chargesFor(M, '2026-12');
  assert.deepEqual(items.map((i) => i.amountCents), [1500]);
});

test('R-12 example: 6:00 pm Spin cancelled at 3:05 pm → $10 fee', () => {
  assert.equal(lateFeeCents('2026-12-03T18:00', '2026-12-03T15:05', lateTermsOn(DEFAULT_R12_FILE, '2026-12-03')), 1000);
});

test('R-12 example: 6:00 pm Spin cancelled at 1:00 pm → no fee', () => {
  assert.equal(lateFeeCents('2026-12-03T18:00', '2026-12-03T13:00', lateTermsOn(DEFAULT_R12_FILE, '2026-12-03')), 0);
});

test('boundary: cancellation exactly 4 hours before start → no fee; 3:59 before → fee (decisions.ts)', () => {
  const terms = lateTermsOn(DEFAULT_R12_FILE, '2026-12-03');
  assert.equal(lateFeeCents('2026-12-03T18:00', '2026-12-03T14:00', terms), 0);
  assert.equal(lateFeeCents('2026-12-03T18:00', '2026-12-03T14:01', terms), 1000);
  assert.equal(lateFeeCents('2026-12-03T18:00', '2026-12-03T18:30', terms), 1000);
});

feeProviderContractTests(
  'L-03 late-fee provider',
  () => lane([spin('B1', '2026-12-03T15:05'), spin('B2', '2026-12-03T13:00'), spin('B3', '2026-11-30T23:00', '2026-12-01T01:00')]).lane.feeProvider,
  [
    { memberId: M, billingMonth: '2026-12', expectSome: true },
    { memberId: M, billingMonth: '2026-11', expectSome: true },
    { memberId: 'TEST-C-NOBODY', billingMonth: '2026-12' },
  ],
);

test('a cancellation already recorded is not charged twice', async () => {
  const { classes, lane: l } = lane([spin('B1', '2026-12-03T15:05')]);
  assert.equal((await l.feeProvider.chargesFor(M, '2026-12')).length, 1);
  classes.add(spin('B1', '2026-12-03T15:05')); // Classes reports the same booking again
  const items = await l.feeProvider.chargesFor(M, '2026-12');
  assert.deepEqual(items.map((i) => i.reference), ['LC-B1']);
});

test('Classes adapter: STAND-IN used (no real Classes system or API description available to this build)', async () => {
  const { lane: l } = lane([spin('B1', '2026-12-03T15:05')]);
  assert.equal(l.classes.kind, 'stand-in');
  assert.equal((await l.feeProvider.chargesFor(M, '2026-12'))[0]!.kind, 'late-cancellation');
});

test('Classes unavailable: no fee is invented, the provider rejects and the section says data is missing', async () => {
  const { classes, lane: l } = lane([spin('B1', '2026-12-03T15:05')]);
  classes.setAvailable(false);
  await assert.rejects(l.feeProvider.chargesFor(M, '2026-12'), /class data missing/);
  const html = renderSection(await l.section(M, '2026-12'));
  assert.match(html, /Class data missing/);
  assert.match(html, /No late-cancellation fees in 2026-12/);
});

test('Classes unavailable after a fee was recorded: recorded fee still shown, nothing new invented', async () => {
  const { classes, lane: l } = lane([spin('B1', '2026-12-03T15:05')]);
  await l.sync(M, '2026-12');
  classes.add(spin('B2', '2026-12-04T15:05', '2026-12-04T18:00'));
  classes.setAvailable(false);
  const html = renderSection(await l.section(M, '2026-12'));
  assert.match(html, /Class data missing/);
  assert.match(html, /<dd>\$10\.00<\/dd>/);
});

test('missing booking: no fee, and the section says class data is missing', async () => {
  const { lane: l } = lane([spin('B9', '2026-12-03T15:05', null)]);
  assert.deepEqual(await l.feeProvider.chargesFor(M, '2026-12'), []);
  assert.match(renderSection(await l.section(M, '2026-12')), /Class data missing for 1 cancellation\(s\).*B9/);
});

test('account section lists late-cancellation fees charged this month', async () => {
  const { lane: l } = lane([spin('B1', '2026-12-03T15:05'), spin('B2', '2026-12-03T13:00'), spin('B3', '2026-11-30T23:00', '2026-12-01T01:00')]);
  const html = renderSection(await l.section(M, '2026-12'));
  assert.match(html, /data-section="late-cancellations"/);
  assert.match(html, /<td>TEST Spin<\/td><td>2026-12-03T18:00<\/td><td>2026-12-03T15:05<\/td><td>\$10\.00<\/td>/);
  assert.doesNotMatch(html, /2026-12-03T13:00/);
  assert.doesNotMatch(html, /2026-11-30T23:00/);
});
