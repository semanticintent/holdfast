# Feedback run 2

**Date:** 2026-12-09 · **Prompt:** [Feedback](../../prompts/FEEDBACK.md) version 0.2 · **Build:** a fresh copy of [lane build 2](../lane-build-2/) · **Result:** episode closed; a lane-tier change was one value, because the plan had left the open question as a named choice

## Question

[Run 1](../feedback-run-1/) changed a rule-table rule. Does the prompt hold for a rule that lives in a lane's code, where the change is not just new values?

## Setup

As in run 1: the worked example's spec with [planner run 6](../planner-run-6/)'s plan, a fresh copy of the parallel build (138 tests passing), and one fresh agent with the prompt, the episode ID and the `holdfast` CLI.

**Answer:** [`answers.json`](answers.json), scripted: the training lead chooses the option "Expiry moves later by the freeze length" on R-15, with a new statement and three examples (no freeze; a freeze from 1 to 14 December moves the expiry to 14 February; a freeze before the purchase moves nothing). `holdfast answer` wrote version 2 of [R-15](spec/R-15.rule.sil) and opened [ep-009](spec/ep-009.sil): tier lane, held by L-04, which reads freeze records through contract C-03.

## Result

Checked afterwards:

| | |
|---|---|
| Files changed | 4, all inside L-04's owned paths |
| The change | one value in the lane's config, `FREEZE_MOVES_EXPIRY` from false to true; a note on the screen section and the lane README updated |
| Tier | predicted lane, actual lane |
| Tests | 138 of 138 before, 140 of 140 after; the lane's test file went from 17 tests and 51 assertions to 19 and 54, with each of the three examples tested |
| Checks | all 12 pass afterwards |
| Episode | closed, with a result block |
| Next review | `holdfast next-review` lists ep-009 and shows R-15 again |
| Cost | about 73k tokens, 18 tool calls, under 2 minutes |

The full change is in [`app.diff`](app.diff).

## What it found

**The cheapest change came from the plan, not the rebuild.** Run 6's plan had left R-15's open question ("does a freeze move the expiry?") as a choice kept in one place in the lane, and the lane build built both options behind one named value. When the owner answered, the change was that value. This is the method's placement claim at work on one rule: an unsettled decision kept where it is cheap to change made the business's answer cheap.

**A question only the owner can answer.** Expiry is worked out each time it is read, so version 2 also reaches packs bought earlier, and a pack that expired under version 1 can show as active again once a past freeze moves its date. The agent asked the owner instead of deciding.

The agent's points on the prompt, all in 0.3:
- A rule worked out on read reaches old records; the prompt only covered dated rows and undated config. It now says to report what the build does for old records and ask the owner.
- Tests of the option the owner did not choose: they now go, since that option is no longer the rule.
- A test renamed for the same example counts as changed.
- The lane's README is in scope.

Running the episode through `holdfast answer` first found one bug, fixed before this run (see [run 1](../feedback-run-1/)).

## Limits

Two episodes, one build, both changes inside one lane. A contract-tier change, which should stop and request the change, and a conflict with a confirmed rule's tests are not tested yet.
