// Freeze requests: checked with C-04 (R-09); a refused request is never stored.
import type { Freeze } from '../../contracts/members/index.ts';
import { checkFreezeRequest } from '../../contracts/freeze-allowance/index.ts';
import type { MembershipStore } from './store.ts';

export type FreezeRequestResult =
  | { ok: true; freeze: Freeze }
  | { ok: false; reason: 'unknown-member' | 'invalid-dates' | 'overlaps-existing' | 'exceeds-allowance'; year?: number };

export async function requestFreeze(store: MembershipStore, requested: Freeze): Promise<FreezeRequestResult> {
  if ((await store.getMember(requested.memberId)) === undefined) return { ok: false, reason: 'unknown-member' };
  const check = checkFreezeRequest(await store.getFreezes(requested.memberId), requested);
  if (!check.ok) return check.year === undefined ? { ok: false, reason: check.reason } : { ok: false, reason: check.reason, year: check.year };
  const freeze = { memberId: requested.memberId, start: requested.start, end: requested.end };
  await store.addFreeze(freeze);
  return { ok: true, freeze };
}
