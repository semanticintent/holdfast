// R-15: pack expiry, and whether a session can be used on a given day.
import type { Freeze } from '../../contracts/members/index.ts';
import { TRAINING_POLICY, type TrainingPolicy } from './config.ts';
import { addDays, overlapDays } from './dates.ts';

/** One pack purchase, as kept in the training store. */
export type TrainingPack = {
  packId: string;
  memberId: string;
  /** Number of sessions bought, e.g. 5 for a 5-pack. */
  sessions: number;
  /** Purchase date, ISO. */
  purchased: string;
  /** ISO dates of sessions used, one entry per session. */
  used: string[];
};

export type PackStatus = 'active' | 'used-up' | 'expired' | 'not-started';

/**
 * The pack's expiry date. Without freezes (or with the freeze policy off) this is purchase + expiryDays.
 * With policy.freezeMovesExpiry, every freeze day that falls inside the pack's life (purchase..expiry,
 * repeated as the expiry moves) pushes expiry one day later.
 */
export function computeExpiry(
  purchased: string,
  freezes: readonly Freeze[] = [],
  policy: TrainingPolicy = TRAINING_POLICY,
): string {
  const base = addDays(purchased, policy.expiryDays);
  if (!policy.freezeMovesExpiry || freezes.length === 0) return base;
  let expiry = base;
  for (;;) {
    const frozen = freezes.reduce((n, f) => n + overlapDays(purchased, expiry, f.start, f.end), 0);
    const next = addDays(base, frozen);
    if (next === expiry) return expiry;
    expiry = next;
  }
}

/** Whether `date` is inside the pack's usable window; the expiry-day side comes from the policy. */
export function isWithinValidity(
  purchased: string,
  expiry: string,
  date: string,
  policy: TrainingPolicy = TRAINING_POLICY,
): boolean {
  if (date < purchased) return false;
  return policy.sessionOnExpiryDate === 'accepted' ? date <= expiry : date < expiry;
}

export function sessionsLeft(pack: TrainingPack): number {
  return Math.max(0, pack.sessions - pack.used.length);
}

export type SessionDecision =
  | { ok: true }
  | { ok: false; reason: 'expired' | 'before-purchase' | 'no-sessions-left' };

/** Whether one more session can be used from the pack on `date`. */
export function canUseSession(
  pack: TrainingPack,
  date: string,
  freezes: readonly Freeze[] = [],
  policy: TrainingPolicy = TRAINING_POLICY,
): SessionDecision {
  if (date < pack.purchased) return { ok: false, reason: 'before-purchase' };
  const expiry = computeExpiry(pack.purchased, freezes, policy);
  if (!isWithinValidity(pack.purchased, expiry, date, policy)) return { ok: false, reason: 'expired' };
  if (sessionsLeft(pack) === 0) return { ok: false, reason: 'no-sessions-left' };
  return { ok: true };
}

/** Status on `today`. Expired wins over used-up, so a past pack always reads as expired. */
export function packStatus(
  pack: TrainingPack,
  today: string,
  freezes: readonly Freeze[] = [],
  policy: TrainingPolicy = TRAINING_POLICY,
): PackStatus {
  if (today < pack.purchased) return 'not-started';
  const expiry = computeExpiry(pack.purchased, freezes, policy);
  if (!isWithinValidity(pack.purchased, expiry, today, policy)) return 'expired';
  return sessionsLeft(pack) === 0 ? 'used-up' : 'active';
}
