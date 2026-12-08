// End-to-end: the assembled app through its request handler (plan step 7).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, createDemoPayments, DEMO_MEMBER_ID } from '../../src/app/main.ts';
import { ACCOUNT_SCREEN_SECTION_ORDER } from '../../src/app/account-page.ts';
import { accountPath, FREEZE_REQUEST_PATH } from '../../src/app/routes.ts';
import { numberInEffect } from '../../src/contracts/rule-table/index.ts';
import { formatCents } from '../../src/lanes/billing/index.ts';

const MONTH = '2026-12';
const TODAY = () => '2026-12-08';
const url = (path: string) => `http://app.test${path}`;

async function getAccount(app: Awaited<ReturnType<typeof createApp>>, memberId = DEMO_MEMBER_ID, month = MONTH) {
  const res = await app.handle(new Request(url(`${accountPath(memberId)}?billingMonth=${month}`)));
  return { status: res.status, html: await res.text() };
}

function postFreeze(app: Awaited<ReturnType<typeof createApp>>, fields: Record<string, string>) {
  return app.handle(
    new Request(url(FREEZE_REQUEST_PATH), {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(fields).toString(),
    }),
  );
}

test('demo member account page shows fee, fees charged, guest passes, freeze weeks and packs together', async () => {
  const app = await createApp({ today: TODAY });
  const { status, html } = await getAccount(app);
  assert.equal(status, 200);
  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.match(html, /data-screen="membership\.account"/);

  // Sections in screen order, inside one page.
  const ids = [...html.matchAll(/data-section="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids, [...ACCOUNT_SCREEN_SECTION_ORDER]);

  // L-01: monthly fee, fees charged this month, freeze weeks remaining, freeze form posting to our route.
  assert.match(html, /class="billing-fee">Monthly fee: <strong>\$\d+\.\d{2}<\/strong>/);
  assert.match(html, /class="billing-fees-charged">Fees charged this month: \$\d+\.\d{2}/);
  assert.match(html, /Freeze weeks remaining in 2026: 2 of 3/);
  assert.ok(html.includes(`action="${FREEZE_REQUEST_PATH}"`));
  // L-02: guest passes remaining (one used on 2026-12-05).
  assert.match(html, /Guest passes remaining in 2026-12: <strong>1<\/strong> of 2/);
  // L-03: the late Spin cancellation.
  assert.match(html, /<table class="class-fees">.*<td>Spin<\/td>/s);
  // L-04: the training pack.
  assert.match(html, /data-pack-id="DEMO-PACK-1".*<td>3<\/td>.*<td>Active<\/td>/s);
});

test('account page requires a billing month and unknown paths are 404', async () => {
  const app = await createApp({ today: TODAY });
  const noMonth = await app.handle(new Request(url(accountPath(DEMO_MEMBER_ID))));
  assert.equal(noMonth.status, 400);
  const missing = await app.handle(new Request(url('/nope')));
  assert.equal(missing.status, 404);
});

test('unknown member renders the page with each section saying so, not a crash', async () => {
  const app = await createApp({ today: TODAY });
  const { status, html } = await getAccount(app, 'NO-SUCH-MEMBER');
  assert.equal(status, 200);
  assert.match(html, /No member account found for NO-SUCH-MEMBER/);
  assert.match(html, /This membership does not include guest passes/);
  assert.match(html, /No personal training packs/);
});

test('freeze POST records an allowed freeze and the page shows the new remaining weeks', async () => {
  const app = await createApp({ today: TODAY });
  const res = await postFreeze(app, { memberId: DEMO_MEMBER_ID, billingMonth: MONTH, startDate: '2026-12-14', weeks: '2' });
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /Freeze recorded: 2 week\(s\) from 2026-12-14/);
  assert.match(html, /Freeze weeks remaining in 2026: 0 of 3/);
  // All four sections are still on the page.
  assert.equal([...html.matchAll(/data-section=/g)].length, 4);
  // And the account page now reflects it.
  assert.match((await getAccount(app)).html, /Freeze weeks remaining in 2026: 0 of 3/);
});

test('freeze POST over the allowance is refused with C-03\'s reason and records nothing', async () => {
  const app = await createApp({ today: TODAY });
  const res = await postFreeze(app, { memberId: DEMO_MEMBER_ID, billingMonth: MONTH, startDate: '2026-12-14', weeks: '3' });
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /class="billing-error billing-freeze-refused" role="alert"/);
  assert.match((await getAccount(app)).html, /Freeze weeks remaining in 2026: 2 of 3/);
});

test('freeze POST with missing fields is a 400', async () => {
  const app = await createApp({ today: TODAY });
  const res = await postFreeze(app, { memberId: DEMO_MEMBER_ID, billingMonth: MONTH });
  assert.equal(res.status, 400);
});

test('cross-lane: a late class cancellation from L-03 appears in L-01\'s monthly charge', async () => {
  const payments = createDemoPayments();
  const app = await createApp({ today: TODAY, payments });
  const lateFee = numberInEffect(app.config.r12Rows, 'R-12', 'lateCancelFeeCents', '2026-12-03');

  const outcome = await app.runMonthlyCharge(DEMO_MEMBER_ID, MONTH);
  assert.equal(outcome.status, 'charged');
  assert.equal(payments.submitted.length, 1);
  const charge = payments.submitted[0]!;
  // Only the Spin cancellation (2 hours before) is late; the Yoga one (2 days before) is not.
  assert.deepEqual(charge.classFees.map((f) => f.className), ['Spin']);
  assert.equal(charge.classFeesCents, lateFee);
  assert.equal(charge.totalCents, charge.feeCents + lateFee);

  // The same fee shows on L-01's section and L-03's section of the account page.
  const { html } = await getAccount(app);
  assert.ok(html.includes(`Fees charged this month: ${formatCents(lateFee)}`));
  assert.ok(html.includes(`Monthly charge sent to Payments: ${formatCents(charge.totalCents)} (ref DEMO-PAY-1).`));
  assert.ok(html.includes(`<td colspan="3">Total late-cancellation fees</td><td>${formatCents(lateFee)}</td>`));

  // A second run does not charge again.
  assert.equal((await app.runMonthlyCharge(DEMO_MEMBER_ID, MONTH)).status, 'already-charged');
  assert.equal(payments.submitted.length, 1);
});

test('start() serves the account page over HTTP', async () => {
  const { start } = await import('../../src/app/main.ts');
  const server = await start(0, { today: TODAY });
  try {
    const addr = server.address();
    assert.ok(typeof addr === 'object' && addr !== null);
    const res = await fetch(`http://127.0.0.1:${addr.port}${accountPath(DEMO_MEMBER_ID)}?billingMonth=${MONTH}`);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /Guest passes remaining/);
  } finally {
    await new Promise((r) => server.close(r));
  }
});
