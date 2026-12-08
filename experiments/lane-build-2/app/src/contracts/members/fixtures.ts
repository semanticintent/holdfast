// TEST DATA ONLY. Every id, plan name and date below is invented for tests and is not a business value.
import type { Freeze, Member, MemberReader } from './members.ts';

export const TEST_PLAN_A = 'TEST-PLAN-A';
export const TEST_PLAN_B = 'TEST-PLAN-B';

export const TEST_MEMBERS: readonly Member[] = Object.freeze([
  { memberId: 'TEST-M-001', plan: TEST_PLAN_A, continuousStart: '2025-03-01' },
  { memberId: 'TEST-M-002', plan: TEST_PLAN_B, continuousStart: '2026-01-15' },
  { memberId: 'TEST-M-003', plan: TEST_PLAN_A, continuousStart: '2026-11-01' },
]);

export const TEST_FREEZES: readonly Freeze[] = Object.freeze([
  { memberId: 'TEST-M-001', start: '2026-07-01', end: '2026-07-21' },
  { memberId: 'TEST-M-001', start: '2025-12-29', end: '2026-01-04' },
  { memberId: 'TEST-M-002', start: '2026-03-02', end: '2026-03-08' },
]);

/** An in-memory MemberReader over the given records, for tests. Returns copies. */
export function fixtureMemberReader(
  members: readonly Member[] = TEST_MEMBERS,
  freezes: readonly Freeze[] = TEST_FREEZES,
): MemberReader {
  return {
    async getMember(memberId) {
      const m = members.find((x) => x.memberId === memberId);
      return m === undefined ? undefined : { ...m };
    },
    async getFreezes(memberId) {
      return freezes
        .filter((f) => f.memberId === memberId)
        .map((f) => ({ ...f }))
        .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
    },
  };
}
