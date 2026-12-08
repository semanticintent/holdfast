import type { AccountSection, SectionBlock } from '../contracts/account-section/index.ts';
import { escapeHtml, renderSection, unavailableBlock } from '../contracts/account-section/index.ts';

/**
 * Sections of the membership.account screen, in the screen file's rule order (no rule gives an order):
 * L-01 fee (R-04, freeze weeks R-09 inside its section), L-02 guests (R-07), L-03 late fees (R-12), L-04 packs (R-15).
 */
export interface AccountPageSections {
  membership: AccountSection;
  guests: AccountSection;
  lateCancellations: AccountSection;
  trainingPacks: AccountSection;
}

export const SECTION_ORDER: readonly (keyof AccountPageSections)[] = ['membership', 'guests', 'lateCancellations', 'trainingPacks'];

async function safely(name: string, section: AccountSection, memberId: string, billingMonth: string): Promise<SectionBlock> {
  try {
    return await section(memberId, billingMonth);
  } catch (e) {
    return unavailableBlock(name, name, `This section could not be shown: ${e instanceof Error ? e.message : String(e)}`);
  }
}

export async function renderAccountPage(sections: AccountPageSections, memberId: string, billingMonth: string): Promise<string> {
  const blocks = await Promise.all(SECTION_ORDER.map((key) => safely(key, sections[key], memberId, billingMonth)));
  const title = `Member account ${memberId}, ${billingMonth}`;
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head>
<body>
<main data-screen="membership.account">
<h1>${escapeHtml(title)}</h1>
${blocks.map(renderSection).join('\n')}
</main>
</body>
</html>
`;
}
