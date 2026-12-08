// App entry point: loads each lane's rows/config, builds the lanes' sections and wires them together.
// `createApp()` gives an in-process request handler (tests); `start()` listens on a port.
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { loadRuleRows } from '../contracts/rule-table/index.ts';
import type { RuleTableRow } from '../contracts/rule-table/index.ts';
import type { ClassFeeProvider } from '../contracts/class-fees/index.ts';
import type { AccountSection } from '../contracts/section/index.ts';
import type { BillingAccount, BillingDeps, BillingSection, ChargeOutcome, MonthlyCharge, PaymentsAdapter } from '../lanes/billing/index.ts';
import type { ClassBooking, ClassesAdapter } from '../lanes/classes/index.ts';
import type { GuestPassConfig, GuestVisit } from '../lanes/guests/index.ts';
import type { TrainingPack } from '../lanes/training/index.ts';
import { LANE_MODULES } from './lane-registry.ts';
import { orderSections } from './account-page.ts';
import { dispatch, FREEZE_REQUEST_PATH } from './routes.ts';

const { billing, guests, classes, training } = LANE_MODULES;

// ───────────────────────────── DEMO DATA (review build only) ─────────────────────────────
// There are no real member, plan, guest-visit or pack stores, and no real Payments or Classes
// systems. Everything below is invented demo data for ONE plainly marked demo member.
// It holds no business rule: fees, discounts, windows, pass counts and expiry are all the lanes'.

export const DEMO_MEMBER_ID = 'DEMO-MEMBER-001';

/** DEMO: account data. The base fee is account data (no rule gives an amount). */
export const DEMO_ACCOUNTS: readonly BillingAccount[] = [
  {
    member: { memberId: DEMO_MEMBER_ID, membershipStart: '2025-06-01', freezes: [{ startDate: '2026-03-02', weeks: 1 }] },
    monthlyFeeCents: 5000,
  },
];

/** DEMO: plan name per member, spelled as in config/guest-passes.json. */
export const DEMO_PLANS: Readonly<Record<string, string>> = { [DEMO_MEMBER_ID]: 'Flex Monthly' };

/** DEMO: guest visits already recorded (one on Saturday 2026-12-05). */
export const DEMO_GUEST_VISITS: Readonly<Record<string, GuestVisit[]>> = {
  [DEMO_MEMBER_ID]: [{ date: '2026-12-05', outcome: 'used' }],
};

/** DEMO: personal training packs. */
export const DEMO_PACKS: readonly TrainingPack[] = [
  { packId: 'DEMO-PACK-1', memberId: DEMO_MEMBER_ID, purchaseDate: '2026-11-02', sessionsTotal: 5, sessionsUsed: 2 },
];

/**
 * DEMO: class bookings as a Classes system would report them (raw times only).
 * Whether a cancellation is late, and what it costs, is decided by L-03 from the R-12 rows.
 */
export const DEMO_CLASS_BOOKINGS: Readonly<Record<string, readonly ClassBooking[]>> = {
  [DEMO_MEMBER_ID]: [
    { bookingId: 'DEMO-BK-1', className: 'Spin', classStartsAt: '2026-12-03T18:00:00-05:00', cancelledAt: '2026-12-03T16:00:00-05:00' },
    { bookingId: 'DEMO-BK-2', className: 'Yoga', classStartsAt: '2026-12-10T09:00:00-05:00', cancelledAt: '2026-12-08T09:00:00-05:00' },
    { bookingId: 'DEMO-BK-3', className: 'Pilates', classStartsAt: '2026-12-12T10:00:00-05:00', cancelledAt: null },
  ],
};

/**
 * STAND-IN for the Classes system (L-03 ships only the ClassesAdapter interface).
 * Returns the fixed demo bookings above; unknown members have none. No filtering, no fee logic.
 */
export function createDemoClassesAdapter(
  bookings: Readonly<Record<string, readonly ClassBooking[]>> = DEMO_CLASS_BOOKINGS,
): ClassesAdapter {
  return {
    async bookingsFor(memberId) {
      return [...(bookings[memberId] ?? [])];
    },
  };
}

/**
 * STAND-IN for Payments (L-01 ships only the PaymentsAdapter interface).
 * Accepts every charge as sent and returns a demo reference; keeps what it was sent for inspection.
 */
export function createDemoPayments(): PaymentsAdapter & { submitted: MonthlyCharge[] } {
  const submitted: MonthlyCharge[] = [];
  return {
    submitted,
    async submitMonthlyCharge(charge) {
      submitted.push(charge);
      return { ok: true, paymentRef: `DEMO-PAY-${submitted.length}` };
    },
  };
}
// ─────────────────────────────────────────────────────────────────────────────────────────

const R12_ROWS_URL = new URL(`../../${classes.R12_ROWS_PATH}`, import.meta.url);

export type AppOptions = {
  /** Today's ISO date for L-04 (default: the current UTC date). */
  today?: () => string;
  accounts?: readonly BillingAccount[];
  plans?: Readonly<Record<string, string>>;
  guestVisits?: Readonly<Record<string, GuestVisit[]>>;
  packs?: readonly TrainingPack[];
  classes?: ClassesAdapter;
  payments?: PaymentsAdapter;
};

export type App = {
  handle(request: Request): Promise<Response>;
  /** Sections in screen order. */
  sections: readonly AccountSection[];
  billingSection: BillingSection;
  /** The one C-05 provider: L-03 builds it, L-01 consumes it. */
  classFeeProvider: ClassFeeProvider;
  /** L-01's monthly charge for one member and month. No rule says when it runs; nothing here schedules it. */
  runMonthlyCharge(memberId: string, billingMonth: string): Promise<ChargeOutcome>;
  config: { r04Rows: readonly RuleTableRow[]; r12Rows: readonly RuleTableRow[]; guestPasses: GuestPassConfig };
};

/** Assemble the app. Throws (fails start-up) if a rows or config file is bad. */
export async function createApp(options: AppOptions = {}): Promise<App> {
  // Plan step 4: each lane's rows/config through its loader (C-02 for rule-table rows).
  const r04Rows = billing.loadR04Rows();
  const r12Rows = loadRuleRows(JSON.parse(readFileSync(R12_ROWS_URL, 'utf8')));
  const guestPasses = await guests.loadGuestPassConfig();

  // Stores: the lanes' in-memory implementations, seeded with demo data.
  const accounts = billing.createInMemoryMemberAccounts(options.accounts ?? DEMO_ACCOUNTS);
  const ledger = billing.createInMemoryChargeLedger();
  const plans = guests.createStaticPlanLookup({ ...(options.plans ?? DEMO_PLANS) });
  const visits = guests.createInMemoryGuestVisitStore(options.guestVisits ?? DEMO_GUEST_VISITS);
  const { packsFor } = training.createInMemoryPackSource(options.packs ?? DEMO_PACKS);

  // Plan step 3: L-03's C-05 provider, passed as is into L-01.
  const classFeeProvider = classes.createClassFeeProvider({
    classes: options.classes ?? createDemoClassesAdapter(),
    rows: r12Rows,
  });
  const billingDeps: BillingDeps = {
    accounts,
    classFees: classFeeProvider,
    payments: options.payments ?? createDemoPayments(),
    ledger,
    r04Rows,
  };

  const billingSection = billing.createBillingSection(billingDeps, { freezeRequestAction: FREEZE_REQUEST_PATH });
  const sections = orderSections([
    billingSection,
    guests.createGuestsSection({ config: guestPasses, plans, visits }),
    classes.createClassesSection({ provider: classFeeProvider }),
    training.createTrainingSection({
      packsFor,
      // Same member store as L-01, so recorded freezes are what L-04 sees.
      memberFor: async (memberId) => (await accounts.getAccount(memberId))?.member,
      today: options.today ?? (() => new Date().toISOString().slice(0, 10)),
    }),
  ]);

  return {
    handle: (request) => dispatch(request, { sections, billingSection }),
    sections,
    billingSection,
    classFeeProvider,
    runMonthlyCharge: (memberId, billingMonth) => billing.runMonthlyCharge(billingDeps, memberId, billingMonth),
    config: { r04Rows, r12Rows, guestPasses },
  };
}

/** Start an HTTP server for the app. */
export async function start(port = Number(process.env.PORT ?? 3000), options: AppOptions = {}): Promise<Server> {
  const app = await createApp(options);
  const server = createServer(async (req, res) => {
    try {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const method = req.method ?? 'GET';
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
      const request = new Request(`http://${req.headers.host ?? 'localhost'}${req.url ?? '/'}`, {
        method,
        headers,
        ...(method === 'GET' || method === 'HEAD' ? {} : { body: Buffer.concat(chunks) }),
      });
      const response = await app.handle(request);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch {
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Internal error');
    }
  });
  await new Promise<void>((resolve) => server.listen(port, resolve));
  return server;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = await start();
  const addr = server.address();
  const port = typeof addr === 'object' && addr !== null ? addr.port : addr;
  console.log(`membership-billing review build on http://localhost:${port}/members/${DEMO_MEMBER_ID}/account?billingMonth=2026-12`);
}
