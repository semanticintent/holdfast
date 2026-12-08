import type { MemberReader } from '../../contracts/members/index.ts';
import type { AccountSection } from '../../contracts/account-section/index.ts';
import { dataTable, unavailableBlock } from '../../contracts/account-section/index.ts';
import { createPackStore } from './packs.ts';
import type { PackStatus, PurchaseResult, UseResult } from './packs.ts';

export { packExpiry, usableOn } from './packs.ts';
export type { TrainingPack, PackStatus, PurchaseResult, UseResult } from './packs.ts';
export { PACK_EXPIRY_DAYS } from './decisions.ts';

export const TRAINING_SECTION_ID = 'training-packs';
const TITLE = 'Personal training packs';

export interface TrainingLaneOptions {
  /** Folder of the pack store (required; shipped store is data/training/). */
  dataDir: string;
  /** C-03 reader (L-01's member store, wired by integration). */
  members: MemberReader;
  /** Today's date (YYYY-MM-DD), for the expired/active status on the screen. */
  today?: () => string;
}

export interface TrainingLane {
  recordPurchase(p: { packId: string; memberId: string; sessions: number; purchaseDate: string }): PurchaseResult;
  useSession(packId: string, date: string): UseResult;
  packsFor(memberId: string, onDate: string): PackStatus[];
  section: AccountSection;
}

export function createTrainingLane(options: TrainingLaneOptions): TrainingLane {
  const store = createPackStore(options.dataDir, options.members);
  const today = options.today ?? (() => new Date().toISOString().slice(0, 10));

  const section: AccountSection = async (memberId) => {
    if (!options.members.getMember(memberId)) return unavailableBlock(TRAINING_SECTION_ID, TITLE, `Member ${memberId} not found`);
    const packs = store.packsFor(memberId, today());
    const body = dataTable(
      ['Pack', 'Bought', 'Sessions left', 'Expiry date', 'Status'],
      packs.map((p) => [`${p.sessions}-pack (${p.packId})`, p.purchaseDate, `${p.sessionsLeft} of ${p.sessions}`, p.expiryDate, p.expired ? 'Expired' : 'Active']),
      'No training packs',
    );
    return { id: TRAINING_SECTION_ID, title: TITLE, bodyHtml: body };
  };

  return { recordPurchase: store.recordPurchase, useSession: store.useSession, packsFor: store.packsFor, section };
}
