// L-01 membership lane: public surface for the integration pass.
export { MembershipStore, DEFAULT_MEMBERSHIP_DATA_DIR } from './store.ts';
export type { MonthlyChargeRecord } from './store.ts';
export { requestFreeze } from './freeze.ts';
export type { FreezeRequestResult } from './freeze.ts';
export { monthlyFee, baseFeeCents, loyaltyMonths, qualifiesForDiscount, DEFAULT_R04_PATH, DEFAULT_PLAN_FEES_PATH } from './fee.ts';
export type { MonthlyFee, FeePaths } from './fee.ts';
export { buildMonthlyCharge, runMonthlyCharge, FeeProviderError, monthlyFeeReference, idempotencyKey } from './monthly-charge.ts';
export type { MembershipDeps, MonthlyCharge, RunResult } from './monthly-charge.ts';
export { createStandInPayments, PaymentsError } from './payments.ts';
export type { PaymentsGateway, PaymentRequest, PaymentReceipt, StandInPayments } from './payments.ts';
export { createMembershipSection, MEMBERSHIP_SECTION_ID, MEMBERSHIP_SECTION_TITLE, formatFreezeDays } from './section.ts';
export * as membershipChoices from './choices.ts';
