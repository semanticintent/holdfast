# Build Planner run 9

**Date:** 2026-12-08 · **Prompt:** [Build Planner](../../prompts/BUILD-PLANNER.md) version 0.9 (before one wording fix it led to) · **Result:** valid plan, passed all 12 checks on the first checker run, one lane

## Question

[Run 8](../planner-run-8/) and [review build 1](../review-build-1/) left four small points: no rule said whether a date range includes its last day (the review build's "6–27 July" was read as 22 days), rules with no rows or config had nowhere to record a review date, the "used by one lane" flag fired on every contract in a one-lane plan, and the screen-pattern line assumed a shared screen. Version 0.9 addresses all four. Does a fresh planner apply them?

## Setup

Identical to runs 1–8: a fresh agent given only the prompt and the fitness-club spec files.

## Result

```
Build order: contract pass (C-01, C-02, C-03, C-04) → wave 1: L-01 → integration
```

| Point | Run 9 |
|---|---|
| Date ranges | The clock contract (C-02) says a range includes its last day ("6 to 27 July includes the 27th"), months and years run first to last day inclusive, and time windows are measured in exact minutes. Five boundaries the rule examples leave open are listed as questions: whether a pack is usable on its last day (R-15), a cancellation exactly 4 hours before (R-12), exactly 12 months (R-04), Sunday and calendar month for guest passes (R-07), a freeze across New Year (R-09) |
| Review dates without rows or config | R-09 and R-15 have their review dates in the plan, with a test behind each: a contract test in C-04, a check in L-01 |
| "Used by one lane" | Flagged only for C-04, the contract R-09's `lives: contract` makes; toolchain, clock and rule-table shape are not flagged |
| Screen pattern | "none shared (membership.account has one lane, L-01)" |

It again planned one lane, for the reason run 8 gave.

## What it led to

The contract format has no `checks:` field, so "the owning contract has a check" had nowhere to go; the agent wrote the test into the contract's `describes`. 0.9 now says exactly that: a test in the owning lane's checks or, for a contract, a contract test named in its describes.

Other points it raised are judgement calls the prompt already covers: exactly four lane rules sits on the one-lane threshold (it relied on "do not split a small lane further"), and the studio's time zone is a value no rule gives, so it became a parameter and a question.

## Files

[`plan/`](plan/) holds the agent's six files, unchanged.
