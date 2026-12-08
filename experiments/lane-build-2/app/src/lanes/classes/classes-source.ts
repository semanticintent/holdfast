// The boundary with the Classes system: bookings and cancellations.
import { readFileSync } from 'node:fs';

/** A class booking as Classes reports it. Date-times are ISO with an offset, in the studio's local time. */
export type ClassBooking = {
  bookingId: string;
  memberId: string;
  className: string;
  /** e.g. "2026-12-21T18:00:00-05:00" */
  startsAt: string;
};

/** A cancellation of a booking. */
export type ClassCancellation = {
  cancellationId: string;
  bookingId: string;
  memberId: string;
  /** e.g. "2026-12-21T15:05:00-05:00"; its written date decides the billing month. */
  cancelledAt: string;
};

/** Thrown when the Classes system cannot be read. */
export class ClassesUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ClassesUnavailableError';
  }
}

/** Read access to Classes. `kind` says whether this is the real system or a stand-in. */
export interface ClassesSource {
  readonly kind: 'real' | 'stand-in';
  /** The member's cancellations whose cancelledAt date falls in billingMonth (YYYY-MM). Throws ClassesUnavailableError. */
  getCancellations(memberId: string, billingMonth: string): Promise<ClassCancellation[]>;
  /** The bookings with these ids that Classes knows; missing ids are simply absent. Throws ClassesUnavailableError. */
  getBookings(bookingIds: readonly string[]): Promise<ClassBooking[]>;
}

const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

/** True for an ISO date-time with an explicit offset (or Z). */
export function isZonedDateTime(s: unknown): s is string {
  return typeof s === 'string' && DATE_TIME.test(s) && !Number.isNaN(Date.parse(s));
}

type StandInFile = { bookings: ClassBooking[]; cancellations: ClassCancellation[] };

function str(v: unknown, what: string): string {
  if (typeof v !== 'string' || v === '') throw new Error(`stand-in Classes: ${what} must be a non-empty string`);
  return v;
}

function parseStandIn(data: unknown): StandInFile {
  const d = data as Partial<StandInFile> | null;
  if (d === null || typeof d !== 'object' || !Array.isArray(d.bookings) || !Array.isArray(d.cancellations)) {
    throw new Error('stand-in Classes: expected { bookings: [], cancellations: [] }');
  }
  const bookings = d.bookings.map((b, i) => {
    const r = { bookingId: str(b.bookingId, `bookings[${i}].bookingId`), memberId: str(b.memberId, `bookings[${i}].memberId`),
      className: str(b.className, `bookings[${i}].className`), startsAt: str(b.startsAt, `bookings[${i}].startsAt`) };
    if (!isZonedDateTime(r.startsAt)) throw new Error(`stand-in Classes: bookings[${i}].startsAt must be an ISO date-time with offset`);
    return r;
  });
  const cancellations = d.cancellations.map((c, i) => {
    const r = { cancellationId: str(c.cancellationId, `cancellations[${i}].cancellationId`), bookingId: str(c.bookingId, `cancellations[${i}].bookingId`),
      memberId: str(c.memberId, `cancellations[${i}].memberId`), cancelledAt: str(c.cancelledAt, `cancellations[${i}].cancelledAt`) };
    if (!isZonedDateTime(r.cancelledAt)) throw new Error(`stand-in Classes: cancellations[${i}].cancelledAt must be an ISO date-time with offset`);
    return r;
  });
  return { bookings, cancellations };
}

/**
 * Stand-in for Classes: reads bookings and cancellations from a JSON file (read on every call).
 * Used because no real Classes system is reachable from this build. A missing or unreadable file
 * is treated as Classes being unavailable.
 */
export function standInClassesSource(path: string): ClassesSource {
  const load = (): StandInFile => {
    try {
      return parseStandIn(JSON.parse(readFileSync(path, 'utf8')));
    } catch (e) {
      throw new ClassesUnavailableError(`stand-in Classes could not be read: ${(e as Error).message}`);
    }
  };
  return {
    kind: 'stand-in',
    async getCancellations(memberId, billingMonth) {
      return load().cancellations.filter((c) => c.memberId === memberId && c.cancelledAt.slice(0, 7) === billingMonth).map((c) => ({ ...c }));
    },
    async getBookings(bookingIds) {
      const ids = new Set(bookingIds);
      return load().bookings.filter((b) => ids.has(b.bookingId)).map((b) => ({ ...b }));
    },
  };
}

/** A source for when Classes is down: every call throws ClassesUnavailableError. */
export function unavailableClassesSource(kind: 'real' | 'stand-in' = 'real'): ClassesSource {
  const fail = async (): Promise<never> => { throw new ClassesUnavailableError('Classes is unavailable'); };
  return { kind, getCancellations: fail, getBookings: fail };
}
