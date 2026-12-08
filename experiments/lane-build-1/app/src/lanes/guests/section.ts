// C-04 section for the membership.account screen: guest passes remaining, and the day-pass offer on refusal.
import { escapeHtml } from '../../shell/index.ts';
import type { AccountSection, SectionInput } from '../../contracts/section/index.ts';
import { guestPassesRemaining, planHasGuestPasses } from './guest-passes.ts';
import type { GuestVisit } from './guest-passes.ts';
import type { GuestDeps } from './desk.ts';

export const GUESTS_SECTION_ID = 'guests';

const REFUSAL_TEXT: Record<NonNullable<GuestVisit['reason']>, string> = {
  'not-included': 'this membership does not include guest passes',
  'day-not-allowed': 'guest passes are not valid on that day',
  'none-left': 'no guest passes left this month',
};

/** Build the guests section. Integration places it on the account page. */
export function createGuestsSection(deps: GuestDeps): AccountSection {
  return {
    id: GUESTS_SECTION_ID,
    title: 'Guest passes',
    async render(input: SectionInput): Promise<string> {
      try {
        const plan = await deps.plans.planFor(input.memberId);
        if (!planHasGuestPasses(deps.config, plan)) {
          return '<p class="guests-none">This membership does not include guest passes.</p>';
        }
        const visits = await deps.visits.visitsFor(input.memberId);
        const remaining = guestPassesRemaining(deps.config, plan, visits, input.billingMonth);
        const days = deps.config.allowedDays.join(' and ');
        const parts = [
          `<p class="guests-remaining">Guest passes remaining in ${escapeHtml(input.billingMonth)}: ` +
            `<strong>${remaining}</strong> of ${deps.config.passesPerMonth}</p>`,
          `<p class="guests-days">Valid on ${escapeHtml(days)} only.</p>`,
        ];
        const inMonth = visits.filter((v) => v.date.slice(0, 7) === input.billingMonth);
        const last = inMonth.at(-1);
        if (last !== undefined && last.outcome === 'refused') {
          const why = last.reason !== undefined ? REFUSAL_TEXT[last.reason] : 'guest pass not allowed';
          parts.push(
            `<p class="guests-refused">Guest refused on ${escapeHtml(last.date)}: ${escapeHtml(why)}. ` +
              `<strong>Offer a day pass.</strong></p>`,
          );
        }
        return parts.join('\n');
      } catch {
        return '<p class="guests-error">Guest passes could not be read.</p>';
      }
    },
  };
}
