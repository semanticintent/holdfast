import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp, createRequestHandler, seedDemo, start, DEMO_MEMBER_ID, DEMO_MONTH, DEMO_TODAY } from '../../src/app/main.ts';
import { createStandInPayments } from '../../src/lanes/membership/index.ts';
import { createStandInClasses } from '../../src/lanes/classes/index.ts';

// Every app here uses a temporary data folder; shipped data/ and config/ are only read.
const root = mkdtempSync(join(tmpdir(), 'e2e-'));
after(() => rmSync(root, { recursive: true, force: true }));
let n = 0;

function demoApp() {
  const payments = createStandInPayments();
  const classes = createStandInClasses();
  const app = createApp({ dataDir: mkdtempSync(join(root, `a${n++}-`)), payments, classes, today: () => DEMO_TODAY, now: () => '2026-12-08T09:00:00.000Z' });
  seedDemo(app, classes);
  return { app, payments, classes, handle: createRequestHandler(app) };
}
const get = (path: string) => new Request(`http://desk.test${path}`);
const post = (path: string) => new Request(`http://desk.test${path}`, { method: 'POST' });
const accountPath = `/members/${DEMO_MEMBER_ID}/account?month=${DEMO_MONTH}`;

test('front desk opens one demo member account and sees fee, fees charged, guest passes, freeze weeks remaining and training packs together', async () => {
  const { handle } = demoApp();
  const res = await handle(get(accountPath));
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') ?? '', /text\/html/);
  const html = await res.text();

  assert.match(html, /<dt>Monthly fee<\/dt><dd>\$53\.10<\/dd>/);
  assert.match(html, /<dt>Discount applied<\/dt><dd>10% loyalty discount/);
  assert.match(html, /Fees charged this month \(2026-12\)/);
  assert.match(html, /<td>late-cancellation<\/td><td>2026-12-03T15:05<\/td><td>\$10\.00<\/td>/);
  assert.match(html, /<dt>Guest passes remaining this month<\/dt><dd>1 of 2<\/dd>/);
  assert.match(html, /<dt>Freeze weeks remaining in 2026<\/dt><dd>2 weeks of 3 weeks<\/dd>/);
  assert.match(html, /<td>4 of 5<\/td><td>2027-01-31<\/td><td>Active<\/td>/);
  assert.match(html, /<td>Expired<\/td>/);

  // Sections in the screen file's rule order.
  const order = ['membership', 'guest-passes', 'late-cancellations', 'training-packs'].map((id) => html.indexOf(`data-section="${id}"`));
  assert.ok(order.every((i) => i >= 0));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
});

test('a late class cancellation appears in the monthly charge', async () => {
  const { handle, payments } = demoApp();
  const res = await handle(post(`/members/${DEMO_MEMBER_ID}/monthly-charge?month=${DEMO_MONTH}`));
  assert.equal(res.status, 200);
  const body = (await res.json()) as { status: string; totalCents: number; payments: string };
  assert.equal(body.status, 'charged');
  assert.equal(body.payments, 'stand-in');
  assert.equal(body.totalCents, 5310 + 1000);
  assert.equal(payments.received.length, 1);
  assert.deepEqual(
    payments.received[0]!.lines.map((l) => [l.kind, l.amountCents, l.reference]),
    [
      ['monthly-fee', 5310, `MC-${DEMO_MEMBER_ID}-${DEMO_MONTH}-FEE`],
      ['late-cancellation', 1000, 'LC-DEMO-BK-1'],
    ],
  );
  const html = await (await handle(get(accountPath))).text();
  assert.match(html, /Charged \$63\.10 for 2026-12/);
});

test('Classes unavailable at charge time: no charge is sent and the front desk sees why', async () => {
  const { handle, payments, classes } = demoApp();
  classes.setAvailable(false);
  const res = await handle(post(`/members/${DEMO_MEMBER_ID}/monthly-charge?month=${DEMO_MONTH}`));
  assert.equal(res.status, 502);
  assert.equal(payments.received.length, 0);
  const html = await (await handle(get(accountPath))).text();
  assert.match(html, /Class data missing/);
  assert.match(html, /FAILED, nothing was charged/);
});

test('routes: bad month, unknown member, unknown path, wrong method', async () => {
  const { handle } = demoApp();
  assert.equal((await handle(get(`/members/${DEMO_MEMBER_ID}/account`))).status, 400);
  assert.equal((await handle(get(`/members/${DEMO_MEMBER_ID}/account?month=2026-13`))).status, 400);
  assert.equal((await handle(get(`/members/DEMO-NOBODY/account?month=${DEMO_MONTH}`))).status, 404);
  assert.equal((await handle(get('/nowhere'))).status, 404);
  assert.equal((await handle(post(accountPath))).status, 405);
  assert.equal((await handle(get('/health'))).status, 200);
});

test('start() serves the account page over HTTP in demo mode', async () => {
  const s = await start({ port: 0 });
  try {
    const res = await fetch(`${s.url}${accountPath}`);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /Guest passes remaining this month/);
  } finally {
    await s.close();
  }
});
