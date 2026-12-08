import type { MemberReader } from '../../contracts/members/index.ts';
import { DEFAULT_CONFIG_PATH, loadGuestPassConfig, type GuestPassConfig } from './config.ts';
import { periodOf } from './decisions.ts';
import type { GuestVisit, GuestVisitStore } from './store.ts';
import { isMonth, parseVisitTime } from './time.ts';

export type RefusalReason = 'unknown-member' | 'plan-not-eligible' | 'day-not-allowed' | 'no-passes-left' | 'member-frozen';

export type DayPassOffer = {
  /** Whole cents, or null when the price is set at the front desk (see decisions.ts, choice 3). */
  priceCents: number | null;
};

export type GuestVisitResult =
  | { ok: true; visit: GuestVisit; remaining: number }
  | { ok: false; reason: RefusalReason; message: string; remaining: number; dayPass: DayPassOffer | null };

export type Allowance =
  | { eligible: false; reason: 'unknown-member' | 'plan-not-eligible'; plan: string | null }
  | { eligible: true; plan: string; perMonth: number; used: number; remaining: number; visits: GuestVisit[]; allowedDays: string[] };

export type GuestPassesDeps = {
  members: MemberReader;
  store: GuestVisitStore;
  /** Defaults to config/guest-passes.json. Read on every call. */
  configPath?: string;
};

export type GuestPasses = {
  /** Allowance for a member in a month (YYYY-MM). */
  allowance(memberId: string, month: string): Promise<Allowance>;
  /** Records a guest visit at the front desk, or refuses it (offering a day pass where one applies). */
  recordGuestVisit(memberId: string, at: string, guestName?: string): Promise<GuestVisitResult>;
};

function daysList(days: readonly string[]): string {
  return days.length === 0 ? 'no days' : days.join(' and ');
}

export function createGuestPasses(deps: GuestPassesDeps): GuestPasses {
  const configPath = deps.configPath ?? DEFAULT_CONFIG_PATH;

  async function allowanceWith(cfg: GuestPassConfig, memberId: string, month: string): Promise<Allowance> {
    if (!isMonth(month)) throw new Error(`month must be YYYY-MM: ${month}`);
    const member = await deps.members.getMember(memberId);
    if (!member) return { eligible: false, reason: 'unknown-member', plan: null };
    if (!cfg.eligiblePlans.includes(member.plan)) return { eligible: false, reason: 'plan-not-eligible', plan: member.plan };
    const visits = await deps.store.visitsInPeriod(memberId, month, periodOf);
    const used = visits.length;
    return {
      eligible: true,
      plan: member.plan,
      perMonth: cfg.passesPerMonth,
      used,
      remaining: Math.max(0, cfg.passesPerMonth - used),
      visits,
      allowedDays: [...cfg.allowedDays],
    };
  }

  return {
    async allowance(memberId, month) {
      return allowanceWith(loadGuestPassConfig(configPath), memberId, month);
    },

    async recordGuestVisit(memberId, at, guestName = '') {
      const cfg = loadGuestPassConfig(configPath);
      const { date, day } = parseVisitTime(at);
      const offer: DayPassOffer = { priceCents: cfg.dayPassPriceCents };
      const refuse = (reason: RefusalReason, message: string, remaining: number, withOffer = true): GuestVisitResult => ({
        ok: false,
        reason,
        message,
        remaining,
        dayPass: withOffer ? offer : null,
      });

      const a = await allowanceWith(cfg, memberId, periodOf(date));
      if (!a.eligible) {
        if (a.reason === 'unknown-member') return refuse('unknown-member', `No member with id ${memberId}.`, 0, false);
        return refuse('plan-not-eligible', `The ${a.plan} plan does not include guest passes.`, 0);
      }
      if (!cfg.allowedDays.includes(day)) {
        return refuse('day-not-allowed', `Guest passes can be used on ${daysList(cfg.allowedDays)} only; ${date} is a ${day}.`, a.remaining);
      }
      if (!cfg.frozenMemberKeepsPasses) {
        const freezes = await deps.members.getFreezes(memberId);
        if (freezes.some((f) => f.start <= date && date <= f.end)) {
          return refuse('member-frozen', `Membership is frozen on ${date}.`, a.remaining);
        }
      }
      if (a.remaining <= 0) {
        return refuse('no-passes-left', `All ${a.perMonth} guest passes for ${periodOf(date)} are used.`, 0);
      }
      const visit: GuestVisit = { memberId, at, date, guestName };
      await deps.store.add(visit);
      return { ok: true, visit, remaining: a.remaining - 1 };
    },
  };
}
