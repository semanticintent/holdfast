// L-04 personal training packs: public surface for the integration pass.
export { PACK_EXPIRY_DAYS, SESSION_ON_EXPIRY_DATE, FREEZE_MOVES_EXPIRY, TRAINING_POLICY } from './config.ts';
export type { TrainingPolicy } from './config.ts';
export { computeExpiry, isWithinValidity, canUseSession, packStatus, sessionsLeft } from './packs.ts';
export type { TrainingPack, PackStatus, SessionDecision } from './packs.ts';
export { createTrainingStore, DEFAULT_TRAINING_DATA_FILE } from './store.ts';
export type { TrainingStore, TrainingStoreOptions, PurchaseInput } from './store.ts';
export { createTrainingSection, TRAINING_SECTION_ID, TRAINING_SECTION_TITLE } from './section.ts';
export type { TrainingSectionDeps } from './section.ts';
