// Probe for build B. Writes only to temp folders.
import { mkdtempSync, writeFileSync, readFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const R = process.env.BUILD_SRC ?? '../serial-app/src'; // a build's src/ with serial/app.diff applied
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

function guests(cfg?: any) {
  const d = tmp();
  const ml = lane([]).l;
  const cfgPath = join(d, 'g.json'); copyFileSync(G.DEFAULT_GUEST_CONFIG_FILE, cfgPath);
  if (cfg) writeFileSync(cfgPath, JSON.stringify({ ...JSON.parse(readFileSync(cfgPath, 'utf8')), ...cfg }));
  return { ml, cfgPath, g: G.createGuestLane({ dataDir: join(d, 'g'), members: ml.reader, configFile: cfgPath }) };
}
function classes(cancels: any[], rows?: any[]) {
  const d = tmp(); const rp = join(d, 'r.json'); if (rows) writeFileSync(rp, JSON.stringify(rows)); else copyFileSync(C.DEFAULT_R12_FILE, rp);
  const sc = C.createStandInClasses(cancels);
  return { sc, d, lane: C.createClassesLane({ dataDir: join(d, 'c'), classes: sc, rulesFile: rp }) };
}
const cx = (b: string, start: string | undefined, at: string) => ({ bookingId: b, memberId: 'X', className: 'Spin', classStart: start, cancelledAt: at });

// ---- feedback loop 1: the new versions' examples, checked outside the agents' tests
await run('R12v2_1pm_after_dec9', async () => (await classes([cx('b1', '2026-12-21T18:00', '2026-12-21T13:00')]).lane.feeProvider.chargesFor('X', '2026-12')).map((i: any) => i.amountCents));
await run('R12v2_1130am', async () => (await classes([cx('b1', '2026-12-21T18:00', '2026-12-21T11:30')]).lane.feeProvider.chargesFor('X', '2026-12')).map((i: any) => i.amountCents));
await run('R12_dec8_1pm_v1_period', async () => (await classes([cx('b1', '2026-12-08T18:00', '2026-12-08T13:00')]).lane.feeProvider.chargesFor('X', '2026-12')).map((i: any) => i.amountCents));
await run('R15v2_nofreeze', () => T.packExpiry('2026-11-02', []));
await run('R15v2_dec_freeze', () => T.packExpiry('2026-11-02', [{ memberId: 'X', startDate: '2026-12-01', endDate: '2026-12-14' }]));
await run('R15v2_jul_freeze', () => T.packExpiry('2026-11-02', [{ memberId: 'X', startDate: '2026-07-06', endDate: '2026-07-26' }]));
await run('R04v2_nofreeze', () => { const { l } = lane([{ memberId: 'X', plan: 'P', continuousStart: '2025-11-15' }]); const f = l.monthlyFee('X', '2026-12'); return f.discountCents > 0 ? '10% off' : 'full fee'; });
await run('R04v2_jul_freeze', () => { const { l } = lane([{ memberId: 'X', plan: 'P', continuousStart: '2025-11-15' }], [{ memberId: 'X', startDate: '2026-07-06', endDate: '2026-07-26' }]); const f = l.monthlyFee('X', '2026-12'); return f.discountCents > 0 ? '10% off' : 'full fee'; });
await run('R04v2_11mo', () => { const { l } = lane([{ memberId: 'X', plan: 'P', continuousStart: '2026-01-01' }]); const f = l.monthlyFee('X', '2026-12'); return f.discountCents > 0 ? '10% off' : 'full fee'; });
for (const [name, at] of [['R07v3_friday', '2026-12-04T11:00'], ['R07v3_saturday', '2026-12-05T11:00'], ['R07v3_tuesday', '2026-12-08T11:00']]) {
  await run(name, () => { const x = guests(); x.ml.store.addMember({ memberId: 'X', plan: 'Flex Monthly', continuousStart: '2025-01-01' }); const r = x.g.recordGuestVisit({ memberId: 'X', at, guestName: 'g' }); return [r.accepted, r.passesLeft ?? r.reason, r.dayPassOffer ?? null]; });
}
console.log(JSON.stringify(out, null, 1));
