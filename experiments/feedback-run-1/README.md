# Feedback run 1

**Date:** 2026-12-09 · **Prompt:** [Feedback](../../prompts/FEEDBACK.md) version 0.1 · **Build:** a copy of [lane build 2](../lane-build-2/) (the parallel build) · **Result:** episode closed; a data-tier change stayed data; the agent departed from the prompt's dating rule, correctly, and that rule is fixed in 0.2

## Question

The feedback loop's last manual step is the rebuild: an owner has answered, `holdfast answer` has opened an episode and written the rule's new version, and someone has to change the build. Does a fresh agent given only the Feedback prompt change what the episode touches and nothing else, keep everything already confirmed, and close the episode so that `holdfast next-review` lists it?

## Setup

- **Spec:** the worked example's rule, spec, screen, review and episode files, with [planner run 6](../planner-run-6/)'s plan, the plan lane build 2 was built from. Together they pass all 12 checks.
- **Answer:** [`answers.json`](answers.json), scripted: the studio manager answers Corrected on R-12, "$15, and within 6 hours", with the new statement and two examples. `holdfast answer --write` turned it into version 2 of [R-12](spec/R-12.rule.sil) and opened [ep-009](spec/ep-009.sil), with `holdfast impact`'s prediction in its `affects:` (tier: data, held by L-03).
- **Build:** a copy of lane build 2, 138 tests passing, and an untouched copy beside it for the comparison afterwards.
- **Agent:** one fresh agent with the prompt, the episode ID, the workspace and the `holdfast` CLI. No other instructions.

## Result

Checked afterwards, not taken from the agent's report:

| | |
|---|---|
| Files changed | 8, all inside L-03's owned paths (`ownership.sh` against the untouched copy) |
| The change | `data/rules/R-12.json`: fee 1000 → 1500, window 240 → 360 minutes; value names unchanged |
| Tier | predicted data, actual data: no lane logic changed (three files had comments updated) |
| Tests | 138 of 138 before and after; four test files changed, each with the same number of tests and assertions as before, now on the version 2 examples and the 6-hour boundary |
| Checks | all 12 pass on the spec afterwards |
| Episode | closed, with a result block |
| Next review | `holdfast next-review` lists ep-009 and shows R-12 again |
| Cost | about 86k tokens, 16 tool calls, about 2 minutes |

The full change is in [`app.diff`](app.diff).

## What it found

**The prompt's dating rule was wrong, and the agent was right not to follow it.** Version 0.1 said: keep the old rows and add the new version's rows from the episode's date. But the build's old rows were dated 18 December, the go-live date, so they had never applied. Following the prompt would have dated version 2 from 9 December and kept version 1 from 18 December, and since the build takes the latest row, version 1 would have come back at go-live. The agent replaced the old rows on the same date instead and explained why in the result. Version 0.2 asks of each old row whether it has taken effect: a row that has not is replaced, a row that has is kept, and no new row may be dated before an old row that stays.

Its other points, all in 0.2:
- `impact` printed nothing when no other settled rule shares the lane, so the agent had to work out the keep-green list itself. `impact` now always prints the line, and the prompt says what an empty list means.
- Some test data was right only under version 1 (a "no fee" case at 1:00 pm is late once the window is 6 hours). The prompt now says changing such data to keep testing the same thing is not weakening, and defines what is.
- "Tests changed" now counts tests whose body or data changed.
- The lane file still describes a check "exactly 4 hours" before start. The agent left it alone, as outside its scope, and reported it; the result block now has a `stale:` line for plan text the change makes wrong.

Two questions went to the owner, as the prompt asks: whether version 2 applies from go-live, and whether a cancellation exactly 6 hours before is late (the plan had asked the same at 4 hours).

Running this episode through the tools also found a bug in `holdfast answer`, fixed before run 2: an owner choosing an option other than the current guess, with a replacement, lost the `options:` that check 4 reads.

## Limits

One episode, one build, a change in the cheapest tier. [Run 2](../feedback-run-2/) tried a lane-tier change with 0.2. A lane-tier change, a contract-tier change (which should stop, not change anything) and a keep-green conflict are not tested here.
