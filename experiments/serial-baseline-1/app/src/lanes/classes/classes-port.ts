/** A cancellation as read from the Classes system. Times are local "YYYY-MM-DDTHH:mm". */
export interface ClassCancellation {
  bookingId: string;
  memberId: string;
  className: string;
  /** Class start; undefined when Classes has the cancellation but the booking is missing. */
  classStart?: string;
  cancelledAt: string;
}

/** What L-03 needs from the Classes system. Rejects when Classes is unavailable. */
export interface ClassesPort {
  readonly kind: 'real' | 'stand-in';
  /** The member's cancellations made in the billing month (YYYY-MM). */
  cancellationsFor(memberId: string, billingMonth: string): Promise<ClassCancellation[]>;
}

export interface StandInClasses extends ClassesPort {
  readonly kind: 'stand-in';
  add(cancellation: ClassCancellation): void;
  setAvailable(available: boolean): void;
}

/**
 * STAND-IN Classes. No real Classes system or API description is available to this build, so no real
 * adapter is built; this stand-in serves cancellations from memory and can be switched to "unavailable".
 */
export function createStandInClasses(initial: readonly ClassCancellation[] = []): StandInClasses {
  const rows = initial.map((c) => ({ ...c }));
  let available = true;
  return {
    kind: 'stand-in',
    add: (c) => void rows.push({ ...c }),
    setAvailable: (a) => {
      available = a;
    },
    async cancellationsFor(memberId, billingMonth) {
      if (!available) throw new Error('Classes system unavailable');
      return rows.filter((c) => c.memberId === memberId && c.cancelledAt.slice(0, 7) === billingMonth).map((c) => ({ ...c }));
    },
  };
}
