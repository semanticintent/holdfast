# Build Planner run 7

**Date:** 2026-12-08 · **Prompt:** [Build Planner](../../prompts/BUILD-PLANNER.md) version 0.8 (before two edits it led to) · **Result:** valid plan, passed all 12 checks on the first checker run

## Question

[Lane build 2](../lane-build-2/) and [serial baseline 1](../serial-baseline-1/) found questions that span lanes, which each lane answered alone and differently, a screen that writes data when read, and a late fee lost after its month was charged. Version 0.8 asks the plan to answer the cross-lane questions once and to keep reading apart from writing. Does a fresh planner do it?

## Setup

Identical to runs 1–6: a fresh agent given only the prompt and the fitness-club spec files.

## Result

The plan in [`plan/`](plan/) passes all 12 checks on the first run, with 7 contracts and 5 lanes:

```
Build order: contract pass (C-01 … C-07) → wave 1: L-01, L-02, L-03, L-04, L-05 → integration
```

| Found by the builds | Run 7 (plan 0.8) |
|---|---|
| Three ideas of "today" (UTC, local clock, injected) | One clock in a contract (C-02): studio time zone, "today", date formats, weekend and month helpers. No lane reads the system clock |
| Rule start dates chosen per lane; the review data showed no late fees | Each rule dated so the review data (7 December) can show it, with the reason: go-live dates would hide R-04 and R-12, and R-15 dated from go-live would show no expired pack |
| A plan name spelled in two lanes | Plan codes owned by C-03; L-02's config refers to the code |
| Base fee empty, or invented in code | Base fee and day-pass price in named config files, shown as assumed |
| A late fee after the month's charge was lost | It keeps its real date and is billed in the next open month, shown with its original month |
| Viewing the account screen recorded fees | Working out and recording are separate operations; each record is called only by a named action or job; an end-to-end check opens every account screen and asserts no store changed |

## What it led to

Two edits to 0.8 before it was committed:

- **The planner chose the rule start dates itself** and flagged that it had no authority to. When a rule takes effect in production is the business's decision. 0.8 now has the planner date the review build so its data can show each rule, label those as review dates, and list the production dates as questions for each rule's owner.
- **It cut more lanes, not fewer:** five, splitting freezes into a lane of its own, on a spec that [serial baseline 1](../serial-baseline-1/) showed is too small for lanes to pay. "When not to cut" counted only rules. It now also weighs each lane's own work against the reading every lane agent must do first, and cites the measurement.

## Files

[`plan/`](plan/) holds the agent's thirteen files, unchanged.
