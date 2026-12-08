// L-04 training packs: every business choice this lane makes lives in this file, and only here.

/**
 * R-15 (status: assumed, owner: training lead, likely to change: high).
 * Personal training session packs expire this many days after purchase.
 * A change from the training lead touches only this value.
 */
export const PACK_EXPIRY_DAYS = 90;

/**
 * Plan question "on the expiry day, which side applies" (no rule answers it).
 * Chosen: a session used ON the expiry date is accepted. The expiry date is the last usable day;
 * the pack is expired from the day after. Change to 'refused' to make the expiry date the first unusable day.
 */
export const SESSION_ON_EXPIRY_DATE: 'accepted' | 'refused' = 'accepted';

/**
 * R-15 open question "Does a membership freeze move the expiry date?" (no rule answers it).
 * Chosen: option 1, "Expiry stays the same" (false). Set true for option 2,
 * "Expiry moves later by the freeze length": freeze days that fall inside the pack's life push expiry later.
 */
export const FREEZE_MOVES_EXPIRY = false;

/** The three choices together; functions take this by default and tests may pass a variant. */
export type TrainingPolicy = {
  expiryDays: number;
  sessionOnExpiryDate: 'accepted' | 'refused';
  freezeMovesExpiry: boolean;
};

export const TRAINING_POLICY: TrainingPolicy = Object.freeze({
  expiryDays: PACK_EXPIRY_DAYS,
  sessionOnExpiryDate: SESSION_ON_EXPIRY_DATE,
  freezeMovesExpiry: FREEZE_MOVES_EXPIRY,
});
