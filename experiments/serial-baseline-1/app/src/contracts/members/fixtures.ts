import type { FreezeRecord, MemberReader, MemberRecord } from './types.ts';

/** TEST DATA ONLY. Plan names and IDs are marked TEST and are not real plans or members. */
export const TEST_MEMBERS: readonly MemberRecord[] = [
  { memberId: 'TEST-M-001', plan: 'TEST-PLAN-A', continuousStart: '2020-01-01' },
  { memberId: 'TEST-M-002', plan: 'TEST-PLAN-B', continuousStart: '2026-06-15' },
];

/** TEST DATA ONLY. */
export const TEST_FREEZES: readonly FreezeRecord[] = [
  { memberId: 'TEST-M-001', startDate: '2026-07-08', endDate: '2026-07-14' },
  { memberId: 'TEST-M-001', startDate: '2026-07-01', endDate: '2026-07-07' },
];

/** In-memory reader over given records, for tests. */
export function createFixtureMemberReader(
  members: readonly MemberRecord[] = TEST_MEMBERS,
  freezes: readonly FreezeRecord[] = TEST_FREEZES,
): MemberReader {
  return {
    getMember: (id) => {
      const m = members.find((x) => x.memberId === id);
      return m ? { ...m } : undefined;
    },
    getFreezes: (id) =>
      freezes
        .filter((f) => f.memberId === id)
        .map((f) => ({ ...f }))
        .sort((a, b) => a.startDate.localeCompare(b.startDate)),
  };
}
