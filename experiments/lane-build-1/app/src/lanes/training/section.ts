import type { AccountSection, SectionInput } from '../../contracts/section/index.ts';
import type { MemberRecord } from '../../contracts/member/index.ts';
import { escapeHtml } from '../../shell/index.ts';
import type { TrainingPack } from './packs.ts';
import { packStatus } from './packs.ts';

/** Where the training section reads its data. Integration supplies these. */
export type TrainingSectionDeps = {
  /** The member's training packs (any order). */
  packsFor(memberId: string): TrainingPack[] | Promise<TrainingPack[]>;
  /** The member record (C-03), for its dated freezes; undefined if unknown. */
  memberFor(memberId: string): MemberRecord | undefined | Promise<MemberRecord | undefined>;
  /** Today's ISO date, used to mark packs expired. */
  today(): string;
};

export const TRAINING_SECTION_ID = 'training';
export const TRAINING_SECTION_TITLE = 'Personal training';

/** The C-04 section for personal training packs. */
export function createTrainingSection(deps: TrainingSectionDeps): AccountSection {
  return {
    id: TRAINING_SECTION_ID,
    title: TRAINING_SECTION_TITLE,
    async render(input: SectionInput): Promise<string> {
      try {
        const [packs, member] = await Promise.all([deps.packsFor(input.memberId), deps.memberFor(input.memberId)]);
        const today = deps.today();
        const freezes = member?.freezes ?? [];
        if (packs.length === 0) return '<p class="training-none">No personal training packs.</p>';
        const sorted = [...packs].sort((a, b) => a.purchaseDate.localeCompare(b.purchaseDate));
        const rows = sorted.map((p) => {
          const s = packStatus(p, today, freezes);
          const state = s.expired ? 'Expired' : 'Active';
          return (
            `<tr data-pack-id="${escapeHtml(p.packId)}"${s.expired ? ' class="expired"' : ''}>` +
            `<td>${escapeHtml(`${p.sessionsTotal}-session pack`)}</td>` +
            `<td>${escapeHtml(p.purchaseDate)}</td>` +
            `<td>${escapeHtml(String(s.sessionsLeft))}</td>` +
            `<td>${escapeHtml(s.expiryDate)}</td>` +
            `<td>${escapeHtml(state)}</td></tr>`
          );
        });
        return (
          '<table class="training-packs"><thead><tr>' +
          '<th>Pack</th><th>Bought</th><th>Sessions left</th><th>Expires</th><th>Status</th>' +
          `</tr></thead><tbody>${rows.join('')}</tbody></table>`
        );
      } catch {
        return '<p class="training-error">Training packs could not be read.</p>';
      }
    },
  };
}

/** Simple in-memory pack source for integration until a real store exists. */
export function createInMemoryPackSource(packs: readonly TrainingPack[]): Pick<TrainingSectionDeps, 'packsFor'> {
  return { packsFor: (memberId) => packs.filter((p) => p.memberId === memberId) };
}
