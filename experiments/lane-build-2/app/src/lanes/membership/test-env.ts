// TEST HELPER ONLY (imported by *.test.ts). Builds a membership store and rule files in a temp folder,
// never touching data/membership/. Plan fees here are invented test values, not business values.
import { copyFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Freeze, Member } from '../../contracts/members/index.ts';
import type { ChargeProvider } from '../../contracts/charges/index.ts';
import type { RuleRow } from '../../contracts/rule-table/index.ts';
import { TEST_PLAN_A, TEST_PLAN_B } from '../../contracts/members/fixtures.ts';
import { PLAN_FEE_RULE_KEY } from './choices.ts';
import { DEFAULT_R04_PATH } from './fee.ts';
import { MembershipStore } from './store.ts';
import type { MembershipDeps } from './monthly-charge.ts';
import { createStandInPayments } from './payments.ts';
import type { StandInPayments } from './payments.ts';

export const TEST_FEE_A_CENTS = 5000;
export const TEST_FEE_B_CENTS = 3333;

export const TEST_PLAN_FEE_ROWS: readonly RuleRow[] = [
  { ruleKey: PLAN_FEE_RULE_KEY, valueName: TEST_PLAN_A, value: TEST_FEE_A_CENTS, effectiveFrom: '2020-01-01' },
  { ruleKey: PLAN_FEE_RULE_KEY, valueName: TEST_PLAN_B, value: TEST_FEE_B_CENTS, effectiveFrom: '2020-01-01' },
];

export type TestEnv = {
  dir: string;
  store: MembershipStore;
  payments: StandInPayments;
  r04Path: string;
  planFeesPath: string;
  deps: MembershipDeps;
};

export async function makeTestEnv(opts: {
  members?: readonly Member[];
  freezes?: readonly Freeze[];
  feeProviders?: readonly ChargeProvider[];
  today?: string;
} = {}): Promise<TestEnv> {
  const dir = mkdtempSync(join(tmpdir(), 'l01-test-'));
  const store = new MembershipStore(join(dir, 'membership'));
  for (const m of opts.members ?? []) await store.putMember(m);
  for (const f of opts.freezes ?? []) await store.addFreeze(f);
  const r04Path = join(dir, 'R-04.json');
  copyFileSync(DEFAULT_R04_PATH, r04Path); // the real rows, copied so tests can change them
  const planFeesPath = join(dir, 'plan-fees.json');
  writeFileSync(planFeesPath, JSON.stringify(TEST_PLAN_FEE_ROWS));
  const payments = createStandInPayments();
  const today = opts.today ?? '2026-12-08';
  const deps: MembershipDeps = {
    store,
    feeProviders: opts.feeProviders ?? [],
    payments,
    paths: { r04Path, planFeesPath },
    today: () => today,
  };
  return { dir, store, payments, r04Path, planFeesPath, deps };
}
