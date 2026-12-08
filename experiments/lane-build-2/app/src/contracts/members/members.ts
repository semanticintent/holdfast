/** A member as other lanes see it. The store behind it is owned by L-01. */
export type Member = {
  memberId: string;
  /** Plan name. Plan names are owned by L-01; other lanes compare against their own config. */
  plan: string;
  /** ISO date (YYYY-MM-DD) the current unbroken membership began. */
  continuousStart: string;
};

/** A membership freeze. Both dates are ISO dates and both are inclusive (the freeze covers start..end). */
export type Freeze = {
  memberId: string;
  start: string;
  end: string;
};

/** Read interface other lanes use to fetch member and freeze records. */
export interface MemberReader {
  /** The member, or undefined if no member has this id. */
  getMember(memberId: string): Promise<Member | undefined>;
  /** That member's freezes, oldest start first; [] if none or unknown member. */
  getFreezes(memberId: string): Promise<Freeze[]>;
}
