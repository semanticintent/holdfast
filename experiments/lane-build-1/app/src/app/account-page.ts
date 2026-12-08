// membership.account screen (plan step 5): places the four C-04 sections inside the C-01 shell.
// It decides nothing about content: each section renders its own body.
import { escapeHtml, htmlDocument } from '../shell/index.ts';
import type { AccountSection, SectionInput } from '../contracts/section/index.ts';

/**
 * Order of sections on the screen. membership.account.screen.sil lists its rules as
 * R-04, R-07, R-09, R-12, R-15; each section takes the place of the first rule it carries
 * (billing: R-04 + R-09, guests: R-07, classes: R-12, training: R-15).
 */
export const ACCOUNT_SCREEN_SECTION_ORDER = ['billing', 'guests', 'classes', 'training'] as const;

export const ACCOUNT_SCREEN_TITLE = 'Member account';

/** Put sections in screen order. Throws at start-up if one is missing or unknown. */
export function orderSections(sections: readonly AccountSection[]): AccountSection[] {
  const byId = new Map(sections.map((s) => [s.id, s]));
  const unknown = sections.filter((s) => !(ACCOUNT_SCREEN_SECTION_ORDER as readonly string[]).includes(s.id));
  const missing = ACCOUNT_SCREEN_SECTION_ORDER.filter((id) => !byId.has(id));
  if (unknown.length > 0 || missing.length > 0 || byId.size !== sections.length) {
    throw new Error(
      `account page: sections must be exactly ${ACCOUNT_SCREEN_SECTION_ORDER.join(', ')}` +
        ` (missing: ${missing.join(', ') || 'none'}; unknown: ${unknown.map((s) => s.id).join(', ') || 'none'})`,
    );
  }
  return ACCOUNT_SCREEN_SECTION_ORDER.map((id) => byId.get(id) as AccountSection);
}

/**
 * Render the account page. `overrides` replaces a section's body with HTML the lane already
 * produced (e.g. L-01's freeze-request outcome), so the page still shows every section.
 */
export async function renderAccountPage(
  sections: readonly AccountSection[],
  input: SectionInput,
  overrides: Readonly<Record<string, string>> = {},
): Promise<string> {
  const bodies = await Promise.all(
    sections.map(async (s) => {
      if (Object.hasOwn(overrides, s.id)) return overrides[s.id] as string;
      try {
        return await s.render(input);
      } catch {
        // C-04 says render should not throw; if one does, keep the rest of the page.
        return `<p class="section-error" role="alert">${escapeHtml(s.title)} could not be read.</p>`;
      }
    }),
  );
  const parts = sections.map(
    (s, i) =>
      `<section class="account-section" id="section-${escapeHtml(s.id)}" data-section="${escapeHtml(s.id)}">\n` +
      `<h2>${escapeHtml(s.title)}</h2>\n${bodies[i]}\n</section>`,
  );
  const body =
    `<main class="membership-account" data-screen="membership.account">\n` +
    `<h1>${escapeHtml(ACCOUNT_SCREEN_TITLE)}: ${escapeHtml(input.memberId)}</h1>\n` +
    `<p class="billing-month">Billing month: ${escapeHtml(input.billingMonth)}</p>\n` +
    `${parts.join('\n')}\n</main>`;
  return htmlDocument(`${ACCOUNT_SCREEN_TITLE} ${input.memberId} ${input.billingMonth}`, body);
}
