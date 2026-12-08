// TEST DATA ONLY. Invented packs for tests; not real members, not production data.
import type { TrainingPack } from '../../../src/lanes/training/index.ts';

/** TEST: R-15 example — 5-pack bought 2 Nov 2026. */
export const TEST_PACK_5_NOV: TrainingPack = {
  packId: 'TEST-PACK-001',
  memberId: 'TEST-MEMBER-001',
  purchaseDate: '2026-11-02',
  sessionsTotal: 5,
  sessionsUsed: 2,
};

/** TEST: 10-pack bought 1 Aug 2026 — expired by December 2026. */
export const TEST_PACK_10_AUG_EXPIRED: TrainingPack = {
  packId: 'TEST-PACK-002',
  memberId: 'TEST-MEMBER-001',
  purchaseDate: '2026-08-01',
  sessionsTotal: 10,
  sessionsUsed: 7,
};

/** TEST: pack belonging to another test member. */
export const TEST_PACK_OTHER_MEMBER: TrainingPack = {
  packId: 'TEST-PACK-003',
  memberId: 'TEST-MEMBER-002',
  purchaseDate: '2026-12-01',
  sessionsTotal: 3,
  sessionsUsed: 0,
};
