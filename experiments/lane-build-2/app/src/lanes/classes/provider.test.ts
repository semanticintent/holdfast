import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { ChargesUnavailableError } from '../../contracts/charges/index.ts';
import { assertProviderItems } from '../../contracts/charges/conformance.ts';
import { unavailableClassesSource } from './classes-source.ts';
import { at, booking, cancellation, M1, M2, workspace } from './test-helpers.ts';

const MONTH = '2026-12';

function spinWorkspace() {
  return workspace(
    [
      booking('TEST-B-LATE', at('18:00')),
      booking('TEST-B-EARLY', at('18:00', '2026-12-22')),
      booking('TEST-B-M2', at('18:00'), M2),
      booking('TEST-B-JAN', at('09:00', '2027-01-04')),
    ],
    [
      cancellation('TEST-C-LATE', 'TEST-B-LATE', at('15:05')),
      cancellation('TEST-C-EARLY', 'TEST-B-EARLY', at('13:00', '2026-12-22')),
      cancellation('TEST-C-M2', 'TEST-B-M2', at('17:00'), M2),
      cancellation('TEST-C-JAN', 'TEST-B-JAN', at('08:00', '2027-01-04')),
    ],
  );
}

test('provider returns C-05 items that pass the C-05 contract checks (R-12 examples: late $10, early none)', async () => {
  const ws = spinWorkspace();
  const items = await ws.make().provider.chargesFor(M1, MONTH);
  assertProviderItems(items, M1, MONTH);
  assert.equal(items.length, 1);
  assert.deepEqual(items[0], {
    memberId: M1, billingMonth: MONTH, kind: 'late-cancellation-fee', amountCents: 1000,
    reference: 'TEST-C-LATE', chargedAt: at('15:05'),
  });
});

test('provider returns only that member and month; [] when none', async () => {
  const ws = spinWorkspace();
  const svc = ws.make();
  const m2 = await svc.provider.chargesFor(M2, MONTH);
  assertProviderItems(m2, M2, MONTH);
  assert.deepEqual(m2.map((i) => i.reference), ['TEST-C-M2']);
  const jan = await svc.provider.chargesFor(M1, '2027-01');
  assertProviderItems(jan, M1, '2027-01');
  assert.deepEqual(jan.map((i) => i.reference), ['TEST-C-JAN']);
  assert.deepEqual(await svc.provider.chargesFor('TEST-M-NOBODY', MONTH), []);
});

test('a cancellation already recorded is not charged twice (repeat calls, new service instances)', async () => {
  const ws = spinWorkspace();
  await ws.make().provider.chargesFor(M1, MONTH);
  await ws.make().provider.chargesFor(M1, MONTH);
  const items = await ws.make().provider.chargesFor(M1, MONTH);
  assert.equal(items.length, 1);
  const stored = JSON.parse(readFileSync(ws.storePath, 'utf8')) as unknown[];
  assert.equal(stored.filter((f) => (f as { memberId: string }).memberId === M1).length, 1);
});

test('the same cancellation reported twice by Classes, or a second cancellation of the same booking, is charged once', async () => {
  const ws = workspace(
    [booking('TEST-B-1', at('18:00'))],
    [
      cancellation('TEST-C-1', 'TEST-B-1', at('15:05')),
      cancellation('TEST-C-1', 'TEST-B-1', at('15:05')),
      cancellation('TEST-C-1b', 'TEST-B-1', at('15:10')),
    ],
  );
  const items = await ws.make().provider.chargesFor(M1, MONTH);
  assertProviderItems(items, M1, MONTH);
  assert.deepEqual(items.map((i) => i.reference), ['TEST-C-1']);
});

test('a recorded fee keeps its amount when the rule row changes later', async () => {
  const ws = spinWorkspace();
  await ws.make().provider.chargesFor(M1, MONTH);
  writeFileSync(ws.rulesPath, JSON.stringify([
    { ruleKey: 'R-12', valueName: 'feeCents', value: 2500, effectiveFrom: '2026-12-18' },
    { ruleKey: 'R-12', valueName: 'windowMinutes', value: 240, effectiveFrom: '2026-12-18' },
  ]));
  const items = await ws.make().provider.chargesFor(M1, MONTH);
  assert.deepEqual(items.map((i) => i.amountCents), [1000]);
});

test('cancellations before R-12 goes live (2026-12-18) are not charged', async () => {
  const ws = workspace([booking('TEST-B-OLD', at('18:00', '2026-12-10'))], [cancellation('TEST-C-OLD', 'TEST-B-OLD', at('17:00', '2026-12-10'))]);
  assert.deepEqual(await ws.make().provider.chargesFor(M1, MONTH), []);
});

test('a cancellation whose booking Classes cannot find gets no fee', async () => {
  const ws = workspace([], [cancellation('TEST-C-ORPHAN', 'TEST-B-GONE', at('15:05'))]);
  const svc = ws.make();
  assert.deepEqual(await svc.provider.chargesFor(M1, MONTH), []);
  const a = await svc.assess(M1, MONTH);
  assert.deepEqual(a.missingBookings.map((c) => c.cancellationId), ['TEST-C-ORPHAN']);
});

test('Classes unavailable: provider throws ChargesUnavailableError, invents no fee and records nothing', async () => {
  const ws = spinWorkspace();
  const svc = ws.make(unavailableClassesSource('stand-in'));
  await assert.rejects(svc.provider.chargesFor(M1, MONTH), ChargesUnavailableError);
  assert.equal(existsSync(ws.storePath), false);
});

test('Classes unavailable via an unreadable stand-in file: same result', async () => {
  const ws = spinWorkspace();
  writeFileSync(ws.classesPath, '{ not json');
  await assert.rejects(ws.make().provider.chargesFor(M1, MONTH), ChargesUnavailableError);
  assert.equal(existsSync(ws.storePath), false);
});
