// TEST DOUBLES AND TEST DATA ONLY. Invented fees and members; no real Payments, no network.
import { loadRuleRows } from '../../../src/contracts/rule-table/index.ts';
import type { RuleTableRow } from '../../../src/contracts/rule-table/index.ts';
import type { ClassFeeProvider } from '../../../src/contracts/class-fees/index.ts';
import type { MemberRecord } from '../../../src/contracts/member/index.ts';
import { testClassFeeProvider } from '../../fixtures/class-fees/index.ts';
import {
  createInMemoryChargeLedger,
  createInMemoryMemberAccounts,
} from '../../../src/lanes/billing/index.ts';
import type { BillingDeps, MonthlyCharge, PaymentsAdapter, PaymentResult } from '../../../src/lanes/billing/index.ts';

/** TEST: invented base monthly fee (not a business value). */
export const TEST_BASE_FEE_CENTS = 5000;

/** TEST rows in the R-04 shape with invented dates; values chosen to differ from the real rows where a test needs it. */
export function testR04Rows(thresholdMonths: number, discountPercent: number, extra: unknown[] = []): RuleTableRow[] {
  return loadRuleRows([
    { ruleKey: 'R-04', valueName: 'thresholdMonths', value: thresholdMonths, effectiveFrom: '2000-01-01' },
    { ruleKey: 'R-04', valueName: 'discountPercent', value: discountPercent, effectiveFrom: '2000-01-01' },
    ...extra,
  ]);
}

export type RecordingPayments = PaymentsAdapter & { calls: MonthlyCharge[] };

/** TEST Payments double: accepts every charge. */
export function acceptingPayments(): RecordingPayments {
  const calls: MonthlyCharge[] = [];
  return {
    calls,
    async submitMonthlyCharge(charge): Promise<PaymentResult> {
      calls.push(charge);
      return { ok: true, paymentRef: `TEST-PAY-${calls.length}` };
    },
  };
}

/** TEST Payments double: refuses every charge. */
export function refusingPayments(): RecordingPayments {
  const calls: MonthlyCharge[] = [];
  return {
    calls,
    async submitMonthlyCharge(charge): Promise<PaymentResult> {
      calls.push(charge);
      return { ok: false, error: 'TEST: card declined' };
    },
  };
}

/** TEST Payments double: errors (rejects) on every charge, as a timeout or outage would. */
export function throwingPayments(): RecordingPayments {
  const calls: MonthlyCharge[] = [];
  return {
    calls,
    async submitMonthlyCharge(charge): Promise<PaymentResult> {
      calls.push(charge);
      throw new Error('TEST: Payments timed out');
    },
  };
}

export function testDeps(opts: {
  members: MemberRecord[];
  feeCents?: number;
  r04Rows: readonly RuleTableRow[];
  payments?: PaymentsAdapter;
  classFees?: ClassFeeProvider;
}): BillingDeps {
  return {
    accounts: createInMemoryMemberAccounts(opts.members.map((member) => ({ member, monthlyFeeCents: opts.feeCents ?? TEST_BASE_FEE_CENTS }))),
    classFees: opts.classFees ?? testClassFeeProvider(),
    payments: opts.payments ?? acceptingPayments(),
    ledger: createInMemoryChargeLedger(),
    r04Rows: opts.r04Rows,
  };
}

/** TEST member factory: plainly marked id, given start date, no freezes unless given. */
export function testMember(membershipStart: string, freezes: MemberRecord['freezes'] = []): MemberRecord {
  return { memberId: `TEST-L01-${membershipStart}`, membershipStart, freezes };
}
