// Exports the membership.account review data from the SERIAL build (experiments/serial-baseline-1/app).
// Seeds the fictional Jordan Reyes scenario into a fresh temp folder, then asks the build's own lane and
// contract functions for every value. This file formats the build's answers for display; it computes nothing.
//
//   node experiments/review-build-1/export-serial.ts      (Node 22, type stripping, no install)
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createMembershipLane, createStandInPayments, DEFAULT_R04_FILE, DEFAULT_PLAN_FEES_FILE,
} from '../serial-baseline-1/app/src/lanes/membership/index.ts';
import { formatWeeksDays } from '../serial-baseline-1/app/src/lanes/membership/section.ts';
import { createGuestLane, DEFAULT_GUEST_CONFIG_FILE } from '../serial-baseline-1/app/src/lanes/guests/index.ts';
import { createClassesLane, createStandInClasses, DEFAULT_R12_FILE } from '../serial-baseline-1/app/src/lanes/classes/index.ts';
import { createTrainingLane } from '../serial-baseline-1/app/src/lanes/training/index.ts';
import { daysRemaining, FREEZE_WEEKS_PER_YEAR } from '../serial-baseline-1/app/src/contracts/freeze-allowance/index.ts';
import { sumCents } from '../serial-baseline-1/app/src/contracts/charges/index.ts';
import { formatCents } from '../serial-baseline-1/app/src/contracts/account-section/index.ts';
import { displayDate, notAvailable } from './display.ts';

const TODAY = '2026-12-07';
const BILLING_MONTH = '2026-12';
const MEMBER = 'jordan-reyes';
const HERE = fileURLToPath(new URL('.', import.meta.url));

// ---- seed a fresh temp folder (never the build's data/ or config/) ----
const tmp = mkdtempSync(join(tmpdir(), 'holdfast-review-serial-'));

const membership = createMembershipLane({
  dataDir: join(tmp, 'membership'),
  payments: createStandInPayments(),
  rulesFile: DEFAULT_R04_FILE, // shipped R-04 rows (read only)
  planFeesFile: DEFAULT_PLAN_FEES_FILE, // shipped plan fees (read only): the build ships a Flex Monthly fee
  now: () => `${TODAY}T12:00:00.000Z`,
});
membership.store.addMember({ memberId: MEMBER, plan: 'Flex Monthly', continuousStart: '2025-03-14' });
const freezeResult = membership.requestFreeze({ memberId: MEMBER, startDate: '2026-07-06', endDate: '2026-07-27' });

// Classes stand-in: the build's in-memory stand-in. Times are local wall-clock, no offset (as the build expects).
const classes = createStandInClasses([
  { bookingId: 'B-1', memberId: MEMBER, className: 'Spin', classStart: '2026-12-02T18:00', cancelledAt: '2026-12-02T15:05' },
]);
const classesLane = createClassesLane({ dataDir: join(tmp, 'classes'), classes, rulesFile: DEFAULT_R12_FILE });
membership.registerFeeProvider(classesLane.feeProvider);

const guests = createGuestLane({ dataDir: join(tmp, 'guests'), members: membership.reader, configFile: DEFAULT_GUEST_CONFIG_FILE });

const training = createTrainingLane({ dataDir: join(tmp, 'training'), members: membership.reader, today: () => TODAY });
const purchase = training.recordPurchase({ packId: 'PT-1', memberId: MEMBER, sessions: 5, purchaseDate: '2026-11-02' });
const use1 = training.useSession('PT-1', '2026-11-09');
const use2 = training.useSession('PT-1', '2026-11-16');

// ---- ask the build ----
const member = membership.reader.getMember(MEMBER)!;
const freezes = membership.reader.getFreezes(MEMBER);
const freezeInput = freezeResult.stored
  ? 'Freeze 6–27 Jul 2026 entered with requestFreeze: accepted'
  : `Freeze 6–27 Jul 2026 entered with requestFreeze: refused by the build ("${freezeResult.reason}"), so no freeze is stored`;

// R-04
let feeRow: { value: string; case: string };
let baseText = 'Base fee: none (the build gave no fee)';
try {
  const fee = membership.monthlyFee(MEMBER, BILLING_MONTH);
  baseText = `Base fee ${formatCents(fee.baseCents)}`;
  feeRow = {
    value: formatCents(fee.netCents),
    case: fee.discountCents > 0
      ? `The build counted ${fee.loyaltyMonths} months and took ${fee.discountPercent}% (${formatCents(fee.discountCents)}) off the ${formatCents(fee.baseCents)} fee.`
      : `The build counted ${fee.loyaltyMonths} of ${fee.monthsThreshold} months and gave no discount.`,
  };
} catch (e) {
  feeRow = { value: notAvailable(e), case: 'The build could not work out the monthly fee.' };
}

// R-12
let lateRow: { value: string; case: string };
try {
  const items = await classesLane.feeProvider.chargesFor(MEMBER, BILLING_MONTH);
  lateRow = {
    value: formatCents(sumCents(items)),
    case: items.length === 0
      ? 'The build recorded no late-cancellation fee for the 6:00 pm Spin cancelled at 3:05 pm.'
      : `Jordan cancelled the 6:00 pm Spin at 3:05 pm; the build recorded a late-cancellation fee of ${items.map((i) => formatCents(i.amountCents)).join(', ')}.`,
  };
} catch (e) {
  lateRow = { value: notAvailable(e), case: 'The build could not read late-cancellation fees.' };
}

// R-07
let guestValue: string;
try {
  const s = guests.status(MEMBER, BILLING_MONTH);
  guestValue = s.eligible ? `${s.remaining} of ${s.passesPerMonth}` : `Not eligible (plan ${s.plan ?? 'unknown'})`;
} catch (e) {
  guestValue = notAvailable(e);
}

// R-09
const year = BILLING_MONTH.slice(0, 4);
const freezeValue = `${formatWeeksDays(daysRemaining(freezes, Number(year)))} of ${FREEZE_WEEKS_PER_YEAR} weeks left in ${year}`;

// R-15
const [p] = training.packsFor(MEMBER, TODAY);
const trainingValue = p === undefined ? 'Not available: the build lists no pack' : `${p.sessionsLeft}, expire ${displayDate(p.expiryDate)}`;
const trainingCase = p === undefined
  ? `The build did not record the pack (${purchase.recorded ? 'recorded' : purchase.reason}).`
  : `The build shows ${p.sessionsLeft} sessions left, expiring ${displayDate(p.expiryDate)}, ${p.expired ? 'expired' : 'active'} on ${displayDate(TODAY)}.`;
const useText = (u: typeof use1) => (u.accepted ? 'accepted' : `refused: ${u.reason}`);

const data = {
  screen: 'membership.account',
  title: 'Jordan Reyes',
  subtitle: `Member since ${displayDate(member.continuousStart)} · ${member.plan} plan · Harbour Lane Fitness (fictional)`,
  note: `Fictional club, member and data. Every value comes from the serial build (experiments/serial-baseline-1/app), seeded in a temp folder by export-serial.ts; today ${displayDate(TODAY)}, billing month ${BILLING_MONTH}.`,
  sections: [
    {
      heading: 'Billing',
      rows: [
        {
          label: 'Monthly fee',
          value: feeRow.value,
          rule: 'R-04',
          inputs: `${baseText} from the build's shipped data/membership/plan-fees.json (marked ASSUMED there; the $60.00 demo value was not supplied) · member since 14 Mar 2025 · ${freezeInput} · R-04 rows as shipped`,
          case: feeRow.case,
        },
        {
          label: 'Class late-cancellation fees this month',
          value: lateRow.value,
          rule: 'R-12',
          inputs: '6:00 pm Spin on 2 Dec, cancelled at 3:05 pm (2 h 55 m before), local times with no offset · R-12 rows as shipped · stand-in Classes',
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
          inputs: `5-pack bought 2 Nov 2026 · 2 used (demo dates 9 and 16 Nov 2026; build answered ${useText(use1)}, ${useText(use2)})`,
          case: trainingCase,
        },
      ],
    },
  ],
};

mkdirSync(join(HERE, 'data'), { recursive: true });
writeFileSync(join(HERE, 'data', 'serial.json'), `${JSON.stringify(data, null, 2)}\n`);
console.log(`Wrote data/serial.json (seeded in ${tmp})`);
