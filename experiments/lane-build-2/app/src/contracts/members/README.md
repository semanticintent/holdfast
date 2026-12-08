# C-03 members

Member and freeze record types and the read interface other lanes use. The store behind the
interface is owned by L-01 (`src/lanes/membership/`, `data/membership/`).

Import types from `src/contracts/members/index.ts`.

## Types

```ts
type Member = { memberId: string; plan: string; continuousStart: string };
type Freeze = { memberId: string; start: string; end: string };

interface MemberReader {
  getMember(memberId: string): Promise<Member | undefined>;
  getFreezes(memberId: string): Promise<Freeze[]>;
}
```

- All dates are ISO dates (`YYYY-MM-DD`).
- `continuousStart`: the day the member's current unbroken membership began.
- `Freeze.start` and `Freeze.end` are both **inclusive** (a 7-day freeze is `2026-07-01`..`2026-07-07`).
- `plan` is a plan name owned by L-01. Other lanes compare it with names from their own config; the contract lists no plans.
- `getMember` returns `undefined` for an unknown id. `getFreezes` returns that member's freezes sorted by `start`, oldest first, and `[]` when there are none or the id is unknown.
- Returned records are copies; changing them never changes the store.
- Async, so the store may later sit on an outside system.

## Test helpers (import only from tests)

- `src/contracts/members/fixtures.ts` — `fixtureMemberReader(members?, freezes?)`, an in-memory reader;
  `TEST_MEMBERS`, `TEST_FREEZES`, `TEST_PLAN_A`, `TEST_PLAN_B`. All are plainly marked test values (`TEST-...`), not business data.
- `src/contracts/members/conformance.ts` — `runMemberReaderContractTests(label, makeReader)` registers the C-03 contract tests.
  `makeReader({ members, freezes })` must return a reader holding exactly those records (back it with a temp store, never real data).
  L-01 calls this against its store.
