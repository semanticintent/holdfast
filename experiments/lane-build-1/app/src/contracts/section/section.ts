/** What every account-screen section is given. */
export type SectionInput = {
  memberId: string;
  /** Billing month `YYYY-MM`, e.g. "2026-12". */
  billingMonth: string;
};

/**
 * One lane's part of the membership.account screen. `render` returns an HTML
 * fragment (escape all text with `escapeHtml` from src/shell). It should not
 * throw: when a lane's data cannot be read it renders a message saying so.
 */
export type AccountSection = {
  /** Stable id, unique across lanes, e.g. "billing". */
  id: string;
  /** Plain-text heading the page shows for this section. */
  title: string;
  render(input: SectionInput): string | Promise<string>;
};
