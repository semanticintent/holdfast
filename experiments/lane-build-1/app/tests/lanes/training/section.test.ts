import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTrainingSection, createInMemoryPackSource } from '../../../src/lanes/training/index.ts';
import { TEST_MEMBER_NO_FREEZE } from '../../fixtures/member/members.ts';
import { TEST_PACK_5_NOV, TEST_PACK_10_AUG_EXPIRED, TEST_PACK_OTHER_MEMBER } from './fixtures.ts';

const input = { memberId: 'TEST-MEMBER-001', billingMonth: '2026-12' };

function section(packs = [TEST_PACK_5_NOV, TEST_PACK_10_AUG_EXPIRED, TEST_PACK_OTHER_MEMBER]) {
  return createTrainingSection({
    ...createInMemoryPackSource(packs),
    memberFor: (id) => (id === TEST_MEMBER_NO_FREEZE.memberId ? TEST_MEMBER_NO_FREEZE : undefined),
    today: () => '2026-12-08',
  });
}

test('section has the C-04 shape', () => {
  const s = section();
  assert.equal(s.id, 'training');
  assert.equal(typeof s.title, 'string');
  assert.equal(typeof s.render, 'function');
});

// Check: section renders each pack with sessions left and expiry date
test('section renders each pack with sessions left and expiry date', async () => {
  const html = await section().render(input);
  assert.match(html, /<tr data-pack-id="TEST-PACK-001"><td>5-session pack<\/td><td>2026-11-02<\/td><td>3<\/td><td>2027-01-31<\/td><td>Active<\/td><\/tr>/);
  assert.match(html, /<tr data-pack-id="TEST-PACK-002" class="expired"><td>10-session pack<\/td><td>2026-08-01<\/td><td>3<\/td><td>2026-10-30<\/td><td>Expired<\/td><\/tr>/);
  assert.ok(!html.includes('TEST-PACK-003'), 'other members\' packs are not shown');
  assert.match(html, /Sessions left/);
  assert.match(html, /Expires/);
  assert.ok(!/<html|<body/.test(html));
});

test('section with no packs says so', async () => {
  assert.match(await section([]).render(input), /No personal training packs/);
});

test('section escapes text', async () => {
  const html = await section([{ ...TEST_PACK_5_NOV, packId: '<b>&"' }]).render(input);
  assert.ok(html.includes('data-pack-id="&lt;b&gt;&amp;&quot;"'));
  assert.ok(!html.includes('<b>'));
});

test('section does not throw when its data source fails', async () => {
  const s = createTrainingSection({
    packsFor: async () => { throw new Error('store down'); },
    memberFor: () => undefined,
    today: () => '2026-12-08',
  });
  assert.match(await s.render(input), /could not be read/);
});

test('section works for a member with no member record (no freezes)', async () => {
  const html = await section().render({ memberId: 'TEST-MEMBER-002', billingMonth: '2026-12' });
  assert.match(html, /TEST-PACK-003.*<td>3<\/td><td>2027-03-01<\/td><td>Active/);
});
