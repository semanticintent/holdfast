// Route table: the membership.account screen, plus the front-desk actions the lane READMEs ask to be reachable.
// Every route only calls a lane's public API; no route decides an amount, an allowance or an expiry.
import type { MembershipDeps, MembershipStore } from '../lanes/membership/index.ts';
import { requestFreeze, runMonthlyCharge } from '../lanes/membership/index.ts';
import type { GuestPasses } from '../lanes/guests/index.ts';
import type { TrainingStore } from '../lanes/training/index.ts';
import type { AccountSections } from './account-page.ts';
import { renderAccountPage } from './account-page.ts';

export type AppServices = {
  store: MembershipStore; // L-01, also the C-03 MemberReader for L-02 and L-04
  membership: MembershipDeps; // L-01 with L-03 registered as a C-05 fee provider
  guests: GuestPasses; // L-02
  training: TrainingStore; // L-04
  sections: AccountSections;
  today: () => string;
};

export type RouteContext = { params: Record<string, string>; query: URLSearchParams; body: unknown; services: AppServices };
export type Route = { method: 'GET' | 'POST'; pattern: string; name: string; handle: (ctx: RouteContext) => Promise<Response> };

const MONTH = /^\d{4}-\d{2}$/;

export class BadRequest extends Error {}

function json(status: number, data: unknown): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
}

function field(body: unknown, name: string): unknown {
  return body !== null && typeof body === 'object' ? (body as Record<string, unknown>)[name] : undefined;
}

function stringField(body: unknown, name: string, optional = false): string {
  const v = field(body, name);
  if (v === undefined && optional) return '';
  if (typeof v !== 'string') throw new BadRequest(`${name} must be a string`);
  return v;
}

function month(value: string | null, today: string): string {
  const m = value ?? today.slice(0, 7);
  if (!MONTH.test(m)) throw new BadRequest(`month must be YYYY-MM, got ${m}`);
  return m;
}

export const routes: readonly Route[] = [
  {
    method: 'GET', pattern: '/members/:memberId/account', name: 'membership.account',
    async handle({ params, query, services }) {
      const billingMonth = month(query.get('month'), services.today());
      const html = await renderAccountPage(services.sections, params.memberId!, billingMonth);
      return new Response(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
    },
  },
  {
    // L-02 README step 4: record a guest visit at the front desk (local wall-clock time).
    method: 'POST', pattern: '/members/:memberId/guest-visits', name: 'guests.record-visit',
    async handle({ params, body, services }) {
      let result;
      try {
        result = await services.guests.recordGuestVisit(params.memberId!, stringField(body, 'at'), stringField(body, 'guestName', true));
      } catch (e) {
        if (e instanceof BadRequest) throw e;
        throw new BadRequest((e as Error).message);
      }
      return json(result.ok ? 201 : 409, result);
    },
  },
  {
    // L-01 README step 6: freeze requests go through requestFreeze (C-04 check).
    method: 'POST', pattern: '/members/:memberId/freezes', name: 'membership.request-freeze',
    async handle({ params, body, services }) {
      const result = await requestFreeze(services.store, { memberId: params.memberId!, start: stringField(body, 'start'), end: stringField(body, 'end') });
      return json(result.ok ? 201 : 409, result);
    },
  },
  {
    // L-01 README step 5: running the monthly charge (a front-desk button; a scheduler can call the same route).
    method: 'POST', pattern: '/members/:memberId/monthly-charges/:month', name: 'membership.run-monthly-charge',
    async handle({ params, services }) {
      const billingMonth = month(params.month!, services.today());
      const result = await runMonthlyCharge(services.membership, params.memberId!, billingMonth);
      return json(result.status === 'unknown-member' ? 404 : 200, result);
    },
  },
  {
    // L-04 README step 4: record a pack purchase.
    method: 'POST', pattern: '/members/:memberId/training-packs', name: 'training.record-purchase',
    async handle({ params, body, services }) {
      const sessions = field(body, 'sessions');
      try {
        const pack = await services.training.recordPurchase({ memberId: params.memberId!, sessions: sessions as number, purchased: stringField(body, 'purchased') });
        return json(201, pack);
      } catch (e) {
        if (e instanceof BadRequest) throw e;
        throw new BadRequest((e as Error).message);
      }
    },
  },
  {
    // L-04 README step 4: use one session from a pack.
    method: 'POST', pattern: '/training-packs/:packId/sessions', name: 'training.use-session',
    async handle({ params, body, services }) {
      let decision;
      try {
        decision = await services.training.useSession(params.packId!, stringField(body, 'date'));
      } catch (e) {
        if (e instanceof BadRequest) throw e;
        throw new BadRequest((e as Error).message);
      }
      return json(decision.ok ? 200 : decision.reason === 'unknown-pack' ? 404 : 409, decision);
    },
  },
];

/** Finds the route for a method and path; params are URL-decoded. */
export function matchRoute(method: string, path: string): { route: Route; params: Record<string, string> } | undefined {
  const parts = path.split('/').filter(Boolean);
  for (const route of routes) {
    if (route.method !== method) continue;
    const pat = route.pattern.split('/').filter(Boolean);
    if (pat.length !== parts.length) continue;
    const params: Record<string, string> = {};
    let ok = true;
    for (let i = 0; i < pat.length && ok; i++) {
      const p = pat[i]!;
      if (p.startsWith(':')) params[p.slice(1)] = decodeURIComponent(parts[i]!);
      else ok = p === parts[i];
    }
    if (ok) return { route, params };
  }
  return undefined;
}

export { json };
