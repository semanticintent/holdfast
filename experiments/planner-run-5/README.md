# Build Planner run 5

**Date:** 2026-12-08 · **Prompt:** [Build Planner](../../prompts/BUILD-PLANNER.md) version 0.5 · **Result:** valid plan, passed all 12 checks on the first checker run

## Question

Version 0.5 fixed two contradictions found in [run 4](../planner-run-4/) and defined several terms. Do the fixes hold, and what is left?

## Setup

Identical to runs 1–4: a fresh agent given only the prompt and the fitness-club spec files, told to run `holdfast check` and report every unclear point, and not told what earlier runs found. Only the prompt changed.

## Result

The plan in [`plan/`](plan/) passes all 12 checks on the first run:

```
Build order: contract pass (C-01, C-02, C-03, C-04, C-05) → wave 1: L-01, L-02, L-03, L-04 → integration
```

## What 0.5 changed

| 0.5 change | Run 5 |
|---|---|
| Rule-table shape with a value name, one row per value | Used: C-02 is "rule key, value name, value, effective-from; one row per value under the same rule key" |
| "Built from" line in the summary | Filled: placeholder paths, new build |
| Open questions that could widen a frozen contract go under risks | Both named: R-04 and R-15's freeze questions could widen C-03 |
| A contract-computed value under sections is shown by the section's lane | Followed: freeze weeks are shown in L-01's section |

## All five runs

| | Run 1 (0.1) | Run 2 (0.2) | Run 3 (0.3) | Run 4 (0.4) | Run 5 (0.5) |
|---|---|---|---|---|---|
| Checker runs to pass | 2 | 1 | 1 | 1 | 1 |
| Lanes | 3 | 4 | 4 | 4 | 4 |
| Contracts | 4 | 5 | 4 | 6 | 5 |
| Screen | registry in a contract | sections | sections | sections | sections |
| Lane-to-lane waits | 0 | 0 | 0 | 0 | 0 |

## Run at scale

The same prompt was run a third time on the larger, privately held spec set (107 files). It passed on the first checker run with 11 contracts and 13 lanes and no lane-to-lane waits. Packaging code and config went to a lane and the package manifest to the contract pass, written complete, as 0.5 says. The plan named three contracts an open question could widen, and the shared fixtures hold only marked test values. That plan is not in this repository.

## What it found in version 0.5

The points left are narrower than in earlier runs:

- **Actions decided by a contract rule.** 0.5 says which lane shows a value a contract computes, not which lane handles an action the contract decides (refusing a fourth freeze week).
- **New build or rebuild.** The summary offers "new build | rebuild | change to existing code" without saying how they differ, for example when review builds exist but no code was supplied.
- **A richer interface up front.** To keep both answers to an open question inside a lane, the agent widened a contract in advance. Whether that counts as deciding something unsettled is open.
- **Partial overlaps and shared display.** "The same behaviour" does not cover a rule that overlaps another only in part, and a display-only rule rendered by two lanes has no owner.
- **Conflicts inside the rule files.** The input precedence says rules win, but not what to do when two rule files disagree (a confirmed rule naming a field an open rule asks about).
- **Contract rules whose examples cross lanes.** Cross-lane examples are listed as integration steps only for rules placed in lanes.
- **Small format points.** Whether a lane with no rule omits `rules:`, and where a packaging lane's own build config sits.

## Files

[`plan/`](plan/) holds the agent's ten files, unchanged.
