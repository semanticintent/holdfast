// TEST DATA ONLY: member ids start with TEST-GUEST-; plans and visits are invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  loadGuestPassConfig,
  parseGuestPassConfig,
  checkGuestVisit,
  guestPassesRemaining,
  createGuestDesk,
  createGuestsSection,
  createInMemoryGuestVisitStore,
  createStaticPlanLookup,
  GUESTS_SECTION_ID,
} from '../../../src/lanes/guests/index.ts';
import type { GuestPassConfig, GuestDeps } from '../../../src/lanes/guests/index.ts';

const FLEX = 'TEST-GUEST-FLEX';
const OTHER = 'TEST-GUEST-STANDARD';
const SAT = '2026-12-05';
const SUN = '2026-12-06';
const TUE = '2026-12-08';
const SAT2 = '2026-12-12';
const NEXT_MONTH_SAT = '2027-01-02';

async function realConfig(): Promise<GuestPassConfig> {
  return loadGuestPassConfig();
}

function deps(config: GuestPassConfig): GuestDeps {
  return {
    config,
    plans: createStaticPlanLookup({ [FLEX]: 'Flex Monthly', [OTHER]: 'TEST Standard Annual' }),
    visits: createInMemoryGuestVisitStore(),
  };
}

async function withTempConfig<T>(content: unknown, fn: (path: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), 'guests-config-'));
  try {
    const path = join(dir, 'guest-passes.json');
    await writeFile(path, JSON.stringify(content));
    return await fn(path);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// --- R-07 examples ---

test('R-07 example: Saturday guest visit → pass used, 1 left', async () => {
  const d = deps(await realConfig());
  const decision = await createGuestDesk(d).useGuestPass(FLEX, SAT);
  assert.deepEqual(decision, { allowed: true, remaining: 1 });
  assert.equal(guestPassesRemaining(d.config, 'Flex Monthly', await d.visits.visitsFor(FLEX), '2026-12'), 1);
});

test('R-07 example: Tuesday guest visit → refused, day pass offered', async () => {
  const d = deps(await realConfig());
  const decision = await createGuestDesk(d).useGuestPass(FLEX, TUE);
  assert.equal(decision.allowed, false);
  if (decision.allowed) return;
  assert.equal(decision.reason, 'day-not-allowed');
  assert.equal(decision.dayPassOffered, true);
  assert.match(decision.message, /day pass/);
  assert.equal(decision.remaining, 2, 'a refused visit uses no pass');
});

test('Sunday is a weekend day too', async () => {
  const config = await realConfig();
  assert.deepEqual(checkGuestVisit(config, 'Flex Monthly', [], SUN), { allowed: true, remaining: 1 });
});

// --- Check 1: values come from config/guest-passes.json ---

test('check 1: the shipped config file holds 2 passes, Saturday and Sunday, Flex Monthly', async () => {
  const config = await realConfig();
  assert.equal(config.passesPerMonth, 2);
  assert.deepEqual([...config.allowedDays].sort(), ['Saturday', 'Sunday']);
  assert.deepEqual(config.plansWithGuestPasses, ['Flex Monthly']);
});

test('check 1: changing passes per month and allowed days in the config file changes behaviour', async () => {
  await withTempConfig(
    { plansWithGuestPasses: ['Flex Monthly'], passesPerMonth: 3, allowedDays: ['Tuesday'] },
    async (path) => {
      const d = deps(await loadGuestPassConfig(path));
      const desk = createGuestDesk(d);
      assert.deepEqual(await desk.useGuestPass(FLEX, TUE), { allowed: true, remaining: 2 });
      const sat = await desk.useGuestPass(FLEX, SAT);
      assert.equal(sat.allowed, false);
      assert.deepEqual(await desk.useGuestPass(FLEX, '2026-12-15'), { allowed: true, remaining: 1 });
      assert.deepEqual(await desk.useGuestPass(FLEX, '2026-12-22'), { allowed: true, remaining: 0 });
      const html = await createGuestsSection(d).render({ memberId: FLEX, billingMonth: '2026-12' });
      assert.match(html, /<strong>0<\/strong> of 3/);
    },
  );
});

test('check 1: a bad config file is rejected with every problem named', () => {
  assert.throws(
    () => parseGuestPassConfig({ plansWithGuestPasses: 'Flex', passesPerMonth: 1.5, allowedDays: ['Caturday'] }),
    (e: Error) =>
      /plansWithGuestPasses/.test(e.message) && /passesPerMonth/.test(e.message) && /allowedDays/.test(e.message),
  );
});

// --- Check 2: third guest visit refused ---

test('check 2: third guest visit in a month is refused once both passes are used', async () => {
  const d = deps(await realConfig());
  const desk = createGuestDesk(d);
  assert.deepEqual(await desk.useGuestPass(FLEX, SAT), { allowed: true, remaining: 1 });
  assert.deepEqual(await desk.useGuestPass(FLEX, SUN), { allowed: true, remaining: 0 });
  const third = await desk.useGuestPass(FLEX, SAT2);
  assert.equal(third.allowed, false);
  if (third.allowed) return;
  assert.equal(third.reason, 'none-left');
  assert.equal(third.dayPassOffered, true);
  assert.equal(third.remaining, 0);
});

test('check 2: weekday refusals do not use up passes', async () => {
  const d = deps(await realConfig());
  const desk = createGuestDesk(d);
  await desk.useGuestPass(FLEX, TUE);
  await desk.useGuestPass(FLEX, '2026-12-09');
  assert.deepEqual(await desk.useGuestPass(FLEX, SAT), { allowed: true, remaining: 1 });
});

// --- Check 3: monthly reset ---

test('check 3: passes reset at the start of the month', async () => {
  const d = deps(await realConfig());
  const desk = createGuestDesk(d);
  await desk.useGuestPass(FLEX, SAT);
  await desk.useGuestPass(FLEX, SUN);
  assert.equal((await desk.useGuestPass(FLEX, SAT2)).allowed, false);
  assert.deepEqual(await desk.useGuestPass(FLEX, NEXT_MONTH_SAT), { allowed: true, remaining: 1 });
  const section = createGuestsSection(d);
  assert.match(await section.render({ memberId: FLEX, billingMonth: '2027-01' }), /<strong>1<\/strong> of 2/);
  assert.match(await section.render({ memberId: FLEX, billingMonth: '2027-02' }), /<strong>2<\/strong> of 2/);
});

// --- Check 4: non-Flex members ---

test('check 4: non-Flex Monthly members see no guest passes', async () => {
  const d = deps(await realConfig());
  assert.equal(guestPassesRemaining(d.config, 'TEST Standard Annual', [], '2026-12'), 0);
  const html = await createGuestsSection(d).render({ memberId: OTHER, billingMonth: '2026-12' });
  assert.match(html, /does not include guest passes/);
  assert.doesNotMatch(html, /remaining/);
  const decision = await createGuestDesk(d).useGuestPass(OTHER, SAT);
  assert.equal(decision.allowed, false);
  if (decision.allowed) return;
  assert.equal(decision.reason, 'not-included');
  assert.equal(decision.dayPassOffered, true);
});

test('check 4: an unknown member sees no guest passes', async () => {
  const d = deps(await realConfig());
  const html = await createGuestsSection(d).render({ memberId: 'TEST-GUEST-UNKNOWN', billingMonth: '2026-12' });
  assert.match(html, /does not include guest passes/);
});

// --- Check 5: section rendering ---

test('check 5: section renders passes remaining', async () => {
  const d = deps(await realConfig());
  const section = createGuestsSection(d);
  assert.equal(section.id, GUESTS_SECTION_ID);
  assert.equal(section.title, 'Guest passes');
  assert.match(await section.render({ memberId: FLEX, billingMonth: '2026-12' }), /<strong>2<\/strong> of 2/);
  await createGuestDesk(d).useGuestPass(FLEX, SAT);
  const html = await section.render({ memberId: FLEX, billingMonth: '2026-12' });
  assert.match(html, /Guest passes remaining in 2026-12: <strong>1<\/strong> of 2/);
  assert.match(html, /Saturday and Sunday only/);
  assert.doesNotMatch(html, /day pass/);
});

test('check 5: section renders the day-pass offer on refusal', async () => {
  const d = deps(await realConfig());
  await createGuestDesk(d).useGuestPass(FLEX, TUE);
  const html = await createGuestsSection(d).render({ memberId: FLEX, billingMonth: '2026-12' });
  assert.match(html, /Guest refused on 2026-12-08: guest passes are not valid on that day/);
  assert.match(html, /Offer a day pass/);
  assert.match(html, /<strong>2<\/strong> of 2/);
});

test('check 5: section shows the day-pass offer when the third visit is refused', async () => {
  const d = deps(await realConfig());
  const desk = createGuestDesk(d);
  await desk.useGuestPass(FLEX, SAT);
  await desk.useGuestPass(FLEX, SUN);
  await desk.useGuestPass(FLEX, SAT2);
  const html = await createGuestsSection(d).render({ memberId: FLEX, billingMonth: '2026-12' });
  assert.match(html, /no guest passes left this month/);
  assert.match(html, /Offer a day pass/);
});

test('section escapes text and does not throw when data cannot be read', async () => {
  const config: GuestPassConfig = { plansWithGuestPasses: ['Flex Monthly'], passesPerMonth: 2, allowedDays: ['Saturday'] };
  const html = await createGuestsSection({
    config,
    plans: createStaticPlanLookup({ [FLEX]: 'Flex Monthly' }),
    visits: createInMemoryGuestVisitStore(),
  }).render({ memberId: FLEX, billingMonth: '<b>' });
  assert.match(html, /could not be read/); // invalid month is caught, not thrown
  const failing = createGuestsSection({
    config,
    plans: { planFor: async () => { throw new Error('down'); } },
    visits: createInMemoryGuestVisitStore(),
  });
  assert.match(await failing.render({ memberId: FLEX, billingMonth: '2026-12' }), /could not be read/);
});

test('checkGuestVisit rejects a malformed date', async () => {
  const config = await realConfig();
  assert.throws(() => checkGuestVisit(config, 'Flex Monthly', [], '2026-02-30'));
});
