import type { FreezeRecord } from '../../contracts/members/index.ts';
import { checkFreezeRequest } from '../../contracts/freeze-allowance/index.ts';
import type { MemberStore } from './store.ts';

export type FreezeRequestResult = { stored: true; freeze: FreezeRecord } | { stored: false; reason: string };

/** Front-desk freeze request: checked against the C-04 allowance; a refused request is not stored. */
export function requestFreeze(store: MemberStore, request: FreezeRecord): FreezeRequestResult {
  if (!store.getMember(request.memberId)) return { stored: false, reason: `unknown member ${request.memberId}` };
  const check = checkFreezeRequest(store.getFreezes(request.memberId), request);
  if (!check.fits) return { stored: false, reason: check.reason };
  store.storeFreeze(request);
  return { stored: true, freeze: { ...request } };
}
