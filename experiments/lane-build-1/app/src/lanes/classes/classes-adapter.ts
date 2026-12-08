/**
 * Adapter to the outside Classes system (bookings and cancellations).
 * The integration pass supplies a real implementation; tests use a double.
 */

/** One class booking as the Classes system reports it. */
export type ClassBooking = {
  bookingId: string;
  /** Class name as shown to the member, e.g. "Spin". */
  className: string;
  /** ISO date-time the class starts, e.g. "2026-12-03T18:00:00-05:00". */
  classStartsAt: string;
  /** ISO date-time the booking was cancelled, or null if it was not cancelled. */
  cancelledAt: string | null;
};

export interface ClassesAdapter {
  /**
   * The member's bookings relevant to a billing month (`YYYY-MM`), including cancelled ones.
   * Rejects (or throws) when the Classes system cannot be read.
   */
  bookingsFor(memberId: string, billingMonth: string): Promise<readonly ClassBooking[]>;
}
