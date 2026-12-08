# Lane build 1

**Date:** 2026-12-08 · **Plan:** [planner run 5](../planner-run-5/) (Build Planner 0.5) · **Result:** built in three passes by six agents; no write outside ownership, no merge conflict, 128 tests pass

## Question

The Build Planner claims that a plan's cut lets several agents build at once without colliding: contracts frozen first, lanes built in parallel against them, integration that only wires. Does it hold when agents actually build from a plan?

## Setup

The fitness-club example and the plan from planner run 5: five contracts, four lanes, an integration pass. The plan names placeholder paths and no stack, so [STACK.md](STACK.md) fixed one: TypeScript run directly by Node 22, Node's own test runner, no dependencies. Paths kept the plan's names except `.tsx` → `.ts`.

Each agent was fresh and was given only the stack note, the spec files, the plan and the files it was allowed to write.

1. **Contract pass.** One agent wrote the paths C-01..C-05 own, with contract tests. Frozen as a commit.
2. **Lanes.** Four agents started together, each in its own copy of the frozen commit, like separate branches. Each could write only its lane's `owns` paths, had to turn every rule example and every lane check into a test, and was told to report a missing contract as a change request instead of editing or copying it.
3. **Merge.** Each lane's owned paths were copied into the frozen commit. [ownership.sh](ownership.sh) listed every file each copy added, changed or deleted, and flagged any outside its owns paths.
4. **Integration.** One agent could write only the plan's own paths (entry point, routes, registry, page, end-to-end tests). Stand-ins for outside systems could hold fixed demo data but no business rule.

## Result

| Pass | Agent time | Files | Outside ownership | Tests | Change requests |
|---|---|---|---|---|---|
| Contract pass | 3.1 min | 23 | 0 | 26 | – |
| L-01 billing | 3.7 min | 12 | 0 | 30 | 0 |
| L-02 guests | 2.0 min | 8 | 0 | 16 | 2 |
| L-03 classes | 1.8 min | 9 | 0 | 21 | 0 |
| L-04 training | 2.0 min | 9 | 0 | 27 | 0 |
| Merge | – | – | – | 120 | conflicts: 0 |
| Integration | 2.5 min | 5 | 0 (one path renamed by the stack note) | 128 | 0 |

The four lanes ran in about 4 minutes of wall-clock time, bounded by the slowest lane; their agent times add up to 9.5 minutes. The whole build took about 10 minutes of wall-clock time. This is not the serial-versus-parallel comparison: no single agent built the same thing one pass after another, so there is no serial baseline to compare with.

The integration pass wrote wiring only. It loads each lane's rows and config, passes L-03's class-fee provider into L-01 unchanged, places the four sections, and routes requests. Its stand-ins for Classes and Payments return fixed demo data; whether a cancellation is late and what it costs stays in L-03. The end-to-end tests include the cross-lane case: a late class cancellation reaches the monthly charge sent to Payments.

## What the build found in the plan

The cut held. What it exposed are things the plan did not say:

- **A field a rule needs was missing from the contract.** R-07 applies only to Flex Monthly members, but the member record in C-03 has no plan. L-02 asked integration for a plan lookup and filed a change request. The planner placed R-07 without asking what data the rule reads.
- **No lane knew where its data lives.** Three lanes needed to store something (charges, guest visits, training packs). None had a store, so each built its own in-memory one. A plan for a system with no architecture still has to say where state lives.
- **Adapters to outside systems stopped at the interface.** L-01 and L-03 each defined an adapter interface with a test double and left the real one to integration, against the planner's "an adapter belongs to the lane that uses it". There was no real Payments or Classes system here, so the stand-ins went into integration.
- **Questions no rule answers.** When the monthly charge runs, the order of the sections, what billing does when class fees cannot be read, whether a cancellation exactly at the window boundary is charged, whether a pack is usable on its expiry date. Each agent chose, said so in its report, and kept the choice in one place. None was decided silently, but each is a question for the business that no rule asked.

## Run it

```
cd app
npm test     # 128 tests: contracts, lanes, end-to-end
```

Needs Node 22.18 or later. No install step.

## Files

[`app/`](app/) is the built tree as committed after the integration pass, unchanged. Three commits made it: the contract pass, the merge of the four lanes, and the integration pass.
