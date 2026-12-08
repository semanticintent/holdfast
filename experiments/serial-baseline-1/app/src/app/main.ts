import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createMembershipLane, createStandInPayments } from '../lanes/membership/index.ts';
import type { PaymentsPort } from '../lanes/membership/index.ts';
import { createGuestLane } from '../lanes/guests/index.ts';
import { createClassesLane, createStandInClasses } from '../lanes/classes/index.ts';
import type { ClassesPort, StandInClasses } from '../lanes/classes/index.ts';
import { createTrainingLane } from '../lanes/training/index.ts';
import { dispatch } from './routes.ts';
import type { App } from './routes.ts';

export type { App } from './routes.ts';

export interface AppOptions {
  /** Root data folder; each lane gets its own subfolder (membership/, guests/, classes/, training/). */
  dataDir: string;
  /**
   * Adapters. Defaults are STAND-INS: no real Payments or Classes system (or API description) is available
   * to this build, so the lanes built stand-ins only. Pass a real adapter here when one exists.
   */
  payments?: PaymentsPort;
  classes?: ClassesPort;
  /** Date used for pack status on the screen. */
  today?: () => string;
  now?: () => string;
}

/** Wires the lanes (integration steps from the plan). */
export function createApp(options: AppOptions): App {
  const membership = createMembershipLane({
    dataDir: join(options.dataDir, 'membership'),
    payments: options.payments ?? createStandInPayments(),
    ...(options.now ? { now: options.now } : {}),
  });
  // L-01 member store is the C-03 implementation for L-02 and L-04.
  const guests = createGuestLane({ dataDir: join(options.dataDir, 'guests'), members: membership.reader });
  const classes = createClassesLane({ dataDir: join(options.dataDir, 'classes'), classes: options.classes ?? createStandInClasses() });
  // L-03 is registered as a C-05 fee provider for L-01.
  membership.registerFeeProvider(classes.feeProvider);
  const training = createTrainingLane({
    dataDir: join(options.dataDir, 'training'),
    members: membership.reader,
    ...(options.today ? { today: options.today } : {}),
  });
  return { membership, guests, classes, training };
}

/** The exported request handler: Web Request in, Response out. */
export function createRequestHandler(app: App): (request: Request) => Promise<Response> {
  return (request) => dispatch(app, request);
}

// ---------------------------------------------------------------------------------------------
// DEMO DATA. Plainly demo values for the review build and the end-to-end tests; no business rule here.
// Seeded only into a store folder the caller chooses (a temporary folder by default), never the shipped data/.
// ---------------------------------------------------------------------------------------------
export const DEMO_MEMBER_ID = 'DEMO-0001';
export const DEMO_MONTH = '2026-12';
export const DEMO_TODAY = '2026-12-08';

export function seedDemo(app: App, classes: StandInClasses): void {
  app.membership.store.addMember({ memberId: DEMO_MEMBER_ID, plan: 'Flex Monthly', continuousStart: '2025-06-01' });
  app.membership.store.addMember({ memberId: 'DEMO-0002', plan: 'Standard Monthly', continuousStart: '2026-03-01' });
  app.membership.requestFreeze({ memberId: DEMO_MEMBER_ID, startDate: '2026-07-06', endDate: '2026-07-12' });
  app.guests.recordGuestVisit({ memberId: DEMO_MEMBER_ID, at: '2026-12-05T11:00', guestName: 'DEMO Guest' });
  classes.add({ bookingId: 'DEMO-BK-1', memberId: DEMO_MEMBER_ID, className: 'DEMO Spin', classStart: '2026-12-03T18:00', cancelledAt: '2026-12-03T15:05' });
  classes.add({ bookingId: 'DEMO-BK-2', memberId: DEMO_MEMBER_ID, className: 'DEMO Yoga', classStart: '2026-12-04T18:00', cancelledAt: '2026-12-04T09:00' });
  app.training.recordPurchase({ packId: 'DEMO-PK-1', memberId: DEMO_MEMBER_ID, sessions: 5, purchaseDate: '2026-11-02' });
  app.training.useSession('DEMO-PK-1', '2026-11-10');
  app.training.recordPurchase({ packId: 'DEMO-PK-0', memberId: DEMO_MEMBER_ID, sessions: 10, purchaseDate: '2026-06-01' });
}

export interface StartOptions {
  port?: number;
  host?: string;
  /** Data folder. Omit for demo mode: a fresh temporary folder seeded with DEMO data and stand-in adapters. */
  dataDir?: string;
}

export interface Started {
  app: App;
  server: Server;
  url: string;
  close(): Promise<void>;
}

/** Starts the HTTP server. */
export async function start(options: StartOptions = {}): Promise<Started> {
  const demo = options.dataDir === undefined;
  const classes = createStandInClasses();
  const demoDir = demo ? mkdtempSync(join(tmpdir(), 'membership-demo-')) : undefined;
  const app = demoDir
    ? createApp({ dataDir: demoDir, classes, today: () => DEMO_TODAY })
    : createApp({ dataDir: options.dataDir!, classes });
  if (demo) seedDemo(app, classes);
  const handle = createRequestHandler(app);

  const server = createServer(async (req, res) => {
    try {
      const url = `http://${req.headers.host ?? 'localhost'}${req.url ?? '/'}`;
      const response = await handle(new Request(url, { method: req.method ?? 'GET' }));
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (e) {
      res.writeHead(500, { 'content-type': 'text/plain' });
      res.end(`internal error: ${e instanceof Error ? e.message : String(e)}`);
    }
  });
  await new Promise<void>((resolve) => server.listen(options.port ?? 3000, options.host ?? '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : options.port ?? 3000;
  return {
    app,
    server,
    url: `http://${options.host ?? '127.0.0.1'}:${port}`,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => {
          if (demoDir) rmSync(demoDir, { recursive: true, force: true }); // demo data is temporary
          if (err) reject(err);
          else resolve();
        }),
      ),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = await start({ port: Number(process.env.PORT ?? 3000) });
  console.log(`DEMO mode (stand-in Payments and Classes, temporary data). Open ${s.url}/members/${DEMO_MEMBER_ID}/account?month=${DEMO_MONTH}`);
}
