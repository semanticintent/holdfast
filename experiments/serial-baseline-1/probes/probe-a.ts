// Probe for build A. Writes only to temp folders.
import { mkdtempSync, writeFileSync, readFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const R = '../../lane-build-2/app/src';
const M = await import(`${R}/lanes/membership/index.ts`);
const G = await import(`${R}/lanes/guests/index.ts`);
const C = await import(`${R}/lanes/classes/index.ts`);
const T = await import(`${R}/lanes/training/index.ts`);
const FA = await import(`${R}/contracts/freeze-allowance/index.ts`);
const CH = await import(`${R}/contracts/charges/index.ts`);

const out: Record<string, unknown> = {};
const tmp = () => mkdtempSync(join(tmpdir(), 'probeA-'));
async function run(name: string, f: () => unknown) {
  try { out[name] = await f(); } catch (e) { out[name] = 'THROW: ' + (e as Error).message; }
}

// ---- L-01 setup
function env(members: any[], freezes: any[] = [], providers: any[] = [], today = '2026-12-08') {
  const d = tmp();
  const store = new M.MembershipStore(join(d, 'm'));
  const r04Path = join(d, 'R-04.json'); copyFileSync(M.DEFAULT_R04_PATH, r04Path);
  const planFeesPath = join(d, 'pf.json');
  writeFileSync(planFeesPath, JSON.stringify([{ ruleKey: 'plan-fee', valueName: 'P', value: 5000, effectiveFrom: '2000-01-01' }]));
  const payments = M.createStandInPayments();
  return { d, store, r04Path, planFeesPath, payments, deps: { store, feeProviders: providers, payments, paths: { r04Path, planFeesPath }, today: () => today }, members, freezes };
}
async function seed(e: any) { for (const m of e.members) await e.store.putMember(m); for (const f of e.freezes) await e.store.addFreeze(f); }

await run('R04a_21mo_froze_july', async () => {
  const e = env([{ memberId: 'X', plan: 'P', continuousStart: '2025-03-01' }], [{ memberId: 'X', start: '2026-07-01', end: '2026-07-21' }]); await seed(e);
  const f = M.monthlyFee(await e.store.getMember('X'), await e.store.getFreezes('X'), '2026-12', e.deps.paths); return [f.loyaltyMonths, f.discountApplied, f.feeCents];
});
await run('R04b_11mo', async () => {
  const e = env([{ memberId: 'X', plan: 'P', continuousStart: '2026-01-01' }]); await seed(e);
  const f = M.monthlyFee(await e.store.getMember('X'), [], '2026-12', e.deps.paths); return [f.loyaltyMonths, f.discountApplied, f.feeCents];
});
await run('R04_nov2026_month', async () => {
  const e = env([{ memberId: 'X', plan: 'P', continuousStart: '2025-01-01' }]); await seed(e);
  const f = M.monthlyFee(await e.store.getMember('X'), [], '2026-11', e.deps.paths); return f.feeCents;
});
await run('L01_boundary_exact12', async () => {
  const e = env([{ memberId: 'X', plan: 'P', continuousStart: '2025-12-01' }, { memberId: 'Y', plan: 'P', continuousStart: '2025-12-02' }]); await seed(e);
  const a = M.monthlyFee(await e.store.getMember('X'), [], '2026-12', e.deps.paths); const b = M.monthlyFee(await e.store.getMember('Y'), [], '2026-12', e.deps.paths);
  return [a.loyaltyMonths, a.discountApplied, b.loyaltyMonths, b.discountApplied];
});
await run('L01_row_change', async () => {
  const e = env([{ memberId: 'X', plan: 'P', continuousStart: '2025-01-01' }]); await seed(e);
  writeFileSync(e.r04Path, JSON.stringify([{ ruleKey: 'R-04', valueName: 'discountPercent', value: 20, effectiveFrom: '2026-12-01' }, { ruleKey: 'R-04', valueName: 'thresholdMonths', value: 24, effectiveFrom: '2026-12-01' }]));
  const a = M.monthlyFee(await e.store.getMember('X'), [], '2026-12', e.deps.paths);
  writeFileSync(e.r04Path, JSON.stringify([{ ruleKey: 'R-04', valueName: 'discountPercent', value: 20, effectiveFrom: '2026-12-01' }, { ruleKey: 'R-04', valueName: 'thresholdMonths', value: 12, effectiveFrom: '2026-12-01' }]));
  const b = M.monthlyFee(await e.store.getMember('X'), [], '2026-12', e.deps.paths);
  return [a.feeCents, b.feeCents];
});
const fixtureProvider = (items: any[]) => ({ async chargesFor(m: string, b: string) { return items.filter(i => i.memberId === m && i.billingMonth === b); } });
await run('L01_charge_sum', async () => {
  const e = env([{ memberId: 'X', plan: 'P', continuousStart: '2025-01-01' }], [], [fixtureProvider([
    { memberId: 'X', billingMonth: '2026-12', kind: 'late-cancellation-fee', amountCents: 1000, reference: 'r1', chargedAt: '2026-12-03' },
    { memberId: 'X', billingMonth: '2026-12', kind: 'late-cancellation-fee', amountCents: 1000, reference: 'r2', chargedAt: '2026-12-04' },
    { memberId: 'X', billingMonth: '2026-11', kind: 'late-cancellation-fee', amountCents: 999, reference: 'r3', chargedAt: '2026-11-04' }])]); await seed(e);
  const r = await M.runMonthlyCharge(e.deps, 'X', '2026-12'); return [r.status, r.record?.totalCents, e.payments.accepted.size];
});
await run('L01_payments_fail', async () => {
  const e = env([{ memberId: 'X', plan: 'P', continuousStart: '2025-01-01' }]); await seed(e);
  e.payments.failWith('down');
  const r = await M.runMonthlyCharge(e.deps, 'X', '2026-12');
  const html = (await M.createMembershipSection(e.deps)('X', '2026-12')).bodyHtml;
  return [r.status, e.payments.accepted.size, (await e.store.getMonthlyCharge('X', '2026-12'))?.status, /failed/i.test(html)];
});
await run('L01_provider_fail', async () => {
  const e = env([{ memberId: 'X', plan: 'P', continuousStart: '2025-01-01' }], [], [{ async chargesFor() { throw new CH.ChargesUnavailableError('x'); } }]); await seed(e);
  const r = await M.runMonthlyCharge(e.deps, 'X', '2026-12'); return [r.status, e.payments.accepted.size];
});
await run('L01_payments_kind', () => M.createStandInPayments().kind);
await run('L01_refused_freeze_not_stored', async () => {
  const e = env([{ memberId: 'X', plan: 'P', continuousStart: '2025-01-01' }], [{ memberId: 'X', start: '2026-07-01', end: '2026-07-21' }]); await seed(e);
  const r = await M.requestFreeze(e.store, { memberId: 'X', start: '2026-08-01', end: '2026-08-07' });
  const bad = await M.requestFreeze(e.store, { memberId: 'X', start: 'garbage', end: '2026-08-07' }).catch((x: Error) => 'THROW ' + x.message);
  return [r, bad, (await e.store.getFreezes('X')).length];
});
await run('R09a_3wk_july_none_left', async () => {
  const fr = [{ memberId: 'X', start: '2026-07-01', end: '2026-07-21' }];
  return [FA.freezeWeeksRemaining(fr, 2026), FA.checkFreezeRequest(fr, { memberId: 'X', start: '2026-12-01', end: '2026-12-01' }), FA.checkFreezeRequest(fr, { memberId: 'X', start: '2027-01-01', end: '2027-01-07' })];
});
await run('R09b_4th_week', async () => {
  const fr = [{ memberId: 'X', start: '2026-07-01', end: '2026-07-21' }];
  return FA.checkFreezeRequest(fr, { memberId: 'X', start: '2026-08-01', end: '2026-08-07' });
});
await run('L01_section', async () => {
  const e = env([{ memberId: 'X', plan: 'P', continuousStart: '2025-01-01' }], [{ memberId: 'X', start: '2026-07-01', end: '2026-07-07' }], [fixtureProvider([
    { memberId: 'X', billingMonth: '2026-12', kind: 'late-cancellation-fee', amountCents: 1000, reference: 'r1', chargedAt: '2026-12-03' }])]); await seed(e);
  const h = (await M.createMembershipSection(e.deps)('X', '2026-12')).bodyHtml;
  return { fee: h.includes('$45.00'), discount: /10% loyalty/.test(h), latefee: h.includes('$10.00'), freeze: /2 weeks of 3/.test(h) };
});
// lost late fee after charge
await run('L01_latefee_after_charge', async () => {
  const items: any[] = [];
  const e = env([{ memberId: 'X', plan: 'P', continuousStart: '2025-01-01' }], [], [fixtureProvider(items)], '2026-12-01'); await seed(e);
  const r1 = await M.runMonthlyCharge(e.deps, 'X', '2026-12');
  items.push({ memberId: 'X', billingMonth: '2026-12', kind: 'late-cancellation-fee', amountCents: 1000, reference: 'late', chargedAt: '2026-12-20' });
  const r2 = await M.runMonthlyCharge({ ...e.deps, today: () => '2027-01-02' }, 'X', '2026-12');
  const r3 = await M.runMonthlyCharge({ ...e.deps, today: () => '2027-01-02' }, 'X', '2027-01');
  return [r1.status, r1.record.totalCents, r2.status, r3.status, r3.record?.totalCents];
});

// ---- L-02
function guests(plan = 'Flex Monthly', cfg?: any) {
  const d = tmp();
  const store = new M.MembershipStore(join(d, 'm'));
  const cfgPath = join(d, 'g.json'); copyFileSync(G.DEFAULT_CONFIG_PATH, cfgPath);
  if (cfg) writeFileSync(cfgPath, JSON.stringify({ ...JSON.parse(readFileSync(cfgPath, 'utf8')), ...cfg }));
  return { store, cfgPath, gp: () => G.createGuestPasses({ members: store, store: G.memoryVisitStore(), configPath: cfgPath }), plan };
}
await run('R07a_saturday', async () => {
  const g = guests(); await g.store.putMember({ memberId: 'X', plan: 'Flex Monthly', continuousStart: '2025-01-01' });
  const r = await g.gp().recordGuestVisit('X', '2026-12-05T11:00'); return [r.ok, r.remaining];
});
await run('R07b_tuesday', async () => {
  const g = guests(); await g.store.putMember({ memberId: 'X', plan: 'Flex Monthly', continuousStart: '2025-01-01' });
  const r = await g.gp().recordGuestVisit('X', '2026-12-08T11:00'); return [r.ok, r.reason, r.dayPass];
});
await run('L02_config_change', async () => {
  const g = guests('Flex Monthly', { passesPerMonth: 3, allowedDays: ['Tuesday'], eligiblePlans: ['Other'] });
  await g.store.putMember({ memberId: 'X', plan: 'Other', continuousStart: '2025-01-01' });
  const p = g.gp(); const a = await p.recordGuestVisit('X', '2026-12-08T11:00'); const b = await p.recordGuestVisit('X', '2026-12-05T11:00');
  return [a.ok, a.remaining, b.ok, b.reason];
});
await run('L02_other_plan', async () => {
  const g = guests(); await g.store.putMember({ memberId: 'X', plan: 'Standard', continuousStart: '2025-01-01' });
  const p = g.gp(); const r = await p.recordGuestVisit('X', '2026-12-05T11:00');
  const s = await G.guestPassesSection(p, g.cfgPath)('X', '2026-12');
  return [r.ok, r.reason, s.bodyHtml.slice(0, 120)];
});
await run('L02_third_weekend', async () => {
  const g = guests(); await g.store.putMember({ memberId: 'X', plan: 'Flex Monthly', continuousStart: '2025-01-01' });
  const p = g.gp(); const a = await p.recordGuestVisit('X', '2026-12-05T10:00'); const b = await p.recordGuestVisit('X', '2026-12-06T10:00'); const c = await p.recordGuestVisit('X', '2026-12-12T10:00');
  return [a.ok, b.ok, c.ok, c.reason];
});
await run('L02_midnight', async () => {
  const g = guests(); await g.store.putMember({ memberId: 'X', plan: 'Flex Monthly', continuousStart: '2025-01-01' });
  const p = g.gp();
  const fri = await p.recordGuestVisit('X', '2026-12-04T23:59'); const sat = await p.recordGuestVisit('X', '2026-12-05T00:00');
  const sun = await p.recordGuestVisit('X', '2026-12-06T23:59'); // 3rd in Dec -> refused for no passes
  const mon = await p.recordGuestVisit('X', '2026-12-07T00:00');
  // month boundary: Sat 2026-10-31 23:59 and Sun 2026-11-01 00:00
  const g2 = guests(); await g2.store.putMember({ memberId: 'Y', plan: 'Flex Monthly', continuousStart: '2025-01-01' });
  const p2 = g2.gp();
  await p2.recordGuestVisit('Y', '2026-10-24T10:00'); await p2.recordGuestVisit('Y', '2026-10-31T23:59');
  const nov = await p2.recordGuestVisit('Y', '2026-11-01T00:00');
  const oct = await p2.recordGuestVisit('Y', '2026-10-25T10:00');
  return { fri: fri.reason, sat: sat.ok, sun: [sun.ok, sun.reason], mon: mon.reason, nov1: [nov.ok, nov.remaining], octThird: oct.reason };
});
await run('L02_section', async () => {
  const g = guests(); await g.store.putMember({ memberId: 'X', plan: 'Flex Monthly', continuousStart: '2025-01-01' });
  const p = g.gp(); await p.recordGuestVisit('X', '2026-12-05T10:00');
  return /remaining this month.*1 of 2/.test((await G.guestPassesSection(p, g.cfgPath)('X', '2026-12')).bodyHtml);
});

// ---- L-03
function classes(bookings: any[], cancels: any[], rows?: any[]) {
  const d = tmp(); const cp = join(d, 'c.json'); writeFileSync(cp, JSON.stringify({ bookings, cancellations: cancels }));
  const rp = join(d, 'r.json'); if (rows) writeFileSync(rp, JSON.stringify(rows)); else copyFileSync(C.DEFAULT_R12_ROWS_PATH, rp);
  const store = C.memoryLateFeeStore();
  return { svc: C.createLateFeeService({ classes: C.standInClassesSource(cp), store, rulesPath: rp }), store, cp, rp, d };
}
const bk = (id: string, start: string) => ({ bookingId: id, memberId: 'X', className: 'Spin', startsAt: start });
const cx = (id: string, b: string, at: string) => ({ cancellationId: id, bookingId: b, memberId: 'X', cancelledAt: at });
await run('R12a_305pm', async () => {
  const c = classes([bk('b1', '2026-12-21T18:00:00-05:00')], [cx('c1', 'b1', '2026-12-21T15:05:00-05:00')]);
  const a = await c.svc.provider.chargesFor('X', '2026-12');
  const c2 = classes([bk('b1', '2026-12-08T18:00:00-05:00')], [cx('c1', 'b1', '2026-12-08T15:05:00-05:00')]);
  const b = await c2.svc.provider.chargesFor('X', '2026-12');
  return { after_golive: a.map((i: any) => i.amountCents), on_review_date_12_08: b.map((i: any) => i.amountCents) };
});
await run('R12b_1pm', async () => {
  const c = classes([bk('b1', '2026-12-21T18:00:00-05:00')], [cx('c1', 'b1', '2026-12-21T13:00:00-05:00')]);
  return (await c.svc.provider.chargesFor('X', '2026-12')).length;
});
await run('L03_rows', async () => {
  const c = classes([bk('b1', '2026-12-21T18:00:00-05:00')], [cx('c1', 'b1', '2026-12-21T13:00:00-05:00')], [
    { ruleKey: 'R-12', valueName: 'feeCents', value: 1500, effectiveFrom: '2026-01-01' }, { ruleKey: 'R-12', valueName: 'windowMinutes', value: 360, effectiveFrom: '2026-01-01' }]);
  return (await c.svc.provider.chargesFor('X', '2026-12')).map((i: any) => i.amountCents);
});
await run('L03_exact4h', async () => {
  const c = classes([bk('b1', '2026-12-21T18:00:00-05:00'), bk('b2', '2026-12-21T19:00:00-05:00')], [cx('c1', 'b1', '2026-12-21T14:00:00-05:00'), cx('c2', 'b2', '2026-12-21T15:01:00-05:00')]);
  return (await c.svc.provider.chargesFor('X', '2026-12')).map((i: any) => i.reference);
});
await run('L03_c05_valid', async () => {
  const c = classes([bk('b1', '2026-12-21T18:00:00-05:00')], [cx('c1', 'b1', '2026-12-21T15:05:00-05:00')]);
  const items = await c.svc.provider.chargesFor('X', '2026-12'); return items.map((i: any) => CH.chargeItemProblems(i));
});
await run('L03_not_twice', async () => {
  const c = classes([bk('b1', '2026-12-21T18:00:00-05:00')], [cx('c1', 'b1', '2026-12-21T15:05:00-05:00')]);
  await c.svc.provider.chargesFor('X', '2026-12'); await c.svc.section('X', '2026-12');
  const items = await c.svc.provider.chargesFor('X', '2026-12'); return items.length;
});
await run('L03_unavailable', async () => {
  const d = tmp();
  const svc = C.createLateFeeService({ classes: C.unavailableClassesSource(), store: C.memoryLateFeeStore(), rulesPath: C.DEFAULT_R12_ROWS_PATH });
  const p = await svc.provider.chargesFor('X', '2026-12').then(() => 'returned', (e: Error) => 'rejected:' + e.name);
  const s = (await svc.section('X', '2026-12')).bodyHtml; return [p, /could not be read|missing/i.test(s), s.includes('$')];
});
await run('L03_section', async () => {
  const c = classes([bk('b1', '2026-12-21T18:00:00-05:00')], [cx('c1', 'b1', '2026-12-21T15:05:00-05:00')]);
  const s = (await c.svc.section('X', '2026-12')).bodyHtml; return [s.includes('$10.00'), s.includes('Spin')];
});
await run('L03_classes_kind', () => C.CLASSES_ADAPTER_IN_USE);
await run('L03_section_writes', async () => {
  const c = classes([bk('b1', '2026-12-21T18:00:00-05:00')], [cx('c1', 'b1', '2026-12-21T15:05:00-05:00')]);
  await c.svc.section('X', '2026-12'); return (await c.store.feesFor('X', '2026-12')).length;
});

// ---- L-04
await run('R15a_expiry', () => T.computeExpiry('2026-11-02'));
await run('L04_on_expiry', async () => {
  const p = { packId: 'p', memberId: 'X', sessions: 5, purchased: '2026-11-02', used: [] };
  return [T.canUseSession(p, '2027-01-31'), T.canUseSession(p, '2027-02-01')];
});
await run('L04_section', async () => {
  const d = tmp(); const store = new M.MembershipStore(join(d, 'm'));
  await store.putMember({ memberId: 'X', plan: 'P', continuousStart: '2025-01-01' });
  const ts = T.createTrainingStore({ members: store, filePath: join(d, 'p.json') });
  await ts.recordPurchase({ memberId: 'X', sessions: 5, purchased: '2026-11-02' });
  const old = await ts.recordPurchase({ memberId: 'X', sessions: 10, purchased: '2026-06-01' });
  const s = (await T.createTrainingSection({ store: ts, members: store, today: () => '2026-12-08' })('X', '2026-12')).bodyHtml;
  return { expired: s.includes('Expired'), oldListed: s.includes('2026-06-01'), expiry: s.includes('2027-01-31'), left: s.includes('<td>5</td>') };
});
console.log(JSON.stringify(out, null, 1));
