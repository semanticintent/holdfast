// Front-desk guest pass use, and the ports this lane needs from integration.
import { checkGuestVisit } from './guest-passes.ts';
import type { GuestVisit, GuestVisitDecision } from './guest-passes.ts';
import type { GuestPassConfig } from './config.ts';

/**
 * Looks up a member's membership plan name (e.g. "Flex Monthly").
 * No frozen contract carries the plan (C-03's MemberRecord has none), so integration supplies this.
 * Resolve `undefined` for an unknown member.
 */
export interface MemberPlanLookup {
  planFor(memberId: string): Promise<string | undefined>;
}

/** Where guest visit attempts are kept. */
export interface GuestVisitStore {
  visitsFor(memberId: string): Promise<GuestVisit[]>;
  recordVisit(memberId: string, visit: GuestVisit): Promise<void>;
}

/** In-memory store (tests, review builds). Not persistent. */
export function createInMemoryGuestVisitStore(initial: Record<string, GuestVisit[]> = {}): GuestVisitStore {
  const byMember = new Map<string, GuestVisit[]>(Object.entries(initial).map(([k, v]) => [k, [...v]]));
  return {
    async visitsFor(memberId) {
      return [...(byMember.get(memberId) ?? [])];
    },
    async recordVisit(memberId, visit) {
      const list = byMember.get(memberId) ?? [];
      list.push({ ...visit });
      byMember.set(memberId, list);
    },
  };
}

/** In-memory plan lookup from a member id → plan name map. */
export function createStaticPlanLookup(plans: Record<string, string>): MemberPlanLookup {
  return {
    async planFor(memberId) {
      return Object.hasOwn(plans, memberId) ? plans[memberId] : undefined;
    },
  };
}

export type GuestDeps = {
  config: GuestPassConfig;
  plans: MemberPlanLookup;
  visits: GuestVisitStore;
};

export type GuestDesk = {
  /** Check a guest visit and record the outcome (pass used, or refusal). */
  useGuestPass(memberId: string, visitDate: string): Promise<GuestVisitDecision>;
};

export function createGuestDesk(deps: GuestDeps): GuestDesk {
  return {
    async useGuestPass(memberId, visitDate) {
      const plan = await deps.plans.planFor(memberId);
      const visits = await deps.visits.visitsFor(memberId);
      const decision = checkGuestVisit(deps.config, plan, visits, visitDate);
      await deps.visits.recordVisit(
        memberId,
        decision.allowed
          ? { date: visitDate, outcome: 'used' }
          : { date: visitDate, outcome: 'refused', reason: decision.reason },
      );
      return decision;
    },
  };
}
