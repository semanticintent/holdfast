// Exports the membership.account review data from the PARALLEL build (experiments/lane-build-2/app).
// Seeds the fictional Jordan Reyes scenario into a fresh temp folder, then asks the build's own lane and
// contract functions for every value. This file formats the build's answers for display; it computes nothing.
//
//   node experiments/review-build-1/export-parallel.ts      (Node 22, type stripping, no install)
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  MembershipStore, requestFreeze, monthlyFee, formatFreezeDays, DEFAULT_R04_PATH,
} from '../lane-build-2/app/src/lanes/membership/index.ts';
import { createGuestPasses, fileVisitStore, DEFAULT_CONFIG_PATH } from '../lane-build-2/app/src/lanes/guests/index.ts';
import {
  createLateFeeService, standInClassesSource, fileLateFeeStore, DEFAULT_R12_ROWS_PATH, r12TermsOn,
} from '../lane-build-2/app/src/lanes/classes/index.ts';
import { createTrainingStore, computeExpiry, sessionsLeft, packStatus } from '../lane-build-2/app/src/lanes/training/index.ts';
import { freezeDaysRemaining, FREEZE_WEEKS_PER_YEAR } from '../lane-build-2/app/src/contracts/freeze-allowance/index.ts';
import { totalCents } from '../lane-build-2/app/src/contracts/charges/index.ts';
import { formatCents } from '../lane-build-2/app/src/contracts/account-section/index.ts';
import { displayDate, notAvailable } from './display.ts';

const TODAY = '2026-12-07';
const BILLING_MONTH = '2026-12';
const MEMBER = 'jordan-reyes';
const HERE = fileURLToPath(new URL('.', import.meta.url));

// ---- seed a fresh temp folder (never the build's data/ or config/) ----
const tmp = mkdtempSync(join(tmpdir(), 'holdfast-review-parallel-'));
const memberDir = join(tmp, 'membership');
mkdirSync(memberDir, { recursive: true });

// The build ships data/membership/plan-fees.json empty, so the base fee is supplied here (demo value).
const planFeesPath = join(tmp, 'plan-fees.json');
writeFileSync(planFeesPath, JSON.stringify([
  { ruleKey: 'plan-fee', valueName: 'Flex Monthly', value: 6000, effectiveFrom: '2025-01-01' },
], null, 2));

const store = new MembershipStore(memberDir);
await store.putMember({ memberId: MEMBER, plan: 'Flex Monthly', continuousStart: '2025-03-14' });
const freezeResult = await requestFreeze(store, { memberId: MEMBER, start: '2026-07-06', end: '2026-07-27' });

// Classes stand-in: the build's file-backed stand-in, pointed at a temp file. Times use an offset (Dec = -05:00).
const classesPath = join(tmp, 'stand-in-classes.json');
writeFileSync(classesPath, JSON.stringify({
  bookings: [{ bookingId: 'B-1', memberId: MEMBER, className: 'Spin', startsAt: '2026-12-02T18:00:00-05:00' }],
  cancellations: [{ cancellationId: 'C-1', bookingId: 'B-1', memberId: MEMBER, cancelledAt: '2026-12-02T15:05:00-05:00' }],
}, null, 2));
const lateFees = createLateFeeService({
  classes: standInClassesSource(classesPath),
  store: fileLateFeeStore(join(tmp, 'late-fees.json')),
  rulesPath: DEFAULT_R12_ROWS_PATH, // the build's shipped R-12 rows (read only)
});

const guests = createGuestPasses({ members: store, store: fileVisitStore(join(tmp, 'visits.json')), configPath: DEFAULT_CONFIG_PATH });

const training = createTrainingStore({ members: store, filePath: join(tmp, 'packs.json') });
const pack = await training.recordPurchase({ memberId: MEMBER, sessions: 5, purchased: '2026-11-02' });
const use1 = await training.useSession(pack.packId, '2026-11-09');
const use2 = await training.useSession(pack.packId, '2026-11-16');

// ---- ask the build ----
const member = await store.getMember(MEMBER);
const freezes = await store.getFreezes(MEMBER);
const freezeInput = freezeResult.ok
  ? 'Freeze 6–27 Jul 2026 entered with requestFreeze: accepted'
  : `Freeze 6–27 Jul 2026 entered with requestFreeze: refused by the build (${freezeResult.reason}${freezeResult.year ? `, ${freezeResult.year}` : ''}), so no freeze is stored`;

// R-04
let feeRow: { value: string; case: string };
try {
  const fee = monthlyFee(member!, freezes, BILLING_MONTH, { r04Path: DEFAULT_R04_PATH, planFeesPath });
  feeRow = {
    value: formatCents(fee.feeCents),
    case: fee.discountApplied
      ? `The build counted ${fee.loyaltyMonths} months and took ${fee.discountPercent}% (${formatCents(fee.discountCents)}) off the ${formatCents(fee.baseFeeCents)} fee.`
      : `The build counted ${fee.loyaltyMonths} of ${fee.thresholdMonths} months and gave no discount.`,
  };
} catch (e) {
  feeRow = { value: notAvailable(e), case: 'The build could not work out the monthly fee.' };
}

// R-12
let lateRow: { value: string; case: string };
try {
  const items = await lateFees.provider.chargesFor(MEMBER, BILLING_MONTH);
  lateRow = {
    value: formatCents(totalCents(items)),
    case: items.length === 0
      ? `The build recorded no late-cancellation fee for the 6:00 pm Spin cancelled at 3:05 pm${
        r12TermsOn(DEFAULT_R12_ROWS_PATH, '2026-12-02') === undefined ? ': it has no R-12 row in force on 2 Dec 2026' : ''}.`
      : `The build recorded ${items.length} late-cancellation fee(s): ${items.map((i) => formatCents(i.amountCents)).join(', ')}.`,
  };
} catch (e) {
  lateRow = { value: notAvailable(e), case: 'The build could not read late-cancellation fees.' };
}

// R-07
let guestValue: string;
try {
  const a = await guests.allowance(MEMBER, BILLING_MONTH);
  guestValue = a.eligible ? `${a.remaining} of ${a.perMonth}` : `Not eligible (${a.reason})`;
} catch (e) {
  guestValue = notAvailable(e);
}

// R-09
const year = BILLING_MONTH.slice(0, 4);
const freezeValue = `${formatFreezeDays(freezeDaysRemaining(freezes, Number(year)))} of ${FREEZE_WEEKS_PER_YEAR} weeks left in ${year}`;

// R-15
const packs = await training.listPacks(MEMBER);
const freezesForExpiry = await training.freezesForExpiry(MEMBER);
const p = packs[0]!;
const expiry = computeExpiry(p.purchased, freezesForExpiry);
const status = packStatus(p, TODAY, freezesForExpiry);
const trainingValue = `${sessionsLeft(p)}, expire ${displayDate(expiry)}`;

const data = {
  screen: 'membership.account',
  title: 'Jordan Reyes',
  subtitle: `Member since ${displayDate(member!.continuousStart)} · ${member!.plan} plan · Harbour Lane Fitness (fictional)`,
  note: `Fictional club, member and data. Every value comes from the parallel build (experiments/lane-build-2/app), seeded in a temp folder by export-parallel.ts; today ${displayDate(TODAY)}, billing month ${BILLING_MONTH}.`,
  sections: [
    {
      heading: 'Billing',
      rows: [
        {
          label: 'Monthly fee',
          value: feeRow.value,
          rule: 'R-04',
          inputs: `Base fee $60.00 (demo value: the build ships data/membership/plan-fees.json empty) · member since 14 Mar 2025 · ${freezeInput} · R-04 rows as shipped`,
          case: feeRow.case,
        },
        {
          label: 'Class late-cancellation fees this month',
          value: lateRow.value,
          rule: 'R-12',
          inputs: '6:00 pm Spin on 2 Dec, cancelled at 3:05 pm (2 h 55 m before), times given at -05:00 · R-12 rows as shipped · stand-in Classes',
          case: lateRow.case,
        },
        {
          label: 'Guest passes left this month',
          value: guestValue,
          rule: 'R-07',
          inputs: 'No guest visits this month · config/guest-passes.json as shipped',
        },
      ],
    },
    {
      heading: 'Membership',
      rows: [
        {
          label: 'Freeze weeks available',
          value: freezeValue,
          rule: 'R-09',
          inputs: freezeInput,
        },
        {
          label: 'Personal training sessions left',
          value: trainingValue,
          rule: 'R-15',
          inputs: `5-pack bought 2 Nov 2026 · 2 used (demo dates 9 and 16 Nov 2026; build answered ${use1.ok ? 'accepted' : 'refused'}, ${use2.ok ? 'accepted' : 'refused'})`,
          case: `The build shows ${sessionsLeft(p)} sessions left, expiring ${displayDate(expiry)}, status on ${displayDate(TODAY)}: ${status}.`,
        },
      ],
    },
  ],
};

mkdirSync(join(HERE, 'data'), { recursive: true });
writeFileSync(join(HERE, 'data', 'parallel.json'), `${JSON.stringify(data, null, 2)}\n`);
console.log(`Wrote data/parallel.json (seeded in ${tmp})`);
