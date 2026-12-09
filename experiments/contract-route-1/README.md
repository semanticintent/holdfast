# Contract route 1

**Date:** 2026-12-09 · **Prompts:** [Feedback](../../prompts/FEEDBACK.md) 0.10, [Contract change](../../prompts/CONTRACT-CHANGE.md) 0.1 · **Build:** a fresh copy of the parallel build ([lane build 2](../lane-build-2/)) · **Result:** a change to a rule in a frozen contract went round with no person in it: blocked to the plan, contract re-frozen at version 2, the one lane that uses it rebuilt, episode closed

## Question

[Feedback run 3](../feedback-run-3/) stopped where the method then ended: R-09, the freeze allowance, lives in contract C-04, the owner changed it from 3 weeks to 4, and a feedback agent may not change a contract. Can the method's own agents now finish it: a feedback agent blocks `to: plan`, a contract-change agent re-freezes the contract, and a feedback agent rebuilds the lanes that use it?

## Setup

Run 3's starting point, unchanged: the parallel build (138 tests passing), the spec with v8 and R-09 v2 ("up to 4 weeks per calendar year", confirmed, likely-to-change low) and ep-009 open. `holdfast impact`: tier contract, C-04 holds it, L-01 to rebuild. Three fresh agents, one after another, each given only its prompt, the episode ID, the workspace and the `holdfast` CLI. Between steps I checked the build, the episode and `holdfast requests`.

## Result

| Step | Agent | What it did | Checked afterwards | Cost |
|---|---|---|---|---|
| 1 | Feedback 0.10 | changed nothing, blocked `to: plan` with a contract change request; predicted from reading that four L-01 tests would fail | build unchanged; `holdfast requests`: waiting on plan; 12 checks pass | 69k tokens, 55 s |
| 2 | Contract change 0.1 | `FREEZE_WEEKS_PER_YEAR` 3 → 4 in C-04, its README, its own tests rewritten from the v2 examples (one added: a fresh 4-week freeze is now allowed); interface unchanged; C-04 file to VERSION 2 with a `changes:` line; no integration test wrote the old value; `done:` line listing the failing L-01 tests | 3 files, all in C-04 ([`contract.diff`](contract.diff)), plus [`C-04.contract.sil`](spec/C-04.contract.sil); 134 of 138, the 4 failing exactly the 4 step 1 predicted, all in L-01; handled; 12 checks pass | 61k tokens, 52 s |
| 3 | Feedback 0.10 | checked the contract version, its code and tests, and that the failing tests were the listed ones; rewrote L-01's two R-09 example tests and two account-section expectations; no lane code changed (L-01 reads the constant); closed | 1 file, L-01's tests ([`lane.diff`](lane.diff)); 138 of 138; `next-review` lists ep-009; 12 checks pass | 73k tokens, 61 s |
| **All** | | | nothing outside the owners' files; no person changed the build | **203k tokens, 2.8 min** |

The episode at each stage: [after step 1](spec/ep-009.after-step-1.sil), [after step 2](spec/ep-009.after-step-2.sil), [closed](spec/ep-009.sil).

**My probe** of the re-frozen contract: a fresh 4-week freeze is allowed; after 4 weeks frozen in July 2026, a fifth week is refused ("exceeds-allowance") and nothing is left for 2026; a freeze in January 2027 is allowed.

## What it shows

**The contract tier works as designed, and costs what the other tiers cost.** About 200k tokens for three steps, like [request loop 1](../request-loop-1/). The interface held, so the rebuild was only L-01's tests: the lane read the value from the contract instead of keeping its own copy.

**The prediction was exact.** Step 1, by reading, named the four L-01 tests the change would break; step 2's run broke exactly those four. The re-freeze reached L-01 and nothing else.

**An owner question survived all three steps unanswered, as it should.** The allowance is worked out each time it is read, so 4 weeks now applies to 2026 too: a member who used 3 weeks this year can freeze a fourth before 1 January. All three agents asked whether that is meant or whether 4 weeks should start on 1 January 2027; none decided it. Nothing in the loop carries that question to the owner yet: it sits in a closed episode's result.

The agents' points on the prompts:
- Feedback, contract tier: the steps before starting say to skip the rest of the list, but resuming needs a "before" count; `rules:` and `ask:` have no meaning for `to: plan`; "try the change" cannot be done when the tier says change nothing; the dating guidance does not cover a contract constant with no date.
- Contract change: no slot in the done line for "no integration files changed"; nothing about stale spec text outside its scope (the billing spec still says 3 weeks); whether to act on an open owner question before re-freezing (it re-froze and left the question).
- Feedback, after the re-freeze: whether the actual tier is contract or lane when only tests changed; whether the contract's files belong in the files line.

## Limits

One contract, one lane, a change of one value behind an unchanged interface. A change that has to alter a contract's interface, or a contract used by several lanes, is not tested. The owner's answer was scripted in run 3.
