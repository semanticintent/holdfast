/** C-03 member and freeze records. Dates are ISO strings (YYYY-MM-DD). */

export interface MemberRecord {
  memberId: string;
  /** Plan name, e.g. as named in the rules ("Flex Monthly"). Plan prices are not part of this contract. */
  plan: string;
  /** First day of the member's current unbroken membership. */
  continuousStart: string;
}

export interface FreezeRecord {
  memberId: string;
  /** First frozen day. */
  startDate: string;
  /** Last frozen day, inclusive (a one-week freeze from 2026-07-01 ends 2026-07-07). */
  endDate: string;
}

/** Read interface other lanes use. The store behind it is owned by L-01. */
export interface MemberReader {
  /** The member, or undefined if unknown. */
  getMember(memberId: string): MemberRecord | undefined;
  /** All stored freezes for the member, ordered by startDate. Empty if none or unknown member. */
  getFreezes(memberId: string): FreezeRecord[];
}
