// L-03 class late-cancellation fees (R-12). Public surface for the integration pass.
export type { ClassBooking, ClassCancellation, ClassesSource } from './classes-source.ts';
export { ClassesUnavailableError, standInClassesSource, unavailableClassesSource, isZonedDateTime } from './classes-source.ts';
export type { LateFee, LateFeeStore } from './fee-store.ts';
export { fileLateFeeStore, memoryLateFeeStore } from './fee-store.ts';
export type { R12Terms } from './late-cancellation.ts';
export { isLateCancellation, lateCancellationFeeCents } from './late-cancellation.ts';
export { r12TermsOn, R12_KEY, R12_FEE_CENTS, R12_WINDOW_MINUTES } from './rules.ts';
export type { Assessment, LateFeeService, LateFeeServiceDeps } from './late-fees.ts';
export { createLateFeeService, SECTION_ID, SECTION_TITLE } from './late-fees.ts';
export {
  CLASSES_ADAPTER_IN_USE, FEE_AT_EXACT_BOUNDARY, FEE_WHEN_CANCELLED_AFTER_START, MISSING_BOOKING_HANDLING,
  RULE_DATE_IS_CANCELLATION_DATE, SHOW_RECORDED_FEES_WHEN_CLASSES_DOWN,
  DEFAULT_R12_ROWS_PATH, DEFAULT_STAND_IN_CLASSES_PATH, DEFAULT_LATE_FEE_STORE_PATH,
} from './decisions.ts';

import { CLASSES_ADAPTER_IN_USE, DEFAULT_LATE_FEE_STORE_PATH, DEFAULT_R12_ROWS_PATH, DEFAULT_STAND_IN_CLASSES_PATH } from './decisions.ts';
import { standInClassesSource } from './classes-source.ts';
import type { ClassesSource } from './classes-source.ts';
import { fileLateFeeStore } from './fee-store.ts';
import { createLateFeeService } from './late-fees.ts';

/**
 * The app's default L-03 service: the Classes adapter in use (stand-in unless `classes` is given),
 * the fee record in data/classes/late-fees.json, and R-12 rows from data/rules/R-12.json.
 * Gives `{ provider, section, assess, classesKind }`.
 */
export function createDefaultLateFeeService(classes?: ClassesSource) {
  if (classes === undefined && CLASSES_ADAPTER_IN_USE !== 'stand-in') throw new Error('no real Classes adapter is built; pass one');
  return createLateFeeService({
    classes: classes ?? standInClassesSource(DEFAULT_STAND_IN_CLASSES_PATH),
    store: fileLateFeeStore(DEFAULT_LATE_FEE_STORE_PATH),
    rulesPath: DEFAULT_R12_ROWS_PATH,
  });
}
