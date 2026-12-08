// The training-packs section of the membership.account screen (C-06).
import type { AccountSection, SectionBlock } from '../../contracts/account-section/index.ts';
import { join, notice, paragraph, table } from '../../contracts/account-section/index.ts';
import type { MemberReader } from '../../contracts/members/index.ts';
import { TRAINING_POLICY, type TrainingPolicy } from './config.ts';
import { computeExpiry, packStatus, sessionsLeft, type PackStatus } from './packs.ts';
import type { TrainingStore } from './store.ts';

export const TRAINING_SECTION_ID = 'training';
export const TRAINING_SECTION_TITLE = 'Personal training packs';

const STATUS_TEXT: Record<PackStatus, string> = {
  active: 'Active',
  'used-up': 'Used up',
  expired: 'Expired',
  'not-started': 'Not started',
};

export type TrainingSectionDeps = {
  store: TrainingStore;
  members: MemberReader;
  /** Today's ISO date; pack status (expired or not) is judged on this day, not on the billing month. */
  today: () => string;
  policy?: TrainingPolicy;
};

/** Builds the account-screen section. Every pack is listed, expired ones included and marked "Expired". */
export function createTrainingSection(deps: TrainingSectionDeps): AccountSection {
  const policy = deps.policy ?? TRAINING_POLICY;
  return async (memberId: string, _billingMonth: string): Promise<SectionBlock> => {
    const block = (bodyHtml: string): SectionBlock => ({ id: TRAINING_SECTION_ID, title: TRAINING_SECTION_TITLE, bodyHtml });
    try {
      if ((await deps.members.getMember(memberId)) === undefined) {
        return block(notice('missing', `No member record found for ${memberId}.`));
      }
      const packs = await deps.store.listPacks(memberId);
      const freezes = await deps.store.freezesForExpiry(memberId);
      const today = deps.today();
      const rows = packs.map((p) => [
        p.purchased,
        String(p.sessions),
        String(sessionsLeft(p)),
        computeExpiry(p.purchased, freezes, policy),
        STATUS_TEXT[packStatus(p, today, freezes, policy)],
      ]);
      return block(
        join(
          table(['Purchased', 'Pack size', 'Sessions left', 'Expires', 'Status'], rows, 'No training packs.'),
          paragraph(
            `Packs expire ${policy.expiryDays} days after purchase; a session on the expiry date is ${policy.sessionOnExpiryDate}.`,
          ),
        ),
      );
    } catch {
      return block(notice('missing', 'Training pack data is unavailable.'));
    }
  };
}
