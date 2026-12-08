// TEST DATA ONLY. Ids, members and classes are invented (TEST-...). Import only from *.test.ts.
import { mkdtempSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ClassBooking, ClassCancellation } from './classes-source.ts';
import { standInClassesSource } from './classes-source.ts';
import type { ClassesSource } from './classes-source.ts';
import { DEFAULT_R12_ROWS_PATH } from './decisions.ts';
import { fileLateFeeStore } from './fee-store.ts';
import { createLateFeeService } from './late-fees.ts';

export const M1 = 'TEST-M-301';
export const M2 = 'TEST-M-302';
/** A day after R-12 goes live (2026-12-18). Times are studio-local with an offset. */
export const DAY = '2026-12-21';
export const at = (hhmm: string, day = DAY) => `${day}T${hhmm}:00-05:00`;

export function booking(id: string, startsAt: string, memberId = M1, className = 'TEST Spin'): ClassBooking {
  return { bookingId: id, memberId, className, startsAt };
}
export function cancellation(id: string, bookingId: string, cancelledAt: string, memberId = M1): ClassCancellation {
  return { cancellationId: id, bookingId, memberId, cancelledAt };
}

export function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'l03-test-'));
}

/** A temp workspace: a copy of the real R-12 rows, a stand-in Classes file and an empty fee store file path. */
export function workspace(bookings: ClassBooking[], cancellations: ClassCancellation[]) {
  const dir = tempDir();
  const rulesPath = join(dir, 'R-12.json');
  copyFileSync(DEFAULT_R12_ROWS_PATH, rulesPath);
  const classesPath = join(dir, 'classes.json');
  writeFileSync(classesPath, JSON.stringify({ bookings, cancellations }));
  const storePath = join(dir, 'late-fees.json');
  const make = (classes: ClassesSource = standInClassesSource(classesPath)) =>
    createLateFeeService({ classes, store: fileLateFeeStore(storePath), rulesPath });
  return { dir, rulesPath, classesPath, storePath, make };
}
