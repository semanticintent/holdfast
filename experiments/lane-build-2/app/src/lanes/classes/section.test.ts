import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderSection } from '../../contracts/account-section/index.ts';
import { unavailableClassesSource } from './classes-source.ts';
import { SECTION_ID } from './late-fees.ts';
import { at, booking, cancellation, M1, workspace } from './test-helpers.ts';

test('account section lists late-cancellation fees charged this month (and not other months)', async () => {
  const ws = workspace(
    [booking('TEST-B-1', at('18:00')), booking('TEST-B-2', at('09:00', '2027-01-04'), M1, 'TEST Yoga')],
    [cancellation('TEST-C-1', 'TEST-B-1', at('15:05')), cancellation('TEST-C-2', 'TEST-B-2', at('08:00', '2027-01-04'))],
  );
  const block = await ws.make().section(M1, '2026-12');
  assert.equal(block.id, SECTION_ID);
  assert.match(block.bodyHtml, /TEST Spin/);
  assert.match(block.bodyHtml, /2026-12-21 18:00/);
  assert.match(block.bodyHtml, /2026-12-21 15:05/);
  assert.match(block.bodyHtml, /\$10\.00/);
  assert.doesNotMatch(block.bodyHtml, /TEST Yoga/);
  assert.doesNotMatch(block.bodyHtml, /notice-missing/);
  assert.match(renderSection(block), /data-section="late-fees"/);
});

test('no fees this month: section says so', async () => {
  const ws = workspace([booking('TEST-B-1', at('18:00'))], [cancellation('TEST-C-1', 'TEST-B-1', at('13:00'))]);
  const block = await ws.make().section(M1, '2026-12');
  assert.match(block.bodyHtml, /No late-cancellation fees this month/);
});

test('Classes unavailable: no fee is invented and the section says data is missing', async () => {
  const ws = workspace([booking('TEST-B-1', at('18:00'))], [cancellation('TEST-C-1', 'TEST-B-1', at('15:05'))]);
  const block = await ws.make(unavailableClassesSource('real')).section(M1, '2026-12');
  assert.match(block.bodyHtml, /notice-missing/);
  assert.match(block.bodyHtml, /could not be read from Classes/);
  assert.doesNotMatch(block.bodyHtml, /\$10\.00/);
  assert.doesNotMatch(block.bodyHtml, /<table/);
});

test('Classes unavailable after a fee was recorded: section says data is missing and shows only the recorded fee', async () => {
  const ws = workspace([booking('TEST-B-1', at('18:00'))], [cancellation('TEST-C-1', 'TEST-B-1', at('15:05'))]);
  await ws.make().provider.chargesFor(M1, '2026-12');
  const block = await ws.make(unavailableClassesSource('stand-in')).section(M1, '2026-12');
  assert.match(block.bodyHtml, /notice-missing/);
  assert.match(block.bodyHtml, /already recorded/);
  assert.equal(block.bodyHtml.match(/\$10\.00/g)?.length, 2); // the row and the total
});

test('a cancellation with no booking is shown as missing data, with no fee', async () => {
  const ws = workspace([], [cancellation('TEST-C-ORPHAN', 'TEST-B-GONE', at('15:05'))]);
  const block = await ws.make().section(M1, '2026-12');
  assert.match(block.bodyHtml, /notice-missing/);
  assert.match(block.bodyHtml, /TEST-C-ORPHAN/);
  assert.doesNotMatch(block.bodyHtml, /\$10\.00/);
});

test('text from Classes is escaped', async () => {
  const ws = workspace([booking('TEST-B-1', at('18:00'), M1, '<b>Spin & Core</b>')], [cancellation('TEST-C-1', 'TEST-B-1', at('15:05'))]);
  const block = await ws.make().section(M1, '2026-12');
  assert.match(block.bodyHtml, /&lt;b&gt;Spin &amp; Core&lt;\/b&gt;/);
  assert.doesNotMatch(block.bodyHtml, /<b>/);
});
