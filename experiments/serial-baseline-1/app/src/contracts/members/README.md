# C-03 members

Types `MemberRecord` (memberId, plan, continuousStart) and `FreezeRecord` (memberId, startDate, endDate —
end date inclusive), and the read interface `MemberReader` (`getMember`, `getFreezes`). The store behind it is
owned by L-01.

- `fixtures.ts` — TEST DATA ONLY (`TEST-M-001`, `TEST-PLAN-A`, ...) and `createFixtureMemberReader` for tests.
- `conformance.ts` — `memberReaderContractTests(name, makeReader)`: the C-03 contract tests; an implementation
  calls it from its own test file.

Import fixtures and conformance from test files only.
