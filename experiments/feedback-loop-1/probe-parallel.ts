// Probe for build A. Writes only to temp folders.
import { mkdtempSync, writeFileSync, readFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const R = process.env.BUILD_SRC ?? '../parallel-app/src'; // a build's src/ with parallel/app.diff applied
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
function guests(plan = 'Flex Monthly', cfg?: any) {
  const d = tmp();
  const store = new M.MembershipStore(join(d, 'm'));
  const cfgPath = join(d, 'g.json'); copyFileSync(G.DEFAULT_CONFIG_PATH, cfgPath);
  if (cfg) writeFileSync(cfgPath, JSON.stringify({ ...JSON.parse(readFileSync(cfgPath, 'utf8')), ...cfg }));
  return { store, cfgPath, gp: () => G.createGuestPasses({ members: store, store: G.memoryVisitStore(), configPath: cfgPath }), plan };
}
function classes(bookings: any[], cancels: any[], rows?: any[]) {
  const d = tmp(); const cp = join(d, 'c.json'); writeFileSync(cp, JSON.stringify({ bookings, cancellations: cancels }));
  const rp = join(d, 'r.json'); if (rows) writeFileSync(rp, JSON.stringify(rows)); else copyFileSync(C.DEFAULT_R12_ROWS_PATH, rp);
  const store = C.memoryLateFeeStore();
  return { svc: C.createLateFeeService({ classes: C.standInClassesSource(cp), store, rulesPath: rp }), store, cp, rp, d };
}
const bk = (id: string, start: string) => ({ bookingId: id, memberId: 'X', className: 'Spin', startsAt: start });
const cx = (id: string, b: string, at: string) => ({ cancellationId: id, bookingId: b, memberId: 'X', cancelledAt: at });

// ---- feedback loop 1: the new versions' examples, checked outside the agents' tests
await run('R12v2_1pm', async () => { const c = classes([bk('b1', '2026-12-21T18:00:00-05:00')], [cx('c1', 'b1', '2026-12-21T13:00:00-05:00')]); return (await c.svc.provider.chargesFor('X', '2026-12')).map((i: any) => i.amountCents); });
await run('R12v2_1130am', async () => { const c = classes([bk('b1', '2026-12-21T18:00:00-05:00')], [cx('c1', 'b1', '2026-12-21T11:30:00-05:00')]); return (await c.svc.provider.chargesFor('X', '2026-12')).map((i: any) => i.amountCents); });
await run('R12_dec8_305pm_before_golive', async () => { const c = classes([bk('b1', '2026-12-08T18:00:00-05:00')], [cx('c1', 'b1', '2026-12-08T15:05:00-05:00')]); return (await c.svc.provider.chargesFor('X', '2026-12')).map((i: any) => i.amountCents); });
await run('R15v2_nofreeze', () => T.computeExpiry('2026-11-02', []));
await run('R15v2_dec_freeze', () => T.computeExpiry('2026-11-02', [{ memberId: 'X', start: '2026-12-01', end: '2026-12-14' }]));
await run('R15v2_jul_freeze', () => T.computeExpiry('2026-11-02', [{ memberId: 'X', start: '2026-07-06', end: '2026-07-26' }]));
const fee = async (since: string, freezes: any[]) => { const e = env([{ memberId: 'X', plan: 'P', continuousStart: since }], freezes); await seed(e); const f = M.monthlyFee(await e.store.getMember('X'), await e.store.getFreezes('X'), '2026-12', e.deps.paths); return f.discountApplied ? '10% off' : 'full fee'; };
await run('R04v2_nofreeze', () => fee('2025-11-15', []));
await run('R04v2_jul_freeze', () => fee('2025-11-15', [{ memberId: 'X', start: '2026-07-06', end: '2026-07-26' }]));
await run('R04v2_11mo', () => fee('2026-01-01', []));
for (const [name, at] of [['R07v3_friday', '2026-12-04T11:00'], ['R07v3_saturday', '2026-12-05T11:00'], ['R07v3_tuesday', '2026-12-08T11:00']]) {
  await run(name, async () => { const g = guests(); await g.store.putMember({ memberId: 'X', plan: 'Flex Monthly', continuousStart: '2025-01-01' }); const r = await g.gp().recordGuestVisit('X', at); return [r.ok, r.remaining ?? r.reason, r.dayPass ?? null]; });
}
console.log(JSON.stringify(out, null, 1));
