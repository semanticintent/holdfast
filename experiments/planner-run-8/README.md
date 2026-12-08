# Build Planner run 8

**Date:** 2026-12-08 · **Prompt:** [Build Planner](../../prompts/BUILD-PLANNER.md) version 0.8, as committed · **Result:** valid plan, passed all 12 checks on the first checker run, with **one lane**

## Question

[Run 7](../planner-run-7/) led to two edits to 0.8: production start dates are the business's decision, and "when not to cut" weighs each lane's own work against the reading every lane agent does first, citing [serial baseline 1](../serial-baseline-1/). Do they change what a fresh planner does?

## Setup

Identical to runs 1–7: a fresh agent given only the prompt and the fitness-club spec files.

## Result

```
Build order: contract pass (C-01, C-02, C-03, C-04) → wave 1: L-01 → integration
```

**One lane.** Every earlier run cut three to five. Its reason, from the summary:

> Four lane rules, each about one small behaviour on one screen with no other screen; split four ways, each lane would be one rule whose build costs about what reading the plan, contracts and rules costs, so one agent building them in turn is faster and cheaper.

It considered a two-lane cut (fees and entitlements) and rejected it: two rules per lane, both drawing on the same member and freeze data. This is the cut serial baseline 1 measured as faster and cheaper.

**Dates.** Every rule has a review date chosen so the review data (7 December) can show it, labelled as a review date, and every rule's production start date is listed as a question for its owner. It no longer chooses production dates itself.

The contracts that remain are the ones the method needs even with one lane: the toolchain, one clock, the rule-table shape, and the locked freeze allowance (R-09, `lives: contract`). The cross-lane questions are still answered once in the plan (clock, review dates, plan names held by one lane, values no rule gives shown as assumed, late fees after a closed month carried into the next open month).

## What it found in version 0.8

- With one lane, the rule to flag a contract "used by one lane" fires for every contract, including the toolchain and the clock. It should apply only to contracts made by a `lives: contract` rule.
- "Screen pattern" assumes several lanes share a screen.
- Review dates for rules with no rows or config (R-09 in a contract, R-15 in lane code) have nowhere to be recorded.
- No input names the studio's time zone; it became one setting and a question for the owner.

## Files

[`plan/`](plan/) holds the agent's six files, unchanged.
