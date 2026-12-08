import type { MembershipLane } from '../lanes/membership/index.ts';
import type { GuestLane } from '../lanes/guests/index.ts';
import type { ClassesLane } from '../lanes/classes/index.ts';
import type { TrainingLane } from '../lanes/training/index.ts';
import { renderAccountPage } from './account-page.ts';

/** The wired lanes the routes use. */
export interface App {
  membership: MembershipLane;
  guests: GuestLane;
  classes: ClassesLane;
  training: TrainingLane;
}

type Params = Record<string, string>;
type Handler = (app: App, params: Params, url: URL) => Promise<Response>;

export interface Route {
  method: 'GET' | 'POST';
  /** Path with :params, e.g. /members/:memberId/account */
  path: string;
  handler: Handler;
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

function text(status: number, body: string): Response {
  return new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

/** Checks memberId and ?month=; returns an error response or the billing month. */
function memberAndMonth(app: App, params: Params, url: URL): Response | string {
  const month = url.searchParams.get('month');
  if (!month || !MONTH.test(month)) return text(400, 'billingMonth required: ?month=YYYY-MM');
  if (!app.membership.reader.getMember(params.memberId!)) return text(404, `member ${params.memberId} not found`);
  return month;
}

/** Route table for the membership.account screen. */
export const routes: readonly Route[] = [
  { method: 'GET', path: '/health', handler: async () => text(200, 'ok') },
  {
    method: 'GET',
    path: '/members/:memberId/account',
    handler: async (app, params, url) => {
      const month = memberAndMonth(app, params, url);
      if (typeof month !== 'string') return month;
      const html = await renderAccountPage(
        {
          membership: app.membership.section,
          guests: app.guests.section,
          lateCancellations: app.classes.section,
          trainingPacks: app.training.section,
        },
        params.memberId!,
        month,
      );
      return new Response(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
    },
  },
  {
    method: 'POST',
    path: '/members/:memberId/monthly-charge',
    handler: async (app, params, url) => {
      const month = memberAndMonth(app, params, url);
      if (typeof month !== 'string') return month;
      const result = await app.membership.runMonthlyCharge(params.memberId!, month);
      return json(result.status === 'failed' ? 502 : 200, { status: result.status, ...result.record, payments: app.membership.payments.kind });
    },
  },
];

function match(path: string, pattern: string): Params | undefined {
  const a = path.split('/');
  const b = pattern.split('/');
  if (a.length !== b.length) return undefined;
  const params: Params = {};
  for (let i = 0; i < b.length; i++) {
    if (b[i]!.startsWith(':')) {
      if (a[i] === '') return undefined;
      params[b[i]!.slice(1)] = decodeURIComponent(a[i]!);
    } else if (a[i] !== b[i]) return undefined;
  }
  return params;
}

/** Finds and runs the route for a request. */
export async function dispatch(app: App, request: Request): Promise<Response> {
  const url = new URL(request.url);
  let pathMatched = false;
  for (const route of routes) {
    const params = match(url.pathname, route.path);
    if (!params) continue;
    pathMatched = true;
    if (route.method === request.method) return route.handler(app, params, url);
  }
  return pathMatched ? text(405, 'method not allowed') : text(404, 'not found');
}
