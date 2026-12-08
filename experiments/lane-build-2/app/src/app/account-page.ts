// The membership.account screen: places the lanes' C-06 sections in order. It decides nothing about content.
// Order (plan integration step; no rule gives one, so it follows the screen file's rule order):
//   L-01 fee (freeze weeks R-09 are inside the L-01 section), L-02 guests, L-03 late fees, L-04 packs.
import type { AccountSection, SectionBlock } from '../contracts/account-section/index.ts';
import { escapeHtml, notice, renderSection } from '../contracts/account-section/index.ts';

export type AccountSections = {
  membership: AccountSection; // L-01
  guests: AccountSection; // L-02
  lateFees: AccountSection; // L-03
  training: AccountSection; // L-04
};

export const SECTION_ORDER = ['membership', 'guests', 'lateFees', 'training'] as const satisfies readonly (keyof AccountSections)[];

/** Runs every section for the member and month and returns them in screen order. */
export async function accountBlocks(sections: AccountSections, memberId: string, billingMonth: string): Promise<SectionBlock[]> {
  return Promise.all(SECTION_ORDER.map(async (key): Promise<SectionBlock> => {
    try {
      return await sections[key](memberId, billingMonth);
    } catch (e) {
      // C-06 says sections do not throw; if one does, the rest of the screen still shows.
      return { id: key, title: key, bodyHtml: notice('missing', `This section could not be shown: ${(e as Error).message}`) };
    }
  }));
}

/** The full HTML page for one member's account. */
export async function renderAccountPage(sections: AccountSections, memberId: string, billingMonth: string): Promise<string> {
  const blocks = await accountBlocks(sections, memberId, billingMonth);
  return [
    '<!DOCTYPE html>',
    '<html lang="en"><head><meta charset="utf-8">',
    `<title>Member account ${escapeHtml(memberId)}</title></head>`,
    `<body><main data-screen="membership.account" data-member="${escapeHtml(memberId)}" data-month="${escapeHtml(billingMonth)}">`,
    `<h1>Member ${escapeHtml(memberId)}, ${escapeHtml(billingMonth)}</h1>`,
    ...blocks.map(renderSection),
    '</main></body></html>',
  ].join('\n');
}
