# Request loop 1

**Date:** 2026-12-09 · **Prompts:** [Feedback](../../prompts/FEEDBACK.md) 0.7, [Integration request](../../prompts/INTEGRATION-REQUEST.md) 0.1 · **Build:** a fresh copy of the serial build ([serial baseline 1](../serial-baseline-1/)) · **Result:** the request travelled the whole loop with no person in it: blocked, routed, handled, resumed, closed, every change inside its owner's files

## Question

[Feedback run 4](../feedback-run-4/) found a data-tier answer (R-12: $15, 6 hours) that could not be finished inside its lane, because two end-to-end tests wrote the old $10 fee as a literal. There, the person running the experiment changed those tests by hand. Can the method's own agents do the whole round instead: a feedback agent blocks and names who must act, `holdfast requests` routes it, an integration agent clears the way, and a feedback agent finishes?

## Setup

Run 4's starting point: the serial build as built (84 tests passing, the literal $10 still in `tests/e2e/account.test.ts`), loop 1's spec folder with ep-009 to ep-012 open and no v8, all 12 checks passing. Three fresh agents, one after another, each given only its prompt, the episode ID, the workspace and the `holdfast` CLI. Between steps I checked the build, the episode and `holdfast requests`, and went on only if the state was right.

## Result

| Step | Agent | What it did | Checked afterwards | Cost |
|---|---|---|---|---|
| 1 | Feedback 0.7 | tried the row change (76 of 84), found the two end-to-end tests, undid it, blocked with `to: integration` and a request | build byte for byte unchanged; `holdfast requests`: ep-009 waiting on integration, exit 1; 12 checks pass | 69k tokens, 44 s |
| 2 | Integration request 0.1 | made the two tests read the R-12 fee from the rule table, and the R-04, R-07 and R-15 values the same tests wrote as literals; tried the new R-12 values on a copy (6 failing, all L-03); added the `done:` line | one file changed, `tests/e2e/account.test.ts` ([`integration.diff`](integration.diff)); 84 of 84; `holdfast requests`: handled, exit 0 | 77k tokens, 92 s |
| 3 | Feedback 0.7 | checked the done line against the build, replaced the R-12 rows, rewrote L-03's tests, closed the episode with the blocked block kept as history | 4 files, all in L-03 ([`lane.diff`](lane.diff)); 84 of 84; `next-review` lists ep-009; 12 checks pass; my probe: 1:00 pm for 6:00 pm → $15, 11:30 am → no fee, demo cancellation $15 | 67k tokens, 59 s |
| **All** | | | nothing outside the owners' files; no person changed the build | **213k tokens, 3.3 min** |

The episode at each stage: [after step 1](spec/ep-009.after-step-1.sil), [closed](spec/ep-009.sil).

**A stronger check than the agent's own.** On a copy, I applied all four of loop 1's answers at once (R-12 rows, R-04 and R-15 switches, R-07 config). With the integration agent's tests, 10 tests fail, all in the lanes that hold those rules. With the original end-to-end tests, the same 10 fail and the two end-to-end tests too. With the current demo data only the R-12 fee changes what those tests see, so the other three conversions guard later answers rather than these ones.

## What it shows

**The loop works without a person in it, at about three times the cost of an episode that stays in its lane.** Each step was about 70k tokens, like every feedback episode so far: most of it is reading. The routing itself (`to:`, `done:`, `holdfast requests`) cost nothing.

**The integration agent fixed more than it was asked, as the prompt said.** It removed the literals of every unsettled rule in the two tests, so the next answer to R-04, R-07 or R-15 should not block the same way.

**Two of its choices put logic in a test the plan says holds wiring only.** To get the expected monthly fee, the test now repeats L-01's arithmetic (base fee minus the discount percent, rounded), and assumes the demo member qualifies. For the pack expiry it calls L-04's own `packExpiry`, which comes close to checking the code against itself. The prompt allows "read the value" or "check what the rule decides" and does not say which to prefer when reading the value means recomputing it. Checking the decision (a discount line is present, the total is the sum of the charged lines) would keep the test about wiring.

**One overclaim.** Step 3's `review-data` says the masked production data now shows a fee for cancellations 4 to 6 hours before a class. There is no such data in the workspace to check that against; the demo data has no such cancellation, as run 4's agent said. The prompt should ask for review data the agent has looked at, or "not checked".

The agents' points on the prompts:
- Integration request: how to treat a rule that lives in lane code (no table to read from); where to name values a computed expectation needs that are not rules (the plan's base fee); whether a demo record's date may be written in a test.
- Feedback (steps 1 and 3): whether in-lane notes belong under `stale` in a blocked block; how to report a tier shown only by a trial; whether an old example replaced by a different new one counts as changed or as removed and added; whether a comment in a code file makes a data change a lane change.

## Step 2 again, with Integration request 0.2

0.2 says an end-to-end test reads a value or checks what the rule decided, and never repeats a lane's arithmetic or calls its function. Rerun from the same state after step 1, one fresh agent, same brief.

| | 0.1 | 0.2 |
|---|---|---|
| R-12 fee | lane's `lateTermsOn` | the shared rule-table loader (`readRuleNumber`, contract C-02); the request's own suggestion of `lateTermsOn` set aside, as the prompt says |
| Totals | base fee minus the R-04 percent, rounded, plus the fee | the sum of the lines charged |
| R-04 monthly fee | recomputed | shown below the base fee shown, and equal to the monthly-fee charge line |
| R-07 passes | "n − 1 of n" from config | "of n" from config, fewer remaining than n |
| R-15 expiry | L-04's `packExpiry` | a date after the demo day, pack Active |
| Lane functions or arithmetic in the test | two | none |
| Files changed | 1 | 1 ([`integration-0.2.diff`](integration-0.2.diff)) |
| New R-12 values on a copy | 6 failing, all L-03 | 6 failing, all L-03 |
| All four answers on a copy | 10 failing, all in lanes | 10 failing, all in lanes |
| One wiring line broken (L-03's fee provider unhooked) | 3 end-to-end tests fail | the same 3 fail |
| Cost | 77k tokens, 92 s | 83k tokens, 138 s |

The episode after it: [`spec/ep-009.after-step-2-0.2.sil`](spec/ep-009.after-step-2-0.2.sil). Step 3 was not rerun: the lane change is the same either way.

**The tests got looser where they no longer recompute.** "Below the base fee" and "an expiry after today" would not catch a lane that gives a wrong amount or date. That is the lane's own tests' job, and they still pin the examples; the end-to-end tests now check that what a lane decides reaches the page and the charge intact. Whether that is the right line, or a weakening, is a judgment the prompt leaves open: the agent asked how far a "decided" check may go before it is weaker.

The agent's points on 0.2:
- The request suggested the lane's function and the prompt forbids it; the prompt does not say that a shared contract loader counts as reading the value. It took it as allowed.
- How far a "decided" check may loosen before it counts as weakening, for a value that combines a price list and a rule.
- `holdfast impact` given the episode file instead of the folder crashed with ENOTDIR; it now says to give the folder and the ID.

## Step 3 again, with Feedback 0.8

Feedback 0.8 asks for review data the agent looked at ("not checked" otherwise), keeps the tier about behaviour, and counts a replaced example as changed. Run as step 3 after the 0.2 integration step, one fresh agent, same brief.

| | |
|---|---|
| Episode | closed, the blocked block kept above the result; `next-review` lists it; 12 checks pass; `holdfast requests`: none left |
| Files | the same 4 in L-03 as step 3 with 0.7 ([`lane-0.8.diff`](lane-0.8.diff)); none outside |
| Tier | "predicted data · actual data (rows only; decisions.ts and README.md comment only / notes only)": the comment no longer muddies the tier |
| Tests | 7 changed, none added or removed, each named; 84 of 84 before and after |
| Review data | "not checked" for the review's masked production copy, which it cannot see; the demo cancellation now shows $15; no demo record shows the wider window, and a 6:00 pm class cancelled at 1:00 pm would. No overclaim |
| My probe | 1:00 pm for 6:00 pm → $15, 11:30 am → no fee, the demo cancellation $15 |
| Cost | 69k tokens, 76 s |

The closed episode: [`spec/ep-009.closed-0.8.sil`](spec/ep-009.closed-0.8.sil). With 0.2's integration step, the loop came to about 83k + 69k for steps 2 and 3, plus step 1.

The agent's points on 0.8:
- A review build can have both demo data (seeded by the integration pass) and the review's own data (here a masked copy of production); the prompt reads as if it has one. It reported both.
- A contract conformance test in L-03 uses a fixture record (a 1:00 pm cancellation) that is late under the new version and was not before. The test only checks the answer's shape and that some fee comes back, so it still checks what its name says; the prompt does not say whether such a test counts as changed. It did not count it.
- The result template has one line for tests; naming each changed test needs continuation lines.

## Limits

One episode, one build, one kind of request (a literal in an end-to-end test). Requests to the plan (a contract re-freeze) and to the owners are routed by the same `to:` line but have no prompt yet. The scripted answer and the starting state are the ones from loop 1 and run 4.
