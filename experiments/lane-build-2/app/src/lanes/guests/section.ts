import { formatCents, join, keyValueList, notice, paragraph, table, type AccountSection } from '../../contracts/account-section/index.ts';
import { loadGuestPassConfig } from './config.ts';
import type { GuestPasses } from './guest-passes.ts';

export const GUESTS_SECTION_ID = 'guests';
export const GUESTS_SECTION_TITLE = 'Guest passes';

/** The guest-passes section of the membership.account screen (C-06). Never throws; shows a notice when data is missing. */
export function guestPassesSection(passes: GuestPasses, configPath?: string): AccountSection {
  return async (memberId, billingMonth) => {
    const block = (bodyHtml: string) => ({ id: GUESTS_SECTION_ID, title: GUESTS_SECTION_TITLE, bodyHtml });
    try {
      const a = await passes.allowance(memberId, billingMonth);
      if (!a.eligible) {
        return block(
          a.reason === 'unknown-member'
            ? notice('missing', `No member record found for ${memberId}.`)
            : paragraph(`No guest passes: the ${a.plan} plan does not include them.`),
        );
      }
      const cfg = loadGuestPassConfig(configPath);
      const dayPass = cfg.dayPassPriceCents === null ? 'Price set at the front desk' : formatCents(cfg.dayPassPriceCents);
      return block(
        join(
          keyValueList([
            ['Guest passes remaining this month', `${a.remaining} of ${a.perMonth}`],
            ['Used this month', String(a.used)],
            ['Allowed days', a.allowedDays.join(', ')],
            ['Day pass when refused', dayPass],
          ]),
          table(['Date', 'Guest'], a.visits.map((v) => [v.date, v.guestName || '-']), 'No guest visits this month'),
        ),
      );
    } catch (e) {
      return block(notice('missing', `Guest pass information is unavailable: ${(e as Error).message}`));
    }
  };
}
