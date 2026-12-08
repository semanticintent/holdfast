import { memberReaderContractTests } from './conformance.ts';
import { createFixtureMemberReader } from './fixtures.ts';

memberReaderContractTests('fixture reader', (members, freezes) => createFixtureMemberReader(members, freezes));
