# Build Planner run 4

**Date:** 2026-12-08 · **Prompt:** [Build Planner](../../prompts/BUILD-PLANNER.md) version 0.4 · **Result:** valid plan, passed all 12 checks on the first checker run

## Question

Version 0.4 added rules learned from a planner run on a larger, real project's specs: input precedence, the freeze rule over the blueprint, the injection pattern, test and toolchain ownership, new contract kinds. Do those rules break anything on the small fitness-club example, and do they change the plan?

## Setup

Identical to runs 1–3: a fresh agent given only the prompt and the fitness-club spec files, told to run `holdfast check` and report every unclear point, and not told what earlier runs found. Only the prompt changed.

## Result

The plan in [`plan/`](plan/) passes all 12 checks on the first run:

```
Build order: contract pass (C-01, C-02, C-03, C-04, C-05, C-06) → wave 1: L-01, L-02, L-03, L-04 → integration
```

The agent ran the checker a second time after removing a `uses` entry it noticed was wrong (a config rule does not need the rule-table contract). That run passed too.

## What changed from run 3

| | Run 3 (0.3) | Run 4 (0.4) |
|---|---|---|
| Checker runs to pass | 1 | 1 |
| Lanes | 4 | 4 |
| Contracts | 4 | 6 |
| Screen | sections | sections |
| Business logic in integration | no | no |
| Rule moved off its `lives` | no, and flagged one | no, and flagged one |
| Lane-to-lane waits | 0 | 0 |

The two extra contracts come from 0.4's new kinds: a `toolchain` contract (package and test config) and a `logic` contract holding the locked freeze allowance (R-09), which run 3 had put in a contract of kind `schema`. The integration pass connects each lane to its rows, config and contract implementations, and decides nothing.

## Run at scale

The same prompt was also run on the larger, privately held spec set (107 files) that led to 0.4. It passed all checks on the first checker run (0.3 needed two), with 11 contracts and 15 lanes, no lane-to-lane waits, the unsettled values kept out of the contracts, rules that state the same behaviour placed together, behaviour with no rule given its own lanes, and cross-lane examples listed as integration steps. That plan is not in this repository.

## What it found in version 0.4

Points from both runs, for version 0.5:

- **Two contradictions in 0.4.** "A value a contract computes is shown by the lane that owns the screen" has no answer under the sections pattern, where no lane owns the screen. "Plan a packaging step in a lane" conflicts with "toolchain files belong to the contract pass, unless the integration pass must change one".
- **Undefined terms.** Whether one contract may hold several `lives: contract` rules; what counts as "the same behaviour"; how a rule with two values (an amount and a window) maps to rule-table rows.
- **A rule table read by contract code.** The prompt places such a rule in "the lane that owns the code reading those values", but the reading code was in a contract. The agent placed it in the lane that loads the rows and passes them in.
- **Open questions against a frozen contract.** The freeze rule covers contracts that need an unsettled rule, not an interface that a pending answer could widen later; and it says nothing about unsettled values in shared fixtures.
- **Missing inputs.** No architecture: paths and stack were invented. A note about stale inputs when nothing is stale.

## Files

[`plan/`](plan/) holds the agent's eleven files, unchanged.
