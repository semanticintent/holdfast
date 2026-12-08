import type { MemberReader } from '../../contracts/members/index.ts';
import type { AccountSection } from '../../contracts/account-section/index.ts';
import { dataTable, formatCents, keyValueList, notice, unavailableBlock } from '../../contracts/account-section/index.ts';
import { DEFAULT_GUEST_CONFIG_FILE, createGuestPasses, loadGuestPassConfig } from './guests.ts';
import type { GuestPassStatus, GuestVisit, GuestVisitResult } from './guests.ts';

export { DEFAULT_GUEST_CONFIG_FILE, loadGuestPassConfig, visitParts } from './guests.ts';
export type { GuestPassConfig, GuestPassStatus, GuestVisit, GuestVisitResult } from './guests.ts';

export const GUESTS_SECTION_ID = 'guest-passes';
const TITLE = 'Guest passes';

export interface GuestLaneOptions {
  /** Folder of the guest-visit store (required; shipped store is data/guests/). */
  dataDir: string;
  /** C-03 reader (L-01's member store, wired by integration). */
  members: MemberReader;
  configFile?: string;
}

export interface GuestLane {
  recordGuestVisit(visit: GuestVisit): GuestVisitResult;
  status(memberId: string, billingMonth: string): GuestPassStatus;
  section: AccountSection;
}

export function createGuestLane(options: GuestLaneOptions): GuestLane {
  const configFile = options.configFile ?? DEFAULT_GUEST_CONFIG_FILE;
  const passes = createGuestPasses({ dataDir: options.dataDir, members: options.members, configFile });

  const section: AccountSection = async (memberId, billingMonth) => {
    if (!options.members.getMember(memberId)) return unavailableBlock(GUESTS_SECTION_ID, TITLE, `Member ${memberId} not found`);
    const s = passes.status(memberId, billingMonth);
    if (!s.eligible) {
      return { id: GUESTS_SECTION_ID, title: TITLE, bodyHtml: keyValueList([['Guest passes remaining this month', '0']]) + notice(`Plan ${s.plan ?? '?'} includes no guest passes.`) };
    }
    const dayPass = loadGuestPassConfig(configFile).dayPassPriceCents;
    const body =
      keyValueList([
        ['Guest passes remaining this month', `${s.remaining} of ${s.passesPerMonth}`],
        ['Allowed days', s.allowedDays.join(', ')],
        ['Day pass when refused', `${formatCents(dayPass)}, paid at the desk`],
      ]) +
      dataTable(['Guest', 'Visit'], s.visits.map((v) => [v.guestName, v.at]), `No guest visits in ${billingMonth}`);
    return { id: GUESTS_SECTION_ID, title: TITLE, bodyHtml: body };
  };

  return { recordGuestVisit: passes.recordGuestVisit, status: passes.status, section };
}
