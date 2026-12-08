export type { ClassBooking, ClassesAdapter } from './classes-adapter.ts';
export type { ClassFeeProviderDeps } from './late-cancel.ts';
export {
  R12_RULE_KEY,
  R12_FEE_CENTS,
  R12_WINDOW_HOURS,
  lateCancelFeeCents,
  lateCancelFees,
  createClassFeeProvider,
} from './late-cancel.ts';
export { createClassesSection, formatCents } from './section.ts';

/** Path of this lane's rule-table rows, relative to the project root. */
export const R12_ROWS_PATH = 'data/rule-table/R-12.rows.json';
