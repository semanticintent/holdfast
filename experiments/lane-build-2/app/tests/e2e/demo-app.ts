// DEMO app for end-to-end tests: the real wiring from src/app/main.ts, pointed at a fresh temp folder
// seeded from tests/e2e/demo/ (plainly marked DEMO data, no business rule). Rule rows (R-04, R-12) and
// the guest-pass config are the real files, read only. Never writes under data/.
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../src/app/main.ts';
import { createStandInPayments } from '../../src/lanes/membership/index.ts';
import { fileVisitStore } from '../../src/lanes/guests/index.ts';
import { fileLateFeeStore, standInClassesSource } from '../../src/lanes/classes/index.ts';

export const DEMO_DIR = fileURLToPath(new URL('./demo/', import.meta.url));
export const DEMO_MEMBER = 'DEMO-M-001';
export const DEMO_CANCELLATION = 'DEMO-CX-001';
export const DEMO_TODAY = '2026-12-31';

export function createDemoApp(today: string = DEMO_TODAY) {
  const dir = mkdtempSync(join(tmpdir(), 'membership-e2e-'));
  const membershipDir = join(dir, 'membership');
  const payments = createStandInPayments();
  // MembershipStore creates its folder; copy the DEMO member and freeze records in after.
  const app = createApp({
    membershipDataDir: membershipDir,
    feePaths: { planFeesPath: join(dir, 'plan-fees.json') },
    payments,
    guestVisits: fileVisitStore(join(dir, 'guests', 'visits.json')),
    classes: standInClassesSource(join(dir, 'classes.json')),
    lateFeeStore: fileLateFeeStore(join(dir, 'classes', 'late-fees.json')),
    trainingPacksPath: join(dir, 'training', 'packs.json'),
    today: () => today,
  });
  copyFileSync(join(DEMO_DIR, 'members.json'), join(membershipDir, 'members.json'));
  copyFileSync(join(DEMO_DIR, 'freezes.json'), join(membershipDir, 'freezes.json'));
  copyFileSync(join(DEMO_DIR, 'plan-fees.json'), join(dir, 'plan-fees.json'));
  copyFileSync(join(DEMO_DIR, 'classes.json'), join(dir, 'classes.json'));
  const call = (method: string, path: string, body?: unknown) =>
    app.handle(new Request(`http://demo.local${path}`, body === undefined ? { method } : { method, body: JSON.stringify(body) }));
  return { ...app, payments, dir, call, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}
