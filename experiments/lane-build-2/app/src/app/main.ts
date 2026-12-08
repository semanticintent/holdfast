// App entry point: builds the lanes, wires them together, and serves the routes.
//
// Wiring (plan integration steps):
//   - ONE L-01 MembershipStore is the C-03 MemberReader given to L-02 and L-04.
//   - L-03's C-05 ChargeProvider is registered with L-01 as a fee provider for the monthly charge.
//   - Adapters: Payments = L-01 stand-in (no real Payments adapter exists); Classes = L-03 stand-in
//     (no real Classes adapter exists). Pass real ones through AppOptions when they are built.
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createStandInPayments, MembershipStore } from '../lanes/membership/index.ts';
import type { FeePaths, MembershipDeps, PaymentsGateway } from '../lanes/membership/index.ts';
import { createMembershipSection } from '../lanes/membership/index.ts';
import { createGuestPasses, fileVisitStore, guestPassesSection } from '../lanes/guests/index.ts';
import type { GuestVisitStore } from '../lanes/guests/index.ts';
import {
  createDefaultLateFeeService, createLateFeeService, DEFAULT_LATE_FEE_STORE_PATH, DEFAULT_R12_ROWS_PATH,
  DEFAULT_STAND_IN_CLASSES_PATH, fileLateFeeStore, standInClassesSource,
} from '../lanes/classes/index.ts';
import type { ClassesSource, LateFeeStore } from '../lanes/classes/index.ts';
import { createTrainingSection, createTrainingStore, DEFAULT_TRAINING_DATA_FILE } from '../lanes/training/index.ts';
import type { AppServices } from './routes.ts';
import { BadRequest, json, matchRoute } from './routes.ts';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));

/** Where each lane keeps its data, and which outside-system adapters to use. Every field defaults to the lane's own default. */
export type AppOptions = {
  membershipDataDir?: string; // L-01 store folder (default data/membership/)
  feePaths?: FeePaths; // L-01 R-04 rows and plan-fee rows (default data/rules/R-04.json, data/membership/plan-fees.json)
  payments?: PaymentsGateway; // default: L-01 stand-in
  guestVisits?: GuestVisitStore; // L-02 (default data/guests/visits.json)
  guestConfigPath?: string; // L-02 (default config/guest-passes.json)
  classes?: ClassesSource; // L-03 (default: stand-in reading data/classes/stand-in-classes.json)
  lateFeeStore?: LateFeeStore; // L-03 (default data/classes/late-fees.json)
  r12RowsPath?: string; // L-03 (default data/rules/R-12.json)
  trainingPacksPath?: string; // L-04 (default data/training/packs.json, resolved from the repo root)
  today?: () => string; // the club's date; default: the server's local date
};

/** The server's local calendar date as YYYY-MM-DD. */
export function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function createServices(options: AppOptions = {}): AppServices {
  const today = options.today ?? localToday;

  // L-01: the one member store (also the C-03 reader for L-02 and L-04).
  const store = new MembershipStore(options.membershipDataDir);

  // L-03: late-cancellation fees, with the Classes adapter chosen here.
  const usesDefaults = options.classes === undefined && options.lateFeeStore === undefined && options.r12RowsPath === undefined;
  const lateFees = usesDefaults
    ? createDefaultLateFeeService()
    : createLateFeeService({
      classes: options.classes ?? standInClassesSource(DEFAULT_STAND_IN_CLASSES_PATH),
      store: options.lateFeeStore ?? fileLateFeeStore(DEFAULT_LATE_FEE_STORE_PATH),
      rulesPath: options.r12RowsPath ?? DEFAULT_R12_ROWS_PATH,
    });

  // L-01 deps, with L-03 registered as a C-05 fee provider and the Payments adapter chosen here.
  const membership: MembershipDeps = {
    store,
    feeProviders: [lateFees.provider],
    payments: options.payments ?? createStandInPayments(),
    today,
    ...(options.feePaths === undefined ? {} : { paths: options.feePaths }),
  };

  // L-02: guest passes over the L-01 store.
  const guests = createGuestPasses({
    members: store,
    store: options.guestVisits ?? fileVisitStore(),
    ...(options.guestConfigPath === undefined ? {} : { configPath: options.guestConfigPath }),
  });

  // L-04: training packs over the L-01 store. Its default path is relative to the working directory, so resolve it here.
  const training = createTrainingStore({ members: store, filePath: options.trainingPacksPath ?? resolve(REPO_ROOT, DEFAULT_TRAINING_DATA_FILE) });

  return {
    store,
    membership,
    guests,
    training,
    today,
    sections: {
      membership: createMembershipSection(membership),
      guests: guestPassesSection(guests, options.guestConfigPath),
      lateFees: lateFees.section,
      training: createTrainingSection({ store: training, members: store, today }),
    },
  };
}

/** The request handler: a Web Request in, a Web Response out. Tests call it in-process. */
export function createHandler(services: AppServices): (request: Request) => Promise<Response> {
  return async (request) => {
    const url = new URL(request.url);
    const found = matchRoute(request.method, url.pathname);
    if (found === undefined) return json(404, { error: `no route for ${request.method} ${url.pathname}` });
    let body: unknown;
    if (request.method === 'POST') {
      const text = await request.text();
      try {
        body = text === '' ? {} : JSON.parse(text);
      } catch {
        return json(400, { error: 'body must be JSON' });
      }
    }
    try {
      return await found.route.handle({ params: found.params, query: url.searchParams, body, services });
    } catch (e) {
      if (e instanceof BadRequest) return json(400, { error: e.message });
      return json(500, { error: (e as Error).message });
    }
  };
}

export function createApp(options: AppOptions = {}) {
  const services = createServices(options);
  return { services, handle: createHandler(services) };
}

async function toWebRequest(req: IncomingMessage, port: number): Promise<Request> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const method = req.method ?? 'GET';
  const init: RequestInit = { method, headers: req.headers as Record<string, string> };
  if (method !== 'GET' && method !== 'HEAD') init.body = Buffer.concat(chunks);
  return new Request(new URL(req.url ?? '/', `http://localhost:${port}`), init);
}

/** Starts an HTTP server on `port` serving the handler. */
export function start(port: number = Number(process.env.PORT ?? 3000), options: AppOptions = {}) {
  const { handle } = createApp(options);
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    toWebRequest(req, port)
      .then(handle)
      .then(async (response) => {
        res.writeHead(response.status, Object.fromEntries(response.headers));
        res.end(Buffer.from(await response.arrayBuffer()));
      })
      .catch((e: Error) => {
        res.writeHead(500, { 'content-type': 'text/plain' });
        res.end(e.message);
      });
  });
  server.listen(port, () => console.log(`membership app on http://localhost:${port}/members/<memberId>/account`));
  return server;
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) start();
