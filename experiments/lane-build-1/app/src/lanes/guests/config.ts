// R-07 business values live in config/guest-passes.json (lives: config). No values here.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
export type DayName = (typeof DAY_NAMES)[number];

export type GuestPassConfig = {
  /** Membership plan names that include guest passes, e.g. "Flex Monthly". */
  plansWithGuestPasses: readonly string[];
  /** Guest passes per calendar month (whole number, >= 0). */
  passesPerMonth: number;
  /** Days of the week a guest pass may be used on. */
  allowedDays: readonly DayName[];
};

/** Default location of the config file, relative to the project root. */
export const DEFAULT_GUEST_PASS_CONFIG_PATH = fileURLToPath(new URL('../../../config/guest-passes.json', import.meta.url));

/** Validate a parsed config object. Throws one Error naming every problem. */
export function parseGuestPassConfig(raw: unknown): GuestPassConfig {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error('guest-passes config: must be an object');
  }
  const r = raw as Record<string, unknown>;
  const problems: string[] = [];
  const { plansWithGuestPasses, passesPerMonth, allowedDays } = r;
  if (
    !Array.isArray(plansWithGuestPasses) ||
    !plansWithGuestPasses.every((p: unknown) => typeof p === 'string' && p !== '')
  ) {
    problems.push('plansWithGuestPasses must be an array of non-empty strings');
  }
  if (typeof passesPerMonth !== 'number' || !Number.isInteger(passesPerMonth) || passesPerMonth < 0) {
    problems.push('passesPerMonth must be a whole number >= 0');
  }
  if (
    !Array.isArray(allowedDays) ||
    !allowedDays.every((d: unknown) => typeof d === 'string' && (DAY_NAMES as readonly string[]).includes(d))
  ) {
    problems.push(`allowedDays must be an array of day names (${DAY_NAMES.join(', ')})`);
  }
  if (problems.length > 0) throw new Error(`guest-passes config: ${problems.join('; ')}`);
  return {
    plansWithGuestPasses: [...(plansWithGuestPasses as string[])],
    passesPerMonth: passesPerMonth as number,
    allowedDays: [...(allowedDays as DayName[])],
  };
}

/** Read and validate the guest-pass config file (default: config/guest-passes.json). */
export async function loadGuestPassConfig(filePath: string = DEFAULT_GUEST_PASS_CONFIG_PATH): Promise<GuestPassConfig> {
  const text = await readFile(filePath, 'utf8');
  return parseGuestPassConfig(JSON.parse(text));
}
