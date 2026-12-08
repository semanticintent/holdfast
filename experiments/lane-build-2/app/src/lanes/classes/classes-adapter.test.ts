import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { standInClassesSource, ClassesUnavailableError } from './classes-source.ts';
import { CLASSES_ADAPTER_IN_USE, DEFAULT_STAND_IN_CLASSES_PATH } from './decisions.ts';
import { createDefaultLateFeeService } from './index.ts';
import { at, booking, cancellation, M1, tempDir, workspace } from './test-helpers.ts';

test('Classes adapter in use: STAND-IN (no real Classes system was available to this build)', () => {
  assert.equal(CLASSES_ADAPTER_IN_USE, 'stand-in');
  assert.equal(createDefaultLateFeeService().classesKind, 'stand-in');
});

test('the shipped stand-in Classes file is valid and holds no invented bookings', async () => {
  const data = JSON.parse(readFileSync(DEFAULT_STAND_IN_CLASSES_PATH, 'utf8'));
  assert.deepEqual(data, { bookings: [], cancellations: [] });
  assert.deepEqual(await standInClassesSource(DEFAULT_STAND_IN_CLASSES_PATH).getCancellations(M1, '2026-12'), []);
});

test('stand-in returns the member\'s cancellations for the month and the asked-for bookings', async () => {
  const ws = workspace(
    [booking('TEST-B-1', at('18:00')), booking('TEST-B-2', at('18:00'), 'TEST-M-OTHER')],
    [cancellation('TEST-C-1', 'TEST-B-1', at('15:05')), cancellation('TEST-C-2', 'TEST-B-2', at('15:05'), 'TEST-M-OTHER'),
      cancellation('TEST-C-3', 'TEST-B-1', at('15:05', '2026-11-30'))],
  );
  const src = standInClassesSource(ws.classesPath);
  assert.equal(src.kind, 'stand-in');
  assert.deepEqual((await src.getCancellations(M1, '2026-12')).map((c) => c.cancellationId), ['TEST-C-1']);
  assert.deepEqual((await src.getBookings(['TEST-B-1', 'TEST-B-X'])).map((b) => b.bookingId), ['TEST-B-1']);
});

test('stand-in: missing file or bad record means Classes is unavailable', async () => {
  const dir = tempDir();
  await assert.rejects(standInClassesSource(join(dir, 'nope.json')).getCancellations(M1, '2026-12'), ClassesUnavailableError);
  const ws = workspace([booking('TEST-B-1', '2026-12-21 18:00')], []);
  await assert.rejects(standInClassesSource(ws.classesPath).getBookings(['TEST-B-1']), ClassesUnavailableError);
});
