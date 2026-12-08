/** C-06 account-screen section (membership.account screen). */

export interface SectionBlock {
  /** Stable id, used as data-section on the rendered block. */
  id: string;
  /** Plain-text title (escaped when rendered). */
  title: string;
  /** Body HTML. Built with the primitives below; any text in it is already escaped. */
  bodyHtml: string;
}

/** A section takes (memberId, billingMonth YYYY-MM) and returns a titled block. Each lane renders its own. */
export type AccountSection = (memberId: string, billingMonth: string) => Promise<SectionBlock>;
