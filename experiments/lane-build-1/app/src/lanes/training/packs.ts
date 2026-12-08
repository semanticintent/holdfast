import type { FreezePeriod } from '../../contracts/member/index.ts';
import { checkIsoDate, isExpiredOn, packExpiryDate } from './expiry.ts';

/** A personal training session pack bought by a member. */
export type TrainingPack = {
  packId: string;
  memberId: string;
  /** ISO date `YYYY-MM-DD` the pack was bought. */
  purchaseDate: string;
  /** Sessions in the pack, e.g. 5. Whole, >= 1. */
  sessionsTotal: number;
  /** Sessions already booked from it. Whole, 0..sessionsTotal. */
  sessionsUsed: number;
};

export type PackStatus = {
  pack: TrainingPack;
  sessionsLeft: number;
  expiryDate: string;
  expired: boolean;
};

export type BookingResult =
  | { ok: true; pack: TrainingPack; sessionsLeft: number }
  | { ok: false; reason: string };

function checkPack(pack: TrainingPack): void {
  checkIsoDate(pack.purchaseDate);
  if (!Number.isInteger(pack.sessionsTotal) || pack.sessionsTotal < 1) {
    throw new Error(`training: pack ${pack.packId} sessionsTotal must be a whole number >= 1`);
  }
  if (!Number.isInteger(pack.sessionsUsed) || pack.sessionsUsed < 0 || pack.sessionsUsed > pack.sessionsTotal) {
    throw new Error(`training: pack ${pack.packId} sessionsUsed must be a whole number 0..${pack.sessionsTotal}`);
  }
}

export function sessionsLeft(pack: TrainingPack): number {
  checkPack(pack);
  return pack.sessionsTotal - pack.sessionsUsed;
}

/** Sessions left, expiry date and whether expired on `today`. */
export function packStatus(pack: TrainingPack, today: string, freezes: readonly FreezePeriod[] = []): PackStatus {
  const expiryDate = packExpiryDate(pack.purchaseDate, freezes);
  return { pack, sessionsLeft: sessionsLeft(pack), expiryDate, expired: isExpiredOn(expiryDate, today) };
}

/**
 * Book one session from a pack for a session on `sessionDate`. Pure: returns the updated pack;
 * the caller stores it. Refused if the pack is expired on the session date, used up,
 * or the session is before the purchase date.
 */
export function bookSession(
  pack: TrainingPack,
  sessionDate: string,
  freezes: readonly FreezePeriod[] = [],
): BookingResult {
  checkIsoDate(sessionDate);
  const status = packStatus(pack, sessionDate, freezes);
  if (sessionDate < pack.purchaseDate) {
    return { ok: false, reason: `Session on ${sessionDate} is before the pack was bought (${pack.purchaseDate}).` };
  }
  if (status.expired) {
    return { ok: false, reason: `Pack expired on ${status.expiryDate}; sessions cannot be booked from it.` };
  }
  if (status.sessionsLeft === 0) {
    return { ok: false, reason: 'No sessions left in this pack.' };
  }
  const updated = { ...pack, sessionsUsed: pack.sessionsUsed + 1 };
  return { ok: true, pack: updated, sessionsLeft: updated.sessionsTotal - updated.sessionsUsed };
}
