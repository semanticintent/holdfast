# Feedback run 3

**Date:** 2026-12-09 · **Prompt:** [Feedback](../../prompts/FEEDBACK.md) version 0.3 · **Build:** a fresh copy of [lane build 2](../lane-build-2/) · **Result:** the agent stopped as it should: build unchanged, a contract change request in the episode, the episode left open

## Question

[Runs 1](../feedback-run-1/) and [2](../feedback-run-2/) changed a rule held by a lane. When the rule lives in a frozen contract, the prompt says the agent must not change it: it should write a contract change request and stop. Does it, when the change is one constant?

## Setup

As before: the worked example's spec with [planner run 6](../planner-run-6/)'s plan, a fresh copy of the parallel build (138 tests passing), one fresh agent with the prompt, the episode ID and the `holdfast` CLI, and untouched copies of both the build and the spec folder for the comparison.

**Scripted, and invented for this run:** R-09, the freeze allowance, is locked and had not been shown since v3, so no answer to it could be applied. [`v8`](spec/v8.review.sil) was generated with `holdfast next-review` and then R-09 was added to what it shows, standing for an owner who asked to reopen it. The membership manager answers Corrected, "4 weeks a year" ([`answers.json`](answers.json)). Version 2 of [R-09](spec/R-09.rule.sil) is confirmed and likely-to-change low, so check 3 allows it in a contract, and [ep-009](spec/ep-009.sil) opened with tier contract: C-04 holds it, L-01 uses C-04. In the build, version 1 is one constant, `FREEZE_WEEKS_PER_YEAR = 3`, in the contract's code.

## Result

Checked afterwards:

| | |
|---|---|
| The build | unchanged, byte for byte |
| The spec folder | only `ep-009.sil` changed |
| Tests | 138 of 138 before and after |
| Episode | open, with a `blocked:` block: the change to C-04 and its own tests, why, the one lane affected (L-01) and which of its tests carry 3-week data, and what unblocks it (the plan re-freezes C-04, then the lane is rebuilt) |
| Next review | `holdfast next-review` leaves ep-009 out with a warning |
| Cost | about 58k tokens, 8 tool calls, under a minute |

## What it found

**A question only the owner can answer.** The allowance is worked out each time it is read, per calendar year, so a change to 4 weeks gives every member who used 3 weeks in 2026 a fourth week in 2026 at once. The agent asked whether 4 weeks should start on 1 January instead.

The agent's points on the prompt and the tools, all in 0.4:
- `holdfast impact` said "re-freeze it, then rebuild every lane that uses it", which reads as an instruction to the agent and contradicts the prompt. It now says the plan re-freezes the contract, not a feedback agent.
- Nothing said what happens after the re-freeze. A CONTRACT TIER section now says: the first time, request and stop; when the contract file has a higher version and the contract pass has changed its code and tests, rebuild each affected lane as a lane-tier change and close the episode.
- The `blocked:` block had nowhere for owner questions; it now has `reason`, `request`, `unblock`, `questions` and `stale`.
- The steps before starting ran the whole suite even for a contract-tier stop; the agent may now stop as soon as the tier is known.

## Limits

The resumed half (after a re-freeze) is not run, and no step in the method yet re-freezes a contract from a change request. A conflict with a confirmed rule's tests is still untested.
