import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ClassFeeProvider } from '../../../src/contracts/class-fees/index.ts';
import { createClassFeeProvider, createClassesSection } from '../../../src/lanes/classes/index.ts';
import { fakeClasses, realR12Rows, unavailableClasses } from './classes-double.ts';

const INPUT = { memberId: 'TEST-MEMBER-001', billingMonth: '2026-12' };

function sectionWith(classes: Parameters<typeof createClassFeeProvider>[0]['classes']) {
  return createClassesSection({ provider: createClassFeeProvider({ classes, rows: realR12Rows() }) });
}

test('section is the C-04 "classes" section', () => {
  const s = sectionWith(fakeClasses([]));
  assert.equal(s.id, 'classes');
  assert.equal(s.title, 'Class fees');
});

// Check: section lists each late cancellation with its fee
test('section lists each late cancellation with its fee, and not the on-time one', async () => {
  const html = await sectionWith(
    fakeClasses([
      { bookingId: 'b1', className: 'Spin', classStartsAt: '2026-12-03T18:00:00-05:00', cancelledAt: '2026-12-03T15:05:00-05:00' },
      { bookingId: 'b2', className: 'Yoga', classStartsAt: '2026-12-10T07:00:00-05:00', cancelledAt: '2026-12-10T06:00:00-05:00' },
      { bookingId: 'b3', className: 'Pilates', classStartsAt: '2026-12-12T18:00:00-05:00', cancelledAt: '2026-12-12T09:00:00-05:00' },
    ]),
  ).render(INPUT);
  const rows = html.match(/<tbody>(.*)<\/tbody>/)?.[1]?.split('</tr>').filter(Boolean) ?? [];
  assert.equal(rows.length, 2);
  assert.match(rows[0] ?? '', /Spin.*2026-12-03 18:00.*2026-12-03 15:05.*\$10\.00/);
  assert.match(rows[1] ?? '', /Yoga.*2026-12-10 07:00.*2026-12-10 06:00.*\$10\.00/);
  assert.ok(!html.includes('Pilates'));
  assert.match(html, /Total late-cancellation fees<\/td><td>\$20\.00/);
});

test('section with no late cancellations says so', async () => {
  const html = await sectionWith(fakeClasses([])).render(INPUT);
  assert.match(html, /No late class cancellations in 2026-12/);
});

test('section escapes text from the Classes system', async () => {
  const html = await sectionWith(
    fakeClasses([
      { bookingId: 'b1', className: '<b>Spin & Core</b>', classStartsAt: '2026-12-03T18:00:00Z', cancelledAt: '2026-12-03T17:00:00Z' },
    ]),
  ).render(INPUT);
  assert.ok(html.includes('&lt;b&gt;Spin &amp; Core&lt;/b&gt;'));
  assert.ok(!html.includes('<b>'));
});

// Check: Classes adapter unavailable -> section says fees could not be read, no fee charged
test('Classes unavailable: section says fees could not be read and lists no fee', async () => {
  const html = await sectionWith(unavailableClasses()).render(INPUT);
  assert.match(html, /could not be read/);
  assert.match(html, /No class fee has been charged/);
  assert.ok(!html.includes('$'));
});

test('section does not throw even if a provider rejects', async () => {
  const rejecting: ClassFeeProvider = {
    classFeesFor: () => Promise.reject(new Error('boom')),
  };
  const html = await createClassesSection({ provider: rejecting }).render(INPUT);
  assert.match(html, /could not be read/);
});
