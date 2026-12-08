import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as pathJoin, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixtureMemberReader, TEST_PLAN_A } from '../../contracts/members/fixtures.ts';
import type { Freeze, Member } from '../../contracts/members/index.ts';
import {
  PACK_EXPIRY_DAYS,
  SESSION_ON_EXPIRY_DATE,
  FREEZE_MOVES_EXPIRY,
  TRAINING_POLICY,
  computeExpiry,
  canUseSession,
  packStatus,
  createTrainingStore,
  createTrainingSection,
  TRAINING_SECTION_ID,
  type TrainingPack,
  type TrainingPolicy,
} from './index.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const MEMBERS: Member[] = [
  { memberId: 'TEST-T-001', plan: TEST_PLAN_A, continuousStart: '2025-01-01' },
  { memberId: 'TEST-T-002', plan: TEST_PLAN_A, continuousStart: '2025-01-01' },
];
const FREEZES: Freeze[] = [{ memberId: 'TEST-T-001', start: '2026-12-01', end: '2026-12-07' }];
const reader = fixtureMemberReader(MEMBERS, FREEZES);
const pack = (over: Partial<TrainingPack> = {}): TrainingPack => ({
  packId: 'TEST-P', memberId: 'TEST-T-001', sessions: 5, purchased: '2026-11-02', used: [], ...over,
});

let dir: string;
before(() => { dir = mkdtempSync(pathJoin(tmpdir(), 'training-test-')); });
after(() => { rmSync(dir, { recursive: true, force: true }); });
let n = 0;
const tempFile = () => pathJoin(dir, `packs-${++n}.json`);

describe('R-15 example', () => {
  it('5-pack bought 2 Nov 2026 expires 31 Jan 2027', async () => {
    assert.equal(computeExpiry('2026-11-02'), '2027-01-31');
    const store = createTrainingStore({ filePath: tempFile(), members: reader });
    const p = await store.recordPurchase({ memberId: 'TEST-T-001', sessions: 5, purchased: '2026-11-02' });
    const section = createTrainingSection({ store, members: reader, today: () => '2026-12-08' });
    const block = await section('TEST-T-001', '2026-12');
    assert.equal(p.sessions, 5);
    assert.match(block.bodyHtml, /<td>2026-11-02<\/td><td>5<\/td><td>5<\/td><td>2027-01-31<\/td><td>Active<\/td>/);
  });
});

describe('check: expiry length is a single named value in the lane', () => {
  it('PACK_EXPIRY_DAYS is 90 and is the value the policy and computeExpiry use', () => {
    assert.equal(PACK_EXPIRY_DAYS, 90);
    assert.equal(TRAINING_POLICY.expiryDays, PACK_EXPIRY_DAYS);
    assert.equal(computeExpiry('2026-01-01'), '2026-04-01'); // 90 days
  });
  it('a different expiry length changes expiry everywhere through the policy alone', () => {
    const p60: TrainingPolicy = { ...TRAINING_POLICY, expiryDays: 60 };
    assert.equal(computeExpiry('2026-11-02', [], p60), '2027-01-01');
    assert.equal(packStatus(pack(), '2027-01-15', [], p60), 'expired');
    assert.equal(packStatus(pack(), '2027-01-15'), 'active');
  });
  it('no other lane source file holds the number 90 or its own day count', () => {
    const files = readdirSync(HERE).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && f !== 'config.ts');
    for (const f of files) {
      const src = readFileSync(pathJoin(HERE, f), 'utf8');
      assert.doesNotMatch(src, /\b90\b/, `${f} must not hard-code the expiry length`);
    }
  });
});

describe('check: a session used on the expiry date is accepted or refused as chosen, kept in one place', () => {
  it('the choice is the one named value SESSION_ON_EXPIRY_DATE = accepted', () => {
    assert.equal(SESSION_ON_EXPIRY_DATE, 'accepted');
    assert.equal(TRAINING_POLICY.sessionOnExpiryDate, SESSION_ON_EXPIRY_DATE);
  });
  it('on the expiry date a session is accepted; the day after it is refused', () => {
    assert.deepEqual(canUseSession(pack(), '2027-01-31'), { ok: true });
    assert.deepEqual(canUseSession(pack(), '2027-02-01'), { ok: false, reason: 'expired' });
    assert.equal(packStatus(pack(), '2027-01-31'), 'active');
    assert.equal(packStatus(pack(), '2027-02-01'), 'expired');
  });
  it('flipping only the policy value refuses on the expiry date', () => {
    const refused: TrainingPolicy = { ...TRAINING_POLICY, sessionOnExpiryDate: 'refused' };
    assert.deepEqual(canUseSession(pack(), '2027-01-31', [], refused), { ok: false, reason: 'expired' });
    assert.deepEqual(canUseSession(pack(), '2027-01-30', [], refused), { ok: true });
  });
  it('the store applies the same boundary when recording a session', async () => {
    const store = createTrainingStore({ filePath: tempFile(), members: reader });
    const p = await store.recordPurchase({ memberId: 'TEST-T-001', sessions: 5, purchased: '2026-11-02' });
    assert.deepEqual(await store.useSession(p.packId, '2027-01-31'), { ok: true });
    assert.deepEqual(await store.useSession(p.packId, '2027-02-01'), { ok: false, reason: 'expired' });
    const [stored] = await store.listPacks('TEST-T-001');
    assert.deepEqual(stored?.used, ['2027-01-31']);
  });
});

describe('check: expired packs are shown as expired, not hidden', () => {
  it('an expired pack stays in the list with status Expired, beside an active one', async () => {
    const store = createTrainingStore({ filePath: tempFile(), members: reader });
    await store.recordPurchase({ memberId: 'TEST-T-001', sessions: 10, purchased: '2026-06-01' });
    await store.recordPurchase({ memberId: 'TEST-T-001', sessions: 5, purchased: '2026-11-02' });
    const block = await createTrainingSection({ store, members: reader, today: () => '2026-12-08' })('TEST-T-001', '2026-12');
    assert.equal((block.bodyHtml.match(/<tr><td>/g) ?? []).length, 2);
    assert.match(block.bodyHtml, /<td>2026-06-01<\/td><td>10<\/td><td>10<\/td><td>2026-08-30<\/td><td>Expired<\/td>/);
    assert.match(block.bodyHtml, /<td>2026-11-02<\/td>.*<td>Active<\/td>/);
  });
  it('expired wins over used-up', () => {
    const full = pack({ used: ['2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07'] });
    assert.equal(packStatus(full, '2026-12-01'), 'used-up');
    assert.equal(packStatus(full, '2027-02-01'), 'expired');
  });
});

describe('check: account section lists each pack with sessions left and expiry date', () => {
  it('one row per pack with pack size, sessions left and expiry', async () => {
    const store = createTrainingStore({ filePath: tempFile(), members: reader });
    const a = await store.recordPurchase({ memberId: 'TEST-T-001', sessions: 5, purchased: '2026-11-02' });
    await store.recordPurchase({ memberId: 'TEST-T-001', sessions: 10, purchased: '2026-12-01' });
    await store.recordPurchase({ memberId: 'TEST-T-002', sessions: 3, purchased: '2026-12-01' });
    await store.useSession(a.packId, '2026-11-10');
    await store.useSession(a.packId, '2026-11-17');
    const block = await createTrainingSection({ store, members: reader, today: () => '2026-12-08' })('TEST-T-001', '2026-12');
    assert.equal(block.id, TRAINING_SECTION_ID);
    assert.match(block.bodyHtml, /<th scope="col">Sessions left<\/th><th scope="col">Expires<\/th>/);
    assert.match(block.bodyHtml, /<td>2026-11-02<\/td><td>5<\/td><td>3<\/td><td>2027-01-31<\/td><td>Active<\/td>/);
    assert.match(block.bodyHtml, /<td>2026-12-01<\/td><td>10<\/td><td>10<\/td><td>2027-03-01<\/td><td>Active<\/td>/);
    assert.equal((block.bodyHtml.match(/<tr><td>/g) ?? []).length, 2, 'other members’ packs not shown');
  });
  it('a member with no packs sees "No training packs."', async () => {
    const store = createTrainingStore({ filePath: tempFile(), members: reader });
    const block = await createTrainingSection({ store, members: reader, today: () => '2026-12-08' })('TEST-T-002', '2026-12');
    assert.match(block.bodyHtml, /<p>No training packs\.<\/p>/);
  });
  it('unknown member or unreadable data gives a missing notice, not a throw', async () => {
    const store = createTrainingStore({ filePath: tempFile(), members: reader });
    const s = createTrainingSection({ store, members: reader, today: () => '2026-12-08' });
    assert.match((await s('TEST-NOPE<b>', '2026-12')).bodyHtml, /notice-missing.*TEST-NOPE&lt;b&gt;/);
    const broken = { ...store, listPacks: async () => { throw new Error('down'); } };
    const b = await createTrainingSection({ store: broken, members: reader, today: () => '2026-12-08' })('TEST-T-001', '2026-12');
    assert.match(b.bodyHtml, /Training pack data is unavailable/);
  });
});

describe('plan question: does a freeze move the expiry date (R-15 open)', () => {
  it('chosen: expiry stays the same; freezes are not even read', async () => {
    assert.equal(FREEZE_MOVES_EXPIRY, false);
    assert.equal(computeExpiry('2026-11-02', FREEZES), '2027-01-31');
    const store = createTrainingStore({ filePath: tempFile(), members: reader });
    assert.deepEqual(await store.freezesForExpiry('TEST-T-001'), []);
  });
  it('alternative (policy flipped): expiry moves later by the freeze days inside the pack life', async () => {
    const moves: TrainingPolicy = { ...TRAINING_POLICY, freezeMovesExpiry: true };
    assert.equal(computeExpiry('2026-11-02', FREEZES, moves), '2027-02-07');
    assert.equal(computeExpiry('2026-12-08', FREEZES, moves), '2027-03-08'); // freeze before purchase: no effect
    // a freeze just after the base expiry falls inside the life once an earlier freeze extends it
    const chain: Freeze[] = [...FREEZES, { memberId: 'TEST-T-001', start: '2027-02-03', end: '2027-02-04' }];
    assert.equal(computeExpiry('2026-11-02', chain, moves), '2027-02-09');
    const store = createTrainingStore({ filePath: tempFile(), members: reader, policy: moves });
    const p = await store.recordPurchase({ memberId: 'TEST-T-001', sessions: 5, purchased: '2026-11-02' });
    assert.deepEqual(await store.useSession(p.packId, '2027-02-07'), { ok: true });
  });
});

describe('store', () => {
  it('rejects bad purchases and unknown packs, and refuses when sessions run out', async () => {
    const store = createTrainingStore({ filePath: tempFile(), members: reader });
    await assert.rejects(store.recordPurchase({ memberId: 'TEST-NOPE', sessions: 5, purchased: '2026-11-02' }), /unknown member/);
    await assert.rejects(store.recordPurchase({ memberId: 'TEST-T-001', sessions: 0, purchased: '2026-11-02' }), /positive/);
    await assert.rejects(store.recordPurchase({ memberId: 'TEST-T-001', sessions: 5, purchased: '2026-02-30' }), /ISO/);
    assert.deepEqual(await store.useSession('TEST-NOPE', '2026-11-02'), { ok: false, reason: 'unknown-pack' });
    const p = await store.recordPurchase({ memberId: 'TEST-T-001', sessions: 1, purchased: '2026-11-02' });
    assert.deepEqual(await store.useSession(p.packId, '2026-11-01'), { ok: false, reason: 'before-purchase' });
    assert.deepEqual(await store.useSession(p.packId, '2026-11-02'), { ok: true });
    assert.deepEqual(await store.useSession(p.packId, '2026-11-03'), { ok: false, reason: 'no-sessions-left' });
  });
  it('persists to its file and returns copies', async () => {
    const file = tempFile();
    const s1 = createTrainingStore({ filePath: file, members: reader });
    await s1.recordPurchase({ memberId: 'TEST-T-001', sessions: 5, purchased: '2026-11-02' });
    const s2 = createTrainingStore({ filePath: file, members: reader });
    const [p] = await s2.listPacks('TEST-T-001');
    assert.equal(p?.sessions, 5);
    p!.used.push('2026-11-03');
    assert.deepEqual((await s2.listPacks('TEST-T-001'))[0]?.used, []);
  });
});
