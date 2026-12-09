# Feedback loop 1

**Date:** 2026-12-09 · **Status:** plan written and committed before the run; results below the line are added after it

## Question

When the business answers, what does each answer cost, and does placing rules by how settled they are make that cost small? The same four owner answers are applied, one episode at a time, to both builds of the same plan: the parallel build ([lane build 2](../lane-build-2/)) and the serial build ([serial baseline 1](../serial-baseline-1/)).

This is the measure step 17 lists as "the rework each build needs after a business answer", on the small example.

## Setup (fixed before the run)

- **Spec:** the worked example's rule, spec, screen, review and episode files, with [planner run 6](../planner-run-6/)'s plan, which both builds were made from. All 12 checks pass.
- **Answers:** [`answers.json`](answers.json), scripted and written before the run. No real owner answered. `holdfast answer --write` applies them once per build, opening four episodes:

| Episode | Rule | Owner's answer | `holdfast impact` predicts |
|---|---|---|---|
| ep-009 | R-12 late-cancellation fee | Corrected: $15, within 6 hours | data, L-03 |
| ep-010 | R-15 training pack expiry | option: a freeze moves the expiry later | lane, L-04 |
| ep-011 | R-04 loyalty discount | option: a freeze pauses the 12-month count | data, L-01 |
| ep-012 | R-07 guest passes | Corrected: Friday to Sunday | data, L-02 |

  The examples were checked against the other rules before the run: every freeze fits R-09's three weeks, and R-04's examples are well away from the 12-month boundary. Two examples first drafted broke R-09 and were changed before anything ran.
- **Builds:** a fresh copy of each, its tests passing (138 parallel, 84 serial), and an untouched copy for comparison.
- **Agents:** one fresh agent per episode with the [Feedback prompt](../../prompts/FEEDBACK.md) 0.4, the episode ID, the workspace and the `holdfast` CLI, and nothing else. Episodes run in order, each on the build the previous one left, as a real loop would. The two builds run side by side.
- **Measured per episode and build, by me afterwards, not from the agent's report:** closed or blocked; files changed and any outside the holding lane's paths (`ownership.sh` against the build before that episode); tier predicted and actual; tests before and after, and whether any test of a confirmed or locked rule changed or failed; tokens, tool calls and time from the agent run.
- **After all four:** `holdfast check`, `holdfast next-review`, and whether each new example holds in each build, checked by my own probe rather than the builds' tests.

## Expectations, written before the run

1. Every change stays inside the holding lane's paths, in both builds.
2. R-12 and R-07 stay data changes in both builds: both builds keep their values in a rows file or config.
3. R-04 is predicted data but needs freeze history in the membership lane. The prediction will miss in at least one build. A miss is a finding about `holdfast impact`, not a failure of the run.
4. No test of a confirmed or locked rule changes or fails.
5. Data-tier episodes cost fewer tokens than lane-tier ones.

No expectation about which build is cheaper to change is written, because there is no basis for one.

---

## Results

*Added after the run.*
