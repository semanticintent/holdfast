// End-to-end: a late class cancellation (L-03, stand-in Classes) appears in the monthly charge (L-01, stand-in Payments).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoApp, DEMO_CANCELLATION, DEMO_MEMBER } from './demo-app.ts';

type Item = { kind: string; reference: string; amountCents: number };

test('a late class cancellation is charged with the monthly fee in one Payments charge', async (t) => {
  const app = createDemoApp();
  t.after(app.cleanup);

  const res = await app.call('POST', `/members/${DEMO_MEMBER}/monthly-charges/2026-12`);
  assert.equal(res.status, 200);
  const run = (await res.json()) as { status: string; record: { items: Item[]; totalCents: number; payments: string } };
  assert.equal(run.status, 'charged');
  assert.equal(run.record.payments, 'stand-in');

  const late = run.record.items.filter((i) => i.kind === 'late-cancellation-fee');
  assert.equal(late.length, 1);
  assert.equal(late[0]!.reference, DEMO_CANCELLATION);
  assert.ok(late[0]!.amountCents > 0);
  assert.equal(run.record.items.filter((i) => i.kind === 'monthly-fee').length, 1);
  assert.equal(run.record.totalCents, run.record.items.reduce((s, i) => s + i.amountCents, 0));

  // Payments received the same single charge.
  assert.equal(app.payments.accepted.size, 1);
  const sent = [...app.payments.accepted.values()][0]!;
  assert.equal(sent.totalCents, run.record.totalCents);
  assert.ok(sent.items.some((i) => i.reference === DEMO_CANCELLATION));

  // Running again does not charge twice.
  const again = (await (await app.call('POST', `/members/${DEMO_MEMBER}/monthly-charges/2026-12`)).json()) as { status: string };
  assert.equal(again.status, 'already-charged');
  assert.equal(app.payments.accepted.size, 1);

  // The account page shows the charge, with the late fee in it.
  const html = await (await app.call('GET', `/members/${DEMO_MEMBER}/account?month=2026-12`)).text();
  const membership = html.slice(html.indexOf('data-section="membership"'), html.indexOf('data-section="guests"'));
  assert.match(membership, /Charged to Payments/);
  assert.match(membership, /Late cancellation fee/);
  assert.match(membership, new RegExp(DEMO_CANCELLATION));
});

test('the late fee is on the due list before the charge runs', async (t) => {
  const app = createDemoApp();
  t.after(app.cleanup);
  const html = await (await app.call('GET', `/members/${DEMO_MEMBER}/account?month=2026-12`)).text();
  const membership = html.slice(html.indexOf('data-section="membership"'), html.indexOf('data-section="guests"'));
  assert.match(membership, /Not charged yet/);
  assert.match(membership, /Late cancellation fee/);
});
