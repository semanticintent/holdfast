// Contract tests for any MemberReader implementation. Import only from test files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Freeze, Member, MemberReader } from './members.ts';
import { TEST_FREEZES, TEST_MEMBERS } from './fixtures.ts';

export type MemberReaderFactory = (seed: {
  members: readonly Member[];
  freezes: readonly Freeze[];
}) => MemberReader | Promise<MemberReader>;

/**
 * Registers the C-03 contract tests against a MemberReader.
 * `makeReader` must return a reader holding exactly the seed records (use a temp store, never real data).
 */
export function runMemberReaderContractTests(label: string, makeReader: MemberReaderFactory): void {
  const seed = { members: TEST_MEMBERS, freezes: TEST_FREEZES };

  test(`${label}: C-03 getMember returns the stored member`, async () => {
    const reader = await makeReader(seed);
    for (const m of TEST_MEMBERS) assert.deepEqual(await reader.getMember(m.memberId), m);
  });

  test(`${label}: C-03 getMember returns undefined for an unknown id`, async () => {
    const reader = await makeReader(seed);
    assert.equal(await reader.getMember('TEST-M-UNKNOWN'), undefined);
  });

  test(`${label}: C-03 getFreezes returns only that member's freezes, oldest first`, async () => {
    const reader = await makeReader(seed);
    assert.deepEqual(await reader.getFreezes('TEST-M-001'), [
      { memberId: 'TEST-M-001', start: '2025-12-29', end: '2026-01-04' },
      { memberId: 'TEST-M-001', start: '2026-07-01', end: '2026-07-21' },
    ]);
    assert.deepEqual(await reader.getFreezes('TEST-M-002'), [
      { memberId: 'TEST-M-002', start: '2026-03-02', end: '2026-03-08' },
    ]);
  });

  test(`${label}: C-03 getFreezes returns [] for a member without freezes or an unknown id`, async () => {
    const reader = await makeReader(seed);
    assert.deepEqual(await reader.getFreezes('TEST-M-003'), []);
    assert.deepEqual(await reader.getFreezes('TEST-M-UNKNOWN'), []);
  });

  test(`${label}: C-03 records returned are copies (changing them does not change the store)`, async () => {
    const reader = await makeReader(seed);
    const m = await reader.getMember('TEST-M-001');
    assert.ok(m);
    m.plan = 'TEST-CHANGED';
    const f = await reader.getFreezes('TEST-M-001');
    f.pop();
    assert.equal((await reader.getMember('TEST-M-001'))?.plan, TEST_MEMBERS[0]?.plan);
    assert.equal((await reader.getFreezes('TEST-M-001')).length, 2);
  });
}
