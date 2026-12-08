// L-02 tests: every R-07 example and every L-02 check. TEST DATA ONLY: member ids are invented; temp files only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { fixtureMemberReader, TEST_PLAN_A, TEST_PLAN_B } from '../../contracts/members/fixtures.ts';
import type { Freeze, Member } from '../../contracts/members/index.ts';
import {
  createGuestPasses,
  DEFAULT_CONFIG_PATH,
  fileVisitStore,
  guestPassesSection,
  loadGuestPassConfig,
  memoryVisitStore,
  parseGuestPassConfig,
  parseVisitTime,
  periodOf,
  RESET_PERIOD,
  type GuestVisitStore,
} from './index.ts';

const FLEX = 'TEST-M-FLEX'; // on TEST_PLAN_A, which the temp config treats as eligible
const OTHER = 'TEST-M-OTHER'; // on TEST_PLAN_B
const MEMBERS: Member[] = [
  { memberId: FLEX, plan: TEST_PLAN_A, continuousStart: '2025-01-01' },
  { memberId: OTHER, plan: TEST_PLAN_B, continuousStart: '2025-01-01' },
];

type Cfg = {
  passesPerMonth: number;
  eligiblePlans: string[];
  allowedDays: string[];
  frozenMemberKeepsPasses: boolean;
  dayPassPriceCents: number | null;
};
const BASE: Cfg = {
  passesPerMonth: 2,
  eligiblePlans: [TEST_PLAN_A],
  allowedDays: ['Saturday', 'Sunday'],
  frozenMemberKeepsPasses: true,
  dayPassPriceCents: null,
};

function tempConfig(cfg: Partial<Cfg> = {}): string {
  const path = joinPath(mkdtempSync(joinPath(tmpdir(), 'l02-cfg-')), 'guest-passes.json');
  writeFileSync(path, JSON.stringify({ ...BASE, ...cfg }));
  return path;
}

function setup(cfg: Partial<Cfg> = {}, opts: { freezes?: Freeze[]; store?: GuestVisitStore } = {}) {
  const configPath = tempConfig(cfg);
  const members = fixtureMemberReader(MEMBERS, opts.freezes ?? []);
  const store = opts.store ?? memoryVisitStore();
  const passes = createGuestPasses({ members, store, configPath });
  return { configPath, passes, section: guestPassesSection(passes, configPath), store };
}

// ---- R-07 examples ----

test('R-07 example: Saturday guest visit -> pass used, 1 left', async () => {
  const { passes } = setup();
  const r = await passes.recordGuestVisit(FLEX, '2026-12-05T10:00', 'Test Guest');
  assert.equal(r.ok, true);
  assert.equal(r.remaining, 1);
});

test('R-07 example: Tuesday guest visit -> refused, day pass offered', async () => {
  const { passes } = setup();
  const r = await passes.recordGuestVisit(FLEX, '2026-12-08T10:00');
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.reason, 'day-not-allowed');
  assert.notEqual(r.dayPass, null);
  const a = await passes.allowance(FLEX, '2026-12');
  assert.ok(a.eligible);
  assert.equal(a.used, 0, 'a refused visit uses no pass');
});

// ---- Check 1: values read from config/guest-passes.json ----

test('check: shipped config holds R-07 values (2 a month, Flex Monthly, Saturday and Sunday)', () => {
  const cfg = loadGuestPassConfig(DEFAULT_CONFIG_PATH);
  assert.equal(cfg.passesPerMonth, 2);
  assert.deepEqual(cfg.eligiblePlans, ['Flex Monthly']);
  assert.deepEqual(cfg.allowedDays, ['Saturday', 'Sunday']);
});

test('check: shipped config file drives the logic (Flex Monthly member, Saturday allowed, Tuesday refused)', async () => {
  const members = fixtureMemberReader([{ memberId: 'TEST-M-FM', plan: 'Flex Monthly', continuousStart: '2025-01-01' }], []);
  const passes = createGuestPasses({ members, store: memoryVisitStore() }); // default config path
  assert.equal((await passes.recordGuestVisit('TEST-M-FM', '2026-12-05')).ok, true);
  assert.equal((await passes.recordGuestVisit('TEST-M-FM', '2026-12-08')).ok, false);
});

test('check: changing passesPerMonth in the config changes behaviour with no code change', async () => {
  const { passes, configPath } = setup({ passesPerMonth: 2 });
  await passes.recordGuestVisit(FLEX, '2026-12-05');
  await passes.recordGuestVisit(FLEX, '2026-12-06');
  assert.equal((await passes.recordGuestVisit(FLEX, '2026-12-12')).ok, false);
  writeFileSync(configPath, JSON.stringify({ ...BASE, passesPerMonth: 3 }));
  const r = await passes.recordGuestVisit(FLEX, '2026-12-12');
  assert.equal(r.ok, true);
  assert.equal(r.remaining, 0);
});

test('check: changing the eligible plan in the config changes behaviour with no code change', async () => {
  const { passes, configPath } = setup();
  assert.equal((await passes.recordGuestVisit(OTHER, '2026-12-05')).ok, false);
  writeFileSync(configPath, JSON.stringify({ ...BASE, eligiblePlans: [TEST_PLAN_B] }));
  assert.equal((await passes.recordGuestVisit(OTHER, '2026-12-05')).ok, true);
  const r = await passes.recordGuestVisit(FLEX, '2026-12-05');
  assert.equal(r.ok ? 'ok' : r.reason, 'plan-not-eligible');
});

test('check: changing the allowed days in the config changes behaviour with no code change', async () => {
  const { passes, configPath } = setup();
  assert.equal((await passes.recordGuestVisit(FLEX, '2026-12-08')).ok, false); // Tuesday
  writeFileSync(configPath, JSON.stringify({ ...BASE, allowedDays: ['Tuesday'] }));
  assert.equal((await passes.recordGuestVisit(FLEX, '2026-12-08')).ok, true);
  const r = await passes.recordGuestVisit(FLEX, '2026-12-12'); // Saturday now refused
  assert.equal(r.ok ? 'ok' : r.reason, 'day-not-allowed');
});

test('config: malformed values are rejected', () => {
  assert.throws(() => parseGuestPassConfig({ ...BASE, passesPerMonth: 1.5 }));
  assert.throws(() => parseGuestPassConfig({ ...BASE, allowedDays: ['Sat'] }));
  assert.throws(() => parseGuestPassConfig({ ...BASE, eligiblePlans: 'x' }));
  assert.throws(() => parseGuestPassConfig({ ...BASE, dayPassPriceCents: 9.99 }));
  assert.throws(() => parseGuestPassConfig([]));
});

// ---- Check 2: other plans get no passes (plan read through C-03) ----

test('check: member on a plan other than the eligible plan gets no guest passes (read through C-03)', async () => {
  let calls = 0;
  const base = fixtureMemberReader(MEMBERS, []);
  const members = { getMember: async (id: string) => { calls++; return base.getMember(id); }, getFreezes: base.getFreezes };
  const store = memoryVisitStore();
  const passes = createGuestPasses({ members, store, configPath: tempConfig() });
  const r = await passes.recordGuestVisit(OTHER, '2026-12-05');
  assert.ok(calls > 0, 'plan was read through the C-03 MemberReader');
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.reason, 'plan-not-eligible');
  assert.equal(r.remaining, 0);
  assert.notEqual(r.dayPass, null, 'a day pass is still offered');
  assert.deepEqual(await store.visitsInPeriod(OTHER, '2026-12', periodOf), []);
  const a = await passes.allowance(OTHER, '2026-12');
  assert.equal(a.eligible, false);
});

test('unknown member is refused with no day pass offer and nothing stored', async () => {
  const { passes } = setup();
  const r = await passes.recordGuestVisit('TEST-M-NOBODY', '2026-12-05');
  assert.equal(r.ok ? 'ok' : r.reason, 'unknown-member');
  assert.equal(r.ok ? 'x' : r.dayPass, null);
});

// ---- Check 3: third weekend visit refused ----

test('check: third weekend guest visit in a month is refused', async () => {
  const { passes } = setup();
  const first = await passes.recordGuestVisit(FLEX, '2026-12-05T10:00'); // Saturday
  const second = await passes.recordGuestVisit(FLEX, '2026-12-06T10:00'); // Sunday
  const third = await passes.recordGuestVisit(FLEX, '2026-12-12T10:00'); // Saturday
  assert.equal(first.ok && first.remaining, 1);
  assert.equal(second.ok && second.remaining, 0);
  assert.equal(third.ok, false);
  if (third.ok) return;
  assert.equal(third.reason, 'no-passes-left');
  assert.notEqual(third.dayPass, null, 'day pass offered when refused');
  const a = await passes.allowance(FLEX, '2026-12');
  assert.ok(a.eligible);
  assert.equal(a.used, 2);
});

// ---- Check 4: monthly reset and midnight boundaries ----

test('check: passes reset at the start of each month (calendar month)', async () => {
  assert.equal(RESET_PERIOD, 'calendar-month');
  const { passes } = setup();
  await passes.recordGuestVisit(FLEX, '2026-12-05');
  await passes.recordGuestVisit(FLEX, '2026-12-06');
  const jan = await passes.recordGuestVisit(FLEX, '2027-01-02'); // Saturday, new month
  assert.equal(jan.ok && jan.remaining, 1);
});

test('check: Friday 23:59 is refused, Saturday 00:00 is allowed', async () => {
  const { passes } = setup();
  const fri = await passes.recordGuestVisit(FLEX, '2026-12-04T23:59:59');
  assert.equal(fri.ok ? 'ok' : fri.reason, 'day-not-allowed');
  const sat = await passes.recordGuestVisit(FLEX, '2026-12-05T00:00');
  assert.equal(sat.ok, true);
});

test('check: Sunday 23:59 is allowed, Monday 00:00 is refused', async () => {
  const { passes } = setup();
  const sun = await passes.recordGuestVisit(FLEX, '2026-12-06T23:59:59');
  assert.equal(sun.ok, true);
  const mon = await passes.recordGuestVisit(FLEX, '2026-12-07T00:00');
  assert.equal(mon.ok ? 'ok' : mon.reason, 'day-not-allowed');
});

test('check: visits either side of midnight on the 1st land in the right month', async () => {
  // 2026-10-31 is a Saturday, 2026-11-01 a Sunday.
  const { passes } = setup();
  assert.equal((await passes.recordGuestVisit(FLEX, '2026-10-31T00:05')).ok, true);
  const lastOct = await passes.recordGuestVisit(FLEX, '2026-10-31T23:59:59');
  assert.equal(lastOct.ok && lastOct.remaining, 0, 'October is used up');
  const firstNov = await passes.recordGuestVisit(FLEX, '2026-11-01T00:00');
  assert.equal(firstNov.ok && firstNov.remaining, 1, 'counts against November with a fresh allowance');
  const oct = await passes.allowance(FLEX, '2026-10');
  const nov = await passes.allowance(FLEX, '2026-11');
  assert.ok(oct.eligible && nov.eligible);
  assert.equal(oct.used, 2);
  assert.equal(nov.used, 1);
});

test('visit time: date part decides the day; offsets and bad dates are refused', () => {
  assert.deepEqual(parseVisitTime('2026-12-05T00:00'), { date: '2026-12-05', day: 'Saturday' });
  assert.deepEqual(parseVisitTime('2026-12-04T23:59:59'), { date: '2026-12-04', day: 'Friday' });
  assert.deepEqual(parseVisitTime('2026-12-08'), { date: '2026-12-08', day: 'Tuesday' });
  assert.throws(() => parseVisitTime('2026-12-05T00:00Z'));
  assert.throws(() => parseVisitTime('2026-12-05T00:00+05:00'));
  assert.throws(() => parseVisitTime('2026-02-30'));
  assert.throws(() => parseVisitTime('2026-12-05T24:00'));
});

// ---- Frozen-member choice (plan question) ----

test('choice: a frozen member keeps passes (shipped default); with the config flag off, a visit on a frozen day is refused', async () => {
  const freezes = [{ memberId: FLEX, start: '2026-12-01', end: '2026-12-07' }];
  assert.equal(loadGuestPassConfig(DEFAULT_CONFIG_PATH).frozenMemberKeepsPasses, true);
  const keep = setup({}, { freezes });
  assert.equal((await keep.passes.recordGuestVisit(FLEX, '2026-12-05')).ok, true);
  const strict = setup({ frozenMemberKeepsPasses: false }, { freezes });
  const r = await strict.passes.recordGuestVisit(FLEX, '2026-12-05');
  assert.equal(r.ok ? 'ok' : r.reason, 'member-frozen');
  assert.equal((await strict.passes.recordGuestVisit(FLEX, '2026-12-12')).ok, true, 'after the freeze ends');
});

test('choice: day pass is offered with the configured price, or "set at the desk" when null', async () => {
  const priced = setup({ dayPassPriceCents: 1500 });
  const r = await priced.passes.recordGuestVisit(FLEX, '2026-12-08');
  assert.deepEqual(r.ok ? null : r.dayPass, { priceCents: 1500 });
  const unpriced = setup();
  const r2 = await unpriced.passes.recordGuestVisit(FLEX, '2026-12-08');
  assert.deepEqual(r2.ok ? null : r2.dayPass, { priceCents: null });
});

// ---- Check 5: account section ----

test('check: account section shows guest passes remaining this month', async () => {
  const { passes, section } = setup();
  await passes.recordGuestVisit(FLEX, '2026-12-05', 'Test <Guest>');
  const block = await section(FLEX, '2026-12');
  assert.equal(block.id, 'guests');
  assert.equal(block.title, 'Guest passes');
  assert.match(block.bodyHtml, /Guest passes remaining this month<\/dt><dd>1 of 2<\/dd>/);
  assert.match(block.bodyHtml, /Test &lt;Guest&gt;/, 'guest name is escaped');
  assert.doesNotMatch(block.bodyHtml, /<Guest>/);
  const next = await section(FLEX, '2027-01');
  assert.match(next.bodyHtml, /remaining this month<\/dt><dd>2 of 2<\/dd>/);
});

test('account section: other plan says no guest passes; unknown member and store failure show a notice, never throw', async () => {
  const { section } = setup();
  assert.match((await section(OTHER, '2026-12')).bodyHtml, /No guest passes/);
  assert.match((await section('TEST-M-NOBODY', '2026-12')).bodyHtml, /notice-missing/);
  const broken: GuestVisitStore = {
    visitsInPeriod: async () => { throw new Error('store down'); },
    add: async () => { throw new Error('store down'); },
  };
  const b = setup({}, { store: broken });
  const block = await b.section(FLEX, '2026-12');
  assert.match(block.bodyHtml, /notice-missing/);
  assert.match(block.bodyHtml, /unavailable/);
});

// ---- Store (data/guests/) ----

test('file store: visits persist across store instances in a temp file', async () => {
  const path = joinPath(mkdtempSync(joinPath(tmpdir(), 'l02-store-')), 'visits.json');
  assert.equal(existsSync(path), false);
  const configPath = tempConfig();
  const members = fixtureMemberReader(MEMBERS, []);
  const p1 = createGuestPasses({ members, store: fileVisitStore(path), configPath });
  assert.equal((await p1.recordGuestVisit(FLEX, '2026-12-05', 'A')).ok, true);
  const p2 = createGuestPasses({ members, store: fileVisitStore(path), configPath });
  const r = await p2.recordGuestVisit(FLEX, '2026-12-06', 'B');
  assert.equal(r.ok && r.remaining, 0);
  assert.equal(JSON.parse(readFileSync(path, 'utf8')).length, 2);
  assert.equal((await p2.recordGuestVisit(FLEX, '2026-12-12')).ok, false);
});
