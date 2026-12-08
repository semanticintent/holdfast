// Probe for build B. Writes only to temp folders.
import { mkdtempSync, writeFileSync, readFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const R = '../app/src';
const M = await import(`${R}/lanes/membership/index.ts`);
const G = await import(`${R}/lanes/guests/index.ts`);
const C = await import(`${R}/lanes/classes/index.ts`);
const T = await import(`${R}/lanes/training/index.ts`);
const FA = await import(`${R}/contracts/freeze-allowance/index.ts`);
const CH = await import(`${R}/contracts/charges/index.ts`);

const out: Record<string, unknown> = {};
const tmp = () => mkdtempSync(join(tmpdir(), 'probeB-'));
async function run(name: string, f: () => unknown) {
  try { out[name] = await f(); } catch (e) { out[name] = 'THROW: ' + (e as Error).message; }
}
function lane(members: any[], freezes: any[] = [], providers: any[] = []) {
  const d = tmp();
  const rulesFile = join(d, 'R-04.json'); copyFileSync(M.DEFAULT_R04_FILE, rulesFile);
  const planFeesFile = join(d, 'pf.json'); writeFileSync(planFeesFile, JSON.stringify({ plans: { P: 5000 } }));
  const payments = M.createStandInPayments();
  const l = M.createMembershipLane({ dataDir: join(d, 'm'), payments, rulesFile, planFeesFile, now: () => '2026-12-08T10:00' });
  for (const m of members) l.store.addMember(m);
  for (const f of freezes) l.store.storeFreeze(f);
  for (const p of providers) l.registerFeeProvider(p);
  return { l, payments, rulesFile, d };
}
const fixtureProvider = (items: any[]) => ({ name: 'fx', async chargesFor(m: string, b: string) { return items.filter(i => i.memberId === m && i.billingMonth === b); } });

await run('R04a_21mo_froze_july', () => {
  const { l } = lane([{ memberId: 'X', plan: 'P', continuousStart: '2025-03-01' }], [{ memberId: 'X', startDate: '2026-07-01', endDate: '2026-07-21' }]);
  const f = l.monthlyFee('X', '2026-12'); return [f.loyaltyMonths, f.discountCents > 0, f.netCents];
});
await run('R04b_11mo', () => {
  const { l } = lane([{ memberId: 'X', plan: 'P', continuousStart: '2026-01-01' }]);
  const f = l.monthlyFee('X', '2026-12'); return [f.loyaltyMonths, f.discountCents > 0, f.netCents];
});
await run('L01_boundary_exact12', () => {
  const { l } = lane([{ memberId: 'X', plan: 'P', continuousStart: '2025-12-01' }, { memberId: 'Y', plan: 'P', continuousStart: '2025-12-02' }]);
  const a = l.monthlyFee('X', '2026-12'), b = l.monthlyFee('Y', '2026-12'); return [a.loyaltyMonths, a.discountCents > 0, b.loyaltyMonths, b.discountCents > 0];
});
await run('L01_row_change', () => {
  const { l, rulesFile } = lane([{ memberId: 'X', plan: 'P', continuousStart: '2025-01-01' }]);
  writeFileSync(rulesFile, JSON.stringify([{ ruleKey: 'R-04', valueName: 'discountPercent', value: 20, effectiveFrom: '2026-01-01' }, { ruleKey: 'R-04', valueName: 'monthsThreshold', value: 24, effectiveFrom: '2026-01-01' }]));
  const a = l.monthlyFee('X', '2026-12').netCents;
  writeFileSync(rulesFile, JSON.stringify([{ ruleKey: 'R-04', valueName: 'discountPercent', value: 20, effectiveFrom: '2026-01-01' }, { ruleKey: 'R-04', valueName: 'monthsThreshold', value: 12, effectiveFrom: '2026-01-01' }]));
  return [a, l.monthlyFee('X', '2026-12').netCents];
});
await run('L01_charge_sum', async () => {
  const { l, payments } = lane([{ memberId: 'X', plan: 'P', continuousStart: '2025-01-01' }], [], [fixtureProvider([
    { memberId: 'X', billingMonth: '2026-12', kind: 'late', amountCents: 1000, reference: 'r1', chargedAt: '2026-12-03' },
    { memberId: 'X', billingMonth: '2026-12', kind: 'late', amountCents: 1000, reference: 'r2', chargedAt: '2026-12-04' },
    { memberId: 'X', billingMonth: '2026-11', kind: 'late', amountCents: 999, reference: 'r3', chargedAt: '2026-11-04' }])]);
  const r = await l.runMonthlyCharge('X', '2026-12'); return [r.status, r.record.totalCents, payments.received.length];
});
await run('L01_payments_fail', async () => {
  const { l, payments } = lane([{ memberId: 'X', plan: 'P', continuousStart: '2025-01-01' }]);
  payments.failWith('down', 'throw');
  const r = await l.runMonthlyCharge('X', '2026-12');
  const h = (await l.section('X', '2026-12')).bodyHtml;
  return [r.status, payments.received.length, l.store.chargeRecords('X', '2026-12').map((x: any) => x.status), /FAILED/.test(h)];
});
await run('L01_provider_fail', async () => {
  const { l, payments } = lane([{ memberId: 'X', plan: 'P', continuousStart: '2025-01-01' }], [], [{ name: 'f', async chargesFor() { throw new Error('x'); } }]);
  const r = await l.runMonthlyCharge('X', '2026-12'); return [r.status, payments.received.length];
});
await run('L01_unknown_plan_charge', async () => {
  const { l } = lane([{ memberId: 'X', plan: 'Q', continuousStart: '2025-01-01' }]);
  return await l.runMonthlyCharge('X', '2026-12').then((r: any) => r.status, (e: Error) => 'THROW ' + e.message);
});
await run('L01_payments_kind', () => M.createStandInPayments().kind);
await run('L01_refused_freeze_not_stored', () => {
  const { l } = lane([{ memberId: 'X', plan: 'P', continuousStart: '2025-01-01' }], [{ memberId: 'X', startDate: '2026-07-01', endDate: '2026-07-21' }]);
  const r = l.requestFreeze({ memberId: 'X', startDate: '2026-08-01', endDate: '2026-08-07' });
  let bad; try { bad = l.requestFreeze({ memberId: 'X', startDate: 'garbage', endDate: '2026-08-07' }); } catch (e) { bad = 'THROW ' + (e as Error).message; }
  return [r, bad, l.store.getFreezes('X').length];
});
await run('R09a_3wk_july_none_left', () => {
  const fr = [{ memberId: 'X', startDate: '2026-07-01', endDate: '2026-07-21' }];
  return [FA.weeksRemaining(fr, 2026), FA.checkFreezeRequest(fr, { memberId: 'X', startDate: '2026-12-01', endDate: '2026-12-01' }), FA.checkFreezeRequest(fr, { memberId: 'X', startDate: '2027-01-01', endDate: '2027-01-07' })];
});
await run('R09b_4th_week', () => FA.checkFreezeRequest([{ memberId: 'X', startDate: '2026-07-01', endDate: '2026-07-21' }], { memberId: 'X', startDate: '2026-08-01', endDate: '2026-08-07' }));
await run('L01_section', async () => {
  const { l } = lane([{ memberId: 'X', plan: 'P', continuousStart: '2025-01-01' }], [{ memberId: 'X', startDate: '2026-07-01', endDate: '2026-07-07' }], [fixtureProvider([
    { memberId: 'X', billingMonth: '2026-12', kind: 'late', amountCents: 1000, reference: 'r1', chargedAt: '2026-12-03' }])]);
  const h = (await l.section('X', '2026-12')).bodyHtml;
  return { fee: h.includes('$45.00'), discount: /10% loyalty/.test(h), latefee: h.includes('$10.00'), freeze: /2 weeks of 3/.test(h) };
});
await run('L01_latefee_after_charge', async () => {
  const items: any[] = [];
  const { l } = lane([{ memberId: 'X', plan: 'P', continuousStart: '2025-01-01' }], [], [fixtureProvider(items)]);
  const r1 = await l.runMonthlyCharge('X', '2026-12');
  items.push({ memberId: 'X', billingMonth: '2026-12', kind: 'late', amountCents: 1000, reference: 'late', chargedAt: '2026-12-20' });
  const r2 = await l.runMonthlyCharge('X', '2026-12');
  const r3 = await l.runMonthlyCharge('X', '2027-01');
  const h = (await l.section('X', '2026-12')).bodyHtml;
  return [r1.status, r1.record.totalCents, r2.status, r3.status, r3.record.totalCents, 'section shows late fee as charged-this-month:', h.includes('late') && h.includes('Charged $45.00')];
});
await run('L01_charge_before_month', async () => {
  const { l } = lane([{ memberId: 'X', plan: 'P', continuousStart: '2025-01-01' }]);
  return (await l.runMonthlyCharge('X', '2027-06')).status;
});

// ---- L-02
function guests(cfg?: any) {
  const d = tmp();
  const ml = lane([]).l;
  const cfgPath = join(d, 'g.json'); copyFileSync(G.DEFAULT_GUEST_CONFIG_FILE, cfgPath);
  if (cfg) writeFileSync(cfgPath, JSON.stringify({ ...JSON.parse(readFileSync(cfgPath, 'utf8')), ...cfg }));
  return { ml, cfgPath, g: G.createGuestLane({ dataDir: join(d, 'g'), members: ml.reader, configFile: cfgPath }) };
}
await run('R07a_saturday', () => {
  const x = guests(); x.ml.store.addMember({ memberId: 'X', plan: 'Flex Monthly', continuousStart: '2025-01-01' });
  const r = x.g.recordGuestVisit({ memberId: 'X', at: '2026-12-05T11:00', guestName: 'g' }); return [r.accepted, r.passesLeft];
});
await run('R07b_tuesday', () => {
  const x = guests(); x.ml.store.addMember({ memberId: 'X', plan: 'Flex Monthly', continuousStart: '2025-01-01' });
  const r = x.g.recordGuestVisit({ memberId: 'X', at: '2026-12-08T11:00', guestName: 'g' }); return [r.accepted, r.reason, r.dayPassOffer];
});
await run('L02_config_change', () => {
  const x = guests({ passesPerMonth: 3, allowedDays: ['Tuesday'], eligiblePlans: ['Other'] });
  x.ml.store.addMember({ memberId: 'X', plan: 'Other', continuousStart: '2025-01-01' });
  const a = x.g.recordGuestVisit({ memberId: 'X', at: '2026-12-08T11:00', guestName: 'g' }); const b = x.g.recordGuestVisit({ memberId: 'X', at: '2026-12-05T11:00', guestName: 'g' });
  return [a.accepted, a.passesLeft, b.accepted, b.reason];
});
await run('L02_other_plan', async () => {
  const x = guests(); x.ml.store.addMember({ memberId: 'X', plan: 'Standard', continuousStart: '2025-01-01' });
  const r = x.g.recordGuestVisit({ memberId: 'X', at: '2026-12-05T11:00', guestName: 'g' });
  return [r.accepted, r.reason, (await x.g.section('X', '2026-12')).bodyHtml.slice(0, 140)];
});
await run('L02_third_weekend', () => {
  const x = guests(); x.ml.store.addMember({ memberId: 'X', plan: 'Flex Monthly', continuousStart: '2025-01-01' });
  const v = (at: string) => x.g.recordGuestVisit({ memberId: 'X', at, guestName: 'g' });
  const a = v('2026-12-05T10:00'), b = v('2026-12-06T10:00'), c = v('2026-12-12T10:00'); return [a.accepted, b.accepted, c.accepted, c.reason];
});
await run('L02_midnight', () => {
  const x = guests(); x.ml.store.addMember({ memberId: 'X', plan: 'Flex Monthly', continuousStart: '2025-01-01' }); x.ml.store.addMember({ memberId: 'Y', plan: 'Flex Monthly', continuousStart: '2025-01-01' });
  const v = (m: string, at: string) => x.g.recordGuestVisit({ memberId: m, at, guestName: 'g' });
  const fri = v('X', '2026-12-04T23:59'), sat = v('X', '2026-12-05T00:00'), sun = v('X', '2026-12-06T23:59'), mon = v('X', '2026-12-07T00:00');
  v('Y', '2026-10-24T10:00'); v('Y', '2026-10-31T23:59'); const nov = v('Y', '2026-11-01T00:00'); const oct = v('Y', '2026-10-25T10:00');
  let secs; try { secs = v('Y', '2026-11-07T10:00:00'); } catch (e) { secs = 'THROW ' + (e as Error).message; }
  return { fri: fri.reason, sat: sat.accepted, sun: sun.accepted, mon: mon.reason, nov1: [nov.accepted, nov.passesLeft], octThird: oct.reason, withSeconds: secs };
});
await run('L02_section', async () => {
  const x = guests(); x.ml.store.addMember({ memberId: 'X', plan: 'Flex Monthly', continuousStart: '2025-01-01' });
  x.g.recordGuestVisit({ memberId: 'X', at: '2026-12-05T10:00', guestName: 'g' });
  return /remaining this month.*1 of 2/.test((await x.g.section('X', '2026-12')).bodyHtml);
});

// ---- L-03
function classes(cancels: any[], rows?: any[]) {
  const d = tmp(); const rp = join(d, 'r.json'); if (rows) writeFileSync(rp, JSON.stringify(rows)); else copyFileSync(C.DEFAULT_R12_FILE, rp);
  const sc = C.createStandInClasses(cancels);
  return { sc, d, lane: C.createClassesLane({ dataDir: join(d, 'c'), classes: sc, rulesFile: rp }) };
}
const cx = (b: string, start: string | undefined, at: string) => ({ bookingId: b, memberId: 'X', className: 'Spin', classStart: start, cancelledAt: at });
await run('R12a_305pm', async () => {
  const a = classes([cx('b1', '2026-12-08T18:00', '2026-12-08T15:05')]).lane; return (await a.feeProvider.chargesFor('X', '2026-12')).map((i: any) => i.amountCents);
});
await run('R12b_1pm', async () => (await classes([cx('b1', '2026-12-08T18:00', '2026-12-08T13:00')]).lane.feeProvider.chargesFor('X', '2026-12')).length);
await run('L03_rows', async () => {
  const c = classes([cx('b1', '2026-12-08T18:00', '2026-12-08T13:00')], [
    { ruleKey: 'R-12', valueName: 'feeCents', value: 1500, effectiveFrom: '2026-01-01' }, { ruleKey: 'R-12', valueName: 'windowMinutes', value: 360, effectiveFrom: '2026-01-01' }]);
  return (await c.lane.feeProvider.chargesFor('X', '2026-12')).map((i: any) => i.amountCents);
});
await run('L03_exact4h', async () => {
  const c = classes([cx('b1', '2026-12-08T18:00', '2026-12-08T14:00'), cx('b2', '2026-12-08T19:00', '2026-12-08T15:01')]);
  return (await c.lane.feeProvider.chargesFor('X', '2026-12')).map((i: any) => i.reference);
});
await run('L03_c05_valid', async () => {
  const items = await classes([cx('b1', '2026-12-08T18:00', '2026-12-08T15:05')]).lane.feeProvider.chargesFor('X', '2026-12');
  return CH.validateProviderAnswer(items, 'X', '2026-12');
});
await run('L03_not_twice', async () => {
  const c = classes([cx('b1', '2026-12-08T18:00', '2026-12-08T15:05')]);
  await c.lane.feeProvider.chargesFor('X', '2026-12'); await c.lane.section('X', '2026-12'); c.sc.add(cx('b1', '2026-12-08T18:00', '2026-12-08T15:05'));
  return (await c.lane.feeProvider.chargesFor('X', '2026-12')).length;
});
await run('L03_unavailable', async () => {
  const c = classes([]); c.sc.setAvailable(false);
  const p = await c.lane.feeProvider.chargesFor('X', '2026-12').then(() => 'returned', (e: Error) => 'rejected:' + e.message);
  const s = (await c.lane.section('X', '2026-12')).bodyHtml; return [p, /missing/i.test(s), s];
});
await run('L03_missing_booking', async () => {
  const c = classes([cx('b1', undefined, '2026-12-08T15:05')]);
  return [(await c.lane.feeProvider.chargesFor('X', '2026-12')).length, /missing/i.test((await c.lane.section('X', '2026-12')).bodyHtml)];
});
await run('L03_section', async () => {
  const s = (await classes([cx('b1', '2026-12-08T18:00', '2026-12-08T15:05')]).lane.section('X', '2026-12')).bodyHtml; return [s.includes('$10.00'), s.includes('Spin')];
});
await run('L03_classes_kind', () => C.createStandInClasses().kind);
await run('L03_pre2026', async () => {
  const c = classes([cx('b1', '2025-12-08T18:00', '2025-12-08T15:05')]);
  return await c.lane.feeProvider.chargesFor('X', '2025-12').then((x: any) => x.length, (e: Error) => 'THROW ' + e.message);
});

// ---- L-04
await run('R15a_expiry', () => T.packExpiry('2026-11-02'));
await run('L04_on_expiry', () => [T.usableOn('2027-01-31', '2026-11-02', '2027-01-31'), T.usableOn('2027-02-01', '2026-11-02', '2027-01-31')]);
await run('L04_section', async () => {
  const ml = lane([{ memberId: 'X', plan: 'P', continuousStart: '2025-01-01' }]).l; const d = tmp();
  const tl = T.createTrainingLane({ dataDir: join(d, 't'), members: ml.reader, today: () => '2026-12-08' });
  tl.recordPurchase({ packId: 'a', memberId: 'X', sessions: 5, purchaseDate: '2026-11-02' });
  tl.recordPurchase({ packId: 'b', memberId: 'X', sessions: 10, purchaseDate: '2026-06-01' });
  const s = (await tl.section('X', '2026-12')).bodyHtml;
  return { expired: s.includes('Expired'), oldListed: s.includes('2026-06-01'), expiry: s.includes('2027-01-31'), left: s.includes('5 of 5') };
});
console.log(JSON.stringify(out, null, 1));
