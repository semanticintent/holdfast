import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
export type DayName = (typeof DAY_NAMES)[number];

/** R-07 values. Read from config/guest-passes.json on every use, so editing the file changes behaviour with no code change. */
export type GuestPassConfig = {
  passesPerMonth: number;
  /** Plan names (as L-01 names them) that include guest passes. */
  eligiblePlans: string[];
  allowedDays: DayName[];
  frozenMemberKeepsPasses: boolean;
  /** Whole cents, or null when the price is set at the front desk. */
  dayPassPriceCents: number | null;
};

export const DEFAULT_CONFIG_PATH = fileURLToPath(new URL('../../../config/guest-passes.json', import.meta.url));

function fail(path: string, msg: string): never {
  throw new Error(`guest-passes config ${path}: ${msg}`);
}

/** Validates already-parsed config JSON. */
export function parseGuestPassConfig(json: unknown, path = '(inline)'): GuestPassConfig {
  if (typeof json !== 'object' || json === null || Array.isArray(json)) fail(path, 'must be an object');
  const o = json as Record<string, unknown>;
  const { passesPerMonth, eligiblePlans, allowedDays, frozenMemberKeepsPasses, dayPassPriceCents } = o;
  if (!Number.isSafeInteger(passesPerMonth) || (passesPerMonth as number) < 0) fail(path, 'passesPerMonth must be a whole number >= 0');
  if (!Array.isArray(eligiblePlans) || !eligiblePlans.every((p) => typeof p === 'string' && p.length > 0)) {
    fail(path, 'eligiblePlans must be a list of plan names');
  }
  if (!Array.isArray(allowedDays) || !allowedDays.every((d) => (DAY_NAMES as readonly unknown[]).includes(d))) {
    fail(path, `allowedDays must be a list of ${DAY_NAMES.join(', ')}`);
  }
  if (typeof frozenMemberKeepsPasses !== 'boolean') fail(path, 'frozenMemberKeepsPasses must be true or false');
  if (dayPassPriceCents !== null && (!Number.isSafeInteger(dayPassPriceCents) || (dayPassPriceCents as number) < 0)) {
    fail(path, 'dayPassPriceCents must be whole cents >= 0 or null');
  }
  return {
    passesPerMonth: passesPerMonth as number,
    eligiblePlans: [...(eligiblePlans as string[])],
    allowedDays: [...(allowedDays as DayName[])],
    frozenMemberKeepsPasses,
    dayPassPriceCents: dayPassPriceCents as number | null,
  };
}

/** Reads and validates the config file (on every call). */
export function loadGuestPassConfig(path: string = DEFAULT_CONFIG_PATH): GuestPassConfig {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (e) {
    fail(path, `cannot read (${(e as Error).message})`);
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (e) {
    fail(path, `not valid JSON (${(e as Error).message})`);
  }
  return parseGuestPassConfig(json, path);
}
