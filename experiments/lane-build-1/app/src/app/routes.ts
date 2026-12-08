// Route table: the member account page and L-01's freeze-request POST.
import { escapeHtml, htmlDocument } from '../shell/index.ts';
import type { AccountSection } from '../contracts/section/index.ts';
import type { BillingSection } from '../lanes/billing/index.ts';
import { renderAccountPage } from './account-page.ts';

/** Form action L-01's freeze form posts to (passed to createBillingSection). */
export const FREEZE_REQUEST_PATH = '/account/freeze';

/** Account page path for a member; the billing month goes in the query (`?billingMonth=YYYY-MM`). */
export const accountPath = (memberId: string) => `/members/${encodeURIComponent(memberId)}/account`;

const ACCOUNT_PATH = /^\/members\/([^/]+)\/account$/;
const BILLING_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export type RouteDeps = {
  /** The four sections, already in screen order. */
  sections: readonly AccountSection[];
  billingSection: BillingSection;
};

type Handler = (request: Request, params: string[], deps: RouteDeps) => Promise<Response>;
export type Route = { method: 'GET' | 'POST'; pattern: RegExp; name: string; handler: Handler };

const html = (status: number, body: string) =>
  new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });

const problem = (status: number, message: string) =>
  html(status, htmlDocument('Request problem', `<p role="alert">${escapeHtml(message)}</p>`));

/** Spec inputs: memberId and billingMonth are both required. No default month is chosen here. */
function billingMonthFrom(value: string | null): string | undefined {
  return value !== null && BILLING_MONTH.test(value) ? value : undefined;
}

export const ROUTES: readonly Route[] = [
  {
    method: 'GET',
    pattern: ACCOUNT_PATH,
    name: 'membership.account',
    async handler(request, [rawId], deps) {
      const memberId = decodeURIComponent(rawId ?? '');
      const billingMonth = billingMonthFrom(new URL(request.url).searchParams.get('billingMonth'));
      if (memberId === '') return problem(400, 'memberId is required.');
      if (billingMonth === undefined) return problem(400, 'billingMonth is required as YYYY-MM.');
      return html(200, await renderAccountPage(deps.sections, { memberId, billingMonth }));
    },
  },
  {
    method: 'POST',
    pattern: new RegExp(`^${FREEZE_REQUEST_PATH.replaceAll('/', '\\/')}$`),
    name: 'billing.freeze-request',
    async handler(request, _params, deps) {
      let form: FormData;
      try {
        form = await request.formData();
      } catch {
        return problem(400, 'Freeze request must be a form post.');
      }
      const field = (k: string) => {
        const v = form.get(k);
        return typeof v === 'string' ? v.trim() : '';
      };
      const memberId = field('memberId');
      const billingMonth = billingMonthFrom(field('billingMonth'));
      const startDate = field('startDate');
      const weeksText = field('weeks');
      if (memberId === '' || billingMonth === undefined || startDate === '' || weeksText === '') {
        return problem(400, 'memberId, billingMonth (YYYY-MM), startDate and weeks are required.');
      }
      // README L-01 step 6: convert weeks to a number; C-03 rejects non-whole or zero weeks.
      const outcome = await deps.billingSection.requestFreeze({
        memberId,
        billingMonth,
        startDate,
        weeks: Number(weeksText),
      });
      const page = await renderAccountPage(
        deps.sections,
        { memberId, billingMonth },
        { [deps.billingSection.id]: outcome.html },
      );
      return html(200, page);
    },
  },
];

/** Find the route for a request and run it; 404/405 otherwise. */
export async function dispatch(request: Request, deps: RouteDeps, routes: readonly Route[] = ROUTES): Promise<Response> {
  const { pathname } = new URL(request.url);
  const matching = routes.filter((r) => r.pattern.test(pathname));
  if (matching.length === 0) return problem(404, 'Not found.');
  const route = matching.find((r) => r.method === request.method);
  if (route === undefined) return problem(405, 'Method not allowed.');
  const params = (route.pattern.exec(pathname) ?? []).slice(1);
  return route.handler(request, params, deps);
}
