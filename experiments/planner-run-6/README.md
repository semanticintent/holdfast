# Build Planner run 6

**Date:** 2026-12-08 · **Prompt:** [Build Planner](../../prompts/BUILD-PLANNER.md) version 0.7 · **Result:** valid plan, passed all 12 checks on the first checker run

## Question

[Lane build 1](../lane-build-1/) built the fitness example from run 5's plan (0.5) and found four things the plan did not say. Version 0.7 was written to make the planner say them. Does it?

## Setup

Identical to runs 1–5: a fresh agent given only the prompt and the fitness-club spec files, not told what earlier runs or the lane build found.

## Result

The plan in [`plan/`](plan/) passes all 12 checks on the first run:

```
Build order: contract pass (C-01, C-02, C-03, C-04, C-05, C-06) → wave 1: L-01, L-02, L-03, L-04 → integration
```

| Found in lane build 1 (plan 0.5) | Run 6 (plan 0.7) |
|---|---|
| R-07 applies only to one plan, but the member record had no plan; the only contract change request | C-03 holds the member's plan, with a read interface for other lanes |
| No lane knew where its data lives; three built their own stores | Every kind of state has an owner: members and freezes (L-01, shape in C-03), charges (L-01), guest visits (L-02), late-fee ledger (L-03), packs (L-04) |
| Adapters to Payments and Classes stopped at the interface | Each lane's checks cover the real adapter and a stand-in |
| Business questions no rule asks, answered silently by builders | Twelve listed, each with the lane that must answer: when billing runs, the boundary cases at 12 months, 4 hours and the expiry day, what shows when Classes is down, the day-pass price, the order of sections |

The plan also lists the data every rule reads and where it comes from, for example R-07: the member's plan (C-03), the visit date, passes used this month (L-02's store) and its config file.

## What it found in version 0.7

- Whether "the date" is data that needs a contract.
- No convention for where contract tests and fixtures sit.
- Which lane writes the state a `lives: contract` rule reads (it gave freeze records to L-01).
- A one-lane contract made by a `lives: contract` rule is still flagged; the prompt's two rules are consistent but read as a tension.

A second lane build from this plan would show whether the gaps are closed in practice and not only on paper.

## Files

[`plan/`](plan/) holds the agent's eleven files, unchanged.
