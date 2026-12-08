// The training store: pack purchases and session uses, kept as one JSON file (default data/training/packs.json).
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Freeze, MemberReader } from '../../contracts/members/index.ts';
import { TRAINING_POLICY, type TrainingPolicy } from './config.ts';
import { isIsoDate } from './dates.ts';
import { canUseSession, type SessionDecision, type TrainingPack } from './packs.ts';

export const DEFAULT_TRAINING_DATA_FILE = 'data/training/packs.json';

export type TrainingStoreOptions = {
  /** JSON file holding the packs. Tests must point this at a temp dir. */
  filePath?: string;
  /** Needed for unknown-member checks and, when the freeze policy is on, for freezes (C-03). */
  members: MemberReader;
  policy?: TrainingPolicy;
};

export type PurchaseInput = { memberId: string; sessions: number; purchased: string };

export type TrainingStore = {
  /** Records a pack purchase. Throws on an unknown member, a non-ISO date or a non-positive whole session count. */
  recordPurchase(input: PurchaseInput): Promise<TrainingPack>;
  /** Uses one session from the pack on `date`, if allowed; the decision is returned, nothing is thrown for a refusal. */
  useSession(packId: string, date: string): Promise<SessionDecision | { ok: false; reason: 'unknown-pack' }>;
  /** The member's packs, oldest purchase first, including expired and used-up ones. Copies. */
  listPacks(memberId: string): Promise<TrainingPack[]>;
  /** Freezes to apply to this member's expiry under the current policy ([] when the policy ignores freezes). */
  freezesForExpiry(memberId: string): Promise<Freeze[]>;
};

type FileShape = { packs: TrainingPack[] };

export function createTrainingStore(options: TrainingStoreOptions): TrainingStore {
  const filePath = options.filePath ?? DEFAULT_TRAINING_DATA_FILE;
  const policy = options.policy ?? TRAINING_POLICY;
  const { members } = options;

  function load(): FileShape {
    let text: string;
    try {
      text = readFileSync(filePath, 'utf8');
    } catch (err) {
      if ((err as { code?: string }).code === 'ENOENT') return { packs: [] };
      throw err;
    }
    const parsed = JSON.parse(text) as FileShape;
    return { packs: Array.isArray(parsed.packs) ? parsed.packs : [] };
  }

  function save(data: FileShape): void {
    mkdirSync(dirname(filePath), { recursive: true });
    const tmp = `${filePath}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n');
    renameSync(tmp, filePath);
  }

  const copy = (p: TrainingPack): TrainingPack => ({ ...p, used: [...p.used] });

  async function freezesForExpiry(memberId: string): Promise<Freeze[]> {
    return policy.freezeMovesExpiry ? members.getFreezes(memberId) : [];
  }

  return {
    async recordPurchase({ memberId, sessions, purchased }) {
      if (!Number.isSafeInteger(sessions) || sessions <= 0) throw new Error(`sessions must be a positive whole number: ${sessions}`);
      if (!isIsoDate(purchased)) throw new Error(`purchased must be an ISO date: ${String(purchased)}`);
      if ((await members.getMember(memberId)) === undefined) throw new Error(`unknown member: ${memberId}`);
      const pack: TrainingPack = { packId: randomUUID(), memberId, sessions, purchased, used: [] };
      const data = load();
      data.packs.push(pack);
      save(data);
      return copy(pack);
    },

    async useSession(packId, date) {
      if (!isIsoDate(date)) throw new Error(`date must be an ISO date: ${String(date)}`);
      const data = load();
      const pack = data.packs.find((p) => p.packId === packId);
      if (pack === undefined) return { ok: false, reason: 'unknown-pack' };
      const decision = canUseSession(pack, date, await freezesForExpiry(pack.memberId), policy);
      if (decision.ok) {
        pack.used.push(date);
        save(data);
      }
      return decision;
    },

    async listPacks(memberId) {
      return load()
        .packs.filter((p) => p.memberId === memberId)
        .map(copy)
        .sort((a, b) => (a.purchased < b.purchased ? -1 : a.purchased > b.purchased ? 1 : 0));
    },

    freezesForExpiry,
  };
}
