import type { FeeProvider } from '../../contracts/charges/index.ts';
import type { MemberReader, FreezeRecord } from '../../contracts/members/index.ts';
import type { AccountSection } from '../../contracts/account-section/index.ts';
import { createMemberStore } from './store.ts';
import type { MemberStore } from './store.ts';
import { DEFAULT_PLAN_FEES_FILE, DEFAULT_R04_FILE } from './fee.ts';
import type { MonthlyFee } from './fee.ts';
import { monthlyFeeFor, previewMonthlyCharge, runMonthlyCharge } from './monthly-charge.ts';
import type { ChargePreview, ChargeRunResult, MembershipDeps } from './monthly-charge.ts';
import { requestFreeze } from './freeze.ts';
import type { FreezeRequestResult } from './freeze.ts';
import { createMembershipSection } from './section.ts';
import type { PaymentsPort } from './payments.ts';

export { createMemberStore } from './store.ts';
export type { MemberStore, ChargeRecord } from './store.ts';
export { createStandInPayments } from './payments.ts';
export type { PaymentsPort, StandInPayments, PaymentRequest, PaymentResult } from './payments.ts';
export { computeMonthlyFee, loyaltyMonths, qualifiesForLoyalty, DEFAULT_R04_FILE, DEFAULT_PLAN_FEES_FILE } from './fee.ts';
export type { MonthlyFee, LoyaltyTerms } from './fee.ts';
export type { ChargePreview, ChargeRunResult } from './monthly-charge.ts';
export type { FreezeRequestResult } from './freeze.ts';
export { MEMBERSHIP_SECTION_ID } from './section.ts';

export interface MembershipLaneOptions {
  /** Folder of the member store (required; no default so nothing writes to shipped data by accident). */
  dataDir: string;
  payments: PaymentsPort;
  rulesFile?: string;
  planFeesFile?: string;
  now?: () => string;
}

export interface MembershipLane {
  store: MemberStore;
  /** The C-03 read interface, for L-02 and L-04. */
  reader: MemberReader;
  payments: PaymentsPort;
  /** Adds a C-05 fee provider whose items join the monthly charge. */
  registerFeeProvider(provider: FeeProvider): void;
  requestFreeze(request: FreezeRecord): FreezeRequestResult;
  monthlyFee(memberId: string, billingMonth: string): MonthlyFee;
  previewMonthlyCharge(memberId: string, billingMonth: string): Promise<ChargePreview>;
  runMonthlyCharge(memberId: string, billingMonth: string): Promise<ChargeRunResult>;
  section: AccountSection;
}

export function createMembershipLane(options: MembershipLaneOptions): MembershipLane {
  const store = createMemberStore(options.dataDir);
  const deps: MembershipDeps = {
    store,
    rulesFile: options.rulesFile ?? DEFAULT_R04_FILE,
    planFeesFile: options.planFeesFile ?? DEFAULT_PLAN_FEES_FILE,
    providers: [],
    payments: options.payments,
    now: options.now ?? (() => new Date().toISOString()),
  };
  return {
    store,
    reader: { getMember: (id) => store.getMember(id), getFreezes: (id) => store.getFreezes(id) },
    payments: options.payments,
    registerFeeProvider: (p) => void deps.providers.push(p),
    requestFreeze: (r) => requestFreeze(store, r),
    monthlyFee: (m, b) => monthlyFeeFor(deps, m, b),
    previewMonthlyCharge: (m, b) => previewMonthlyCharge(deps, m, b),
    runMonthlyCharge: (m, b) => runMonthlyCharge(deps, m, b),
    section: createMembershipSection(deps),
  };
}
