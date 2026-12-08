import { runMemberReaderContractTests } from './conformance.ts';
import { fixtureMemberReader } from './fixtures.ts';

runMemberReaderContractTests('fixtureMemberReader', ({ members, freezes }) => fixtureMemberReader(members, freezes));
