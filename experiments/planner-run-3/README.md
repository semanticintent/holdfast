# Build Planner run 3

**Date:** 2026-12-08 · **Prompt:** [Build Planner](../../prompts/BUILD-PLANNER.md) version 0.3 · **Result:** valid plan, passed all 12 checks on the first checker run

## Question

Do the version 0.3 fixes, made after [run 2](../planner-run-2/), remove the three problems run 2 found: business logic in integration, several lanes sharing one screen, and moving a rule away from its `lives` field?

## Setup

Identical to runs 1 and 2: a fresh agent given only the prompt and the fitness-club spec files, told to run `holdfast check` and report every unclear point, and not told what earlier runs found. Only the prompt changed.

## Result

The plan in [`plan/`](plan/) passes all 12 checks on the first run:

```
Build order: contract pass (C-01, C-02, C-03, C-04) → wave 1: L-01, L-02, L-03, L-04 → integration
```

## The three problems

| Problem in run 2 | Run 3 |
|---|---|
| Business logic in integration (`monthly-charge.ts`) | **Gone.** Integration owns only the app entry point, routes, the page that places sections, and end-to-end tests. Each lane posts its own charges through a shared Payments contract, so nothing combines lanes. |
| Several lanes sharing one screen, unplanned | **Gone.** It chose the sections pattern and said so: each lane returns a section through a contract type, and integration only places them. |
| Freedom to move a rule away from `lives` | **Gone.** It kept R-15 in its lane as `lives: lane` says, and flagged it for review because it is likely to change. |

## All three runs and the hand-written plan

| | Hand-written | Run 1 (0.1) | Run 2 (0.2) | Run 3 (0.3) |
|---|---|---|---|---|
| Checker runs to pass | – | 2 | 1 | 1 |
| Lanes | 5 | 3 | 4 | 4 |
| Screen | own lane | registry inside a contract | sections | sections |
| Contract refers to lane code | no | yes | no | no |
| Business logic in integration | no | – | yes | no |
| Rule moved off its `lives` | no | no | no | no, and flagged one |
| Lane-to-lane waits | 0 | 0 | 0 | 0 |

## A checker bug it exposed

Run 3 wrote notes after its owned paths (`src/app.ts  app entry point`). Check 8 compared the whole line, note included, so a note on a folder could hide a real overlap with a file inside it. Fixed: the checker now reads only the first word of each owned path, as the prompt already said for IDs. A test reproduces the bug: it fails on the old checker and passes on the new one. All three runs' plans pass the fixed checker.

## What it found in version 0.3

The remaining points are edge cases, not structural flaws:

- **Exactly at the threshold.** This example has four rules in lanes, the lowest count at which cutting is allowed, so it ended up with four lanes of one rule each. Whether that is better than one lane is a judgement the prompt leaves open.
- **"Closest" has no test.** Which lane shows a value a contract computes (freeze weeks) was a guess between two lanes.
- **A contract with logic.** R-09's allowance logic sits in a contract whose kind is `schema`; no kind describes a contract that contains behaviour.
- **The assumption register is not the list of unsettled rules.** It lists rules waiting for an answer (R-04, R-12, R-15). R-07 is confirmed but medium likelihood, so it is unsettled for contracts while not on the register. The two ideas need different names.
- **Smaller points:** whether a section is one block or a set of rows, who owns contract tests and fixtures, and that the spec left open whether late fees post separately or join the monthly charge, a choice that decides whether a combining lane is needed. It assumed separate posts and listed the other reading as a risk.

## Files

[`plan/`](plan/) holds the agent's nine files, unchanged.
