// End-to-end: the front desk opens one DEMO member's account through the request handler.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoApp, DEMO_MEMBER } from './demo-app.ts';

function sectionOrder(html: string): string[] {
  return [...html.matchAll(/<section class="account-section" data-section="([^"]+)"/g)].map((m) => m[1]!);
}

function sectionHtml(html: string, id: string): string {
  const start = html.indexOf(`data-section="${id}"`);
  assert.ok(start >= 0, `section ${id} present`);
  return html.slice(start, html.indexOf('</section>', start));
}

test('front desk sees fee, fees charged, guest passes, freeze weeks remaining and training packs together', async (t) => {
  const app = createDemoApp();
  t.after(app.cleanup);

  // Front-desk actions through the lanes' routes.
  const visit = await app.call('POST', `/members/${DEMO_MEMBER}/guest-visits`, { at: '2026-12-19T10:00', guestName: 'DEMO guest' });
  assert.equal(visit.status, 201, await visit.clone().text());
  const pack = await app.call('POST', `/members/${DEMO_MEMBER}/training-packs`, { sessions: 10, purchased: '2026-12-01' });
  assert.equal(pack.status, 201, await pack.clone().text());
  const { packId } = (await pack.json()) as { packId: string };
  const used = await app.call('POST', `/training-packs/${packId}/sessions`, { date: '2026-12-10' });
  assert.equal(used.status, 200, await used.clone().text());

  const res = await app.call('GET', `/members/${DEMO_MEMBER}/account?month=2026-12`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') ?? '', /text\/html/);
  const html = await res.text();

  // The four sections, in the plan's order (freeze weeks live inside the L-01 section).
  assert.deepEqual(sectionOrder(html), ['membership', 'guests', 'late-fees', 'training']);

  const membership = sectionHtml(html, 'membership');
  assert.match(membership, /Monthly fee after discount/);
  assert.match(membership, /Fees charged in 2026-12/);
  assert.match(membership, /Freeze weeks remaining in 2026/);
  assert.doesNotMatch(membership, /cannot be worked out/);

  const guests = sectionHtml(html, 'guests');
  assert.match(guests, /Guest passes remaining this month/);
  assert.match(guests, /DEMO guest/);

  assert.match(sectionHtml(html, 'late-fees'), /DEMO class/);

  const training = sectionHtml(html, 'training');
  assert.match(training, /2026-12-01/);
  assert.match(training, /Active/);
});

test('the account route returns a page for an unknown member, each section saying so', async (t) => {
  const app = createDemoApp();
  t.after(app.cleanup);
  const res = await app.call('GET', '/members/DEMO-NOBODY/account?month=2026-12');
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.deepEqual(sectionOrder(html), ['membership', 'guests', 'late-fees', 'training']);
  assert.match(html, /No member found with id DEMO-NOBODY/);
});

test('a bad month is refused and an unknown path is 404', async (t) => {
  const app = createDemoApp();
  t.after(app.cleanup);
  assert.equal((await app.call('GET', `/members/${DEMO_MEMBER}/account?month=December`)).status, 400);
  assert.equal((await app.call('GET', '/nowhere')).status, 404);
});
