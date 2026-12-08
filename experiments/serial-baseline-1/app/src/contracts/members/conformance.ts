import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FreezeRecord, MemberReader, MemberRecord } from './types.ts';
import { TEST_FREEZES, TEST_MEMBERS } from './fixtures.ts';

/**
 * C-03 contract tests. Call from any implementation's test file with a factory that
 * returns a reader seeded with exactly the given records.
 */
export function memberReaderContractTests(
  name: string,
  makeReader: (members: readonly MemberRecord[], freezes: readonly FreezeRecord[]) => MemberReader,
): void {
  test(`${name}: C-03 returns a known member`, () => {
    const r = makeReader(TEST_MEMBERS, TEST_FREEZES);
    assert.deepEqual(r.getMember('TEST-M-001'), TEST_MEMBERS[0]);
    assert.deepEqual(r.getMember('TEST-M-002'), TEST_MEMBERS[1]);
  });
  test(`${name}: C-03 unknown member is undefined with no freezes`, () => {
    const r = makeReader(TEST_MEMBERS, TEST_FREEZES);
    assert.equal(r.getMember('TEST-NOBODY'), undefined);
    assert.deepEqual(r.getFreezes('TEST-NOBODY'), []);
  });
  test(`${name}: C-03 freezes are the member's own, ordered by start date`, () => {
    const r = makeReader(TEST_MEMBERS, TEST_FREEZES);
    const f = r.getFreezes('TEST-M-001');
    assert.deepEqual(f.map((x) => x.startDate), ['2026-07-01', '2026-07-08']);
    assert.ok(f.every((x) => x.memberId === 'TEST-M-001'));
    assert.deepEqual(r.getFreezes('TEST-M-002'), []);
  });
  test(`${name}: C-03 returned records cannot change the store`, () => {
    const r = makeReader(TEST_MEMBERS, TEST_FREEZES);
    const m = r.getMember('TEST-M-001')!;
    m.plan = 'CHANGED';
    r.getFreezes('TEST-M-001')[0]!.endDate = '1999-01-01';
    assert.equal(r.getMember('TEST-M-001')!.plan, 'TEST-PLAN-A');
    assert.equal(r.getFreezes('TEST-M-001')[0]!.endDate, '2026-07-07');
  });
}
