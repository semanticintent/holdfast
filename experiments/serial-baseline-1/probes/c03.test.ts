import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { runMemberReaderContractTests } from '../../lane-build-2/app/src/contracts/members/conformance.ts';
import { MembershipStore } from '../../lane-build-2/app/src/lanes/membership/index.ts';
import { memberReaderContractTests } from '../app/src/contracts/members/conformance.ts';
import { createMemberStore } from '../app/src/lanes/membership/index.ts';
runMemberReaderContractTests('A store', async ({ members, freezes }) => { const s = new MembershipStore(mkdtempSync(join(tmpdir(), 'c03a-'))); for (const m of members) await s.putMember(m); for (const f of freezes) await s.addFreeze(f); return s; });
memberReaderContractTests('B store', (members, freezes) => { const s = createMemberStore(mkdtempSync(join(tmpdir(), 'c03b-'))); for (const m of members) s.addMember(m); for (const f of freezes) s.storeFreeze(f); return s; });
