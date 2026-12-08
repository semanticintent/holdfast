// TEST DATA ONLY. Invented members for tests; not real people, not production data.
import type { MemberRecord } from '../../../src/contracts/member/index.ts';

/** TEST: member with no freezes. */
export const TEST_MEMBER_NO_FREEZE: MemberRecord = {
  memberId: 'TEST-MEMBER-001',
  membershipStart: '2025-03-01',
  freezes: [],
};

/** TEST: R-09 example 1 — 3 weeks frozen in July 2026. */
export const TEST_MEMBER_FROZE_3_WEEKS_JULY: MemberRecord = {
  memberId: 'TEST-MEMBER-002',
  membershipStart: '2024-10-01',
  freezes: [{ startDate: '2026-07-06', weeks: 3 }],
};

/** TEST: 2 weeks used in 2026, split over two freezes. */
export const TEST_MEMBER_FROZE_2_WEEKS: MemberRecord = {
  memberId: 'TEST-MEMBER-003',
  membershipStart: '2026-01-15',
  freezes: [
    { startDate: '2026-02-02', weeks: 1 },
    { startDate: '2026-09-07', weeks: 1 },
  ],
};

/** TEST: freeze that starts in late December 2025 and runs into January 2026. */
export const TEST_MEMBER_FREEZE_ACROSS_NEW_YEAR: MemberRecord = {
  memberId: 'TEST-MEMBER-004',
  membershipStart: '2023-05-20',
  freezes: [{ startDate: '2025-12-22', weeks: 3 }],
};
