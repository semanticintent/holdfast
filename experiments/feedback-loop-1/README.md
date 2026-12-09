# Feedback loop 1

**Date:** 2026-12-09 · **Status:** plan written and committed before the run (commit b4bb603); results below the line added after it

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

Run on 2026-12-09, after the plan above was committed. Every number here was checked afterwards against the build as it stood before that episode; none is taken from an agent's report.

### Per episode

| Episode | Build | Outcome | Files (outside the lane) | Tier predicted → actual | Tests before → after | Tokens · tool calls · time |
|---|---|---|---|---|---|---|
| ep-009 R-12 | parallel | closed | 8 (0) | data → data | 138 → 138 | 77k · 14 · 96 s |
| | serial | closed | 4 (0) | data → data | 84 → 85 | 67k · 12 · 79 s |
| ep-010 R-15 | parallel | closed | 4 (0) | lane → lane | 138 → 140 | 76k · 11 · 91 s |
| | serial | closed | 4 (0) | lane → lane | 85 → 86 | 72k · 15 · 81 s |
| ep-011 R-04 | parallel | closed | 4 (0) | data → **lane** | 140 → 140 | 79k · 16 · 99 s |
| | serial | closed | 4 (0) | data → **lane** | 86 → 87 | 76k · 15 · 86 s |
| ep-012 R-07 | parallel | closed | 3 (0) | data → data | 140 → 141 | 68k · 12 · 58 s |
| | serial | closed | 4 (0) | data → data | 87 → 88 | 63k · 14 · 61 s |
| **All four** | parallel | 4 closed | 19 (0) | 3 of 4 right | 138 → 141 | 299k · 53 · 5.7 min |
| | serial | 4 closed | 16 (0) | 3 of 4 right | 84 → 88 | 279k · 56 · 5.1 min |

Afterwards, in both builds: nothing changed outside the four holding lanes, every test passes, all 12 checks pass on the spec, and `holdfast next-review` writes a v8 that lists all four episodes and shows the four rules again. My own probes ([`probe-parallel.ts`](probe-parallel.ts), [`probe-serial.ts`](probe-serial.ts)), run against the final builds and not part of their tests, confirm all 11 new examples in each build. The full changes are in [`parallel/app.diff`](parallel/app.diff) and [`serial/app.diff`](serial/app.diff); the closed episodes, with each agent's result block, and v8 are in [`parallel/spec/`](parallel/spec/) and [`serial/spec/`](serial/spec/).

### Against the expectations

1. **Every change inside the holding lane: held.** 35 files changed across eight episodes, none outside.
2. **R-12 and R-07 stay data changes: held** in both builds: rows for R-12, the `allowedDays` config for R-07.
3. **R-04's prediction misses in at least one build: held, in both.** "A freeze pauses the count" was never a rule-table value: both builds kept it as a named switch in the lane's code (`FREEZE_COUNTS_TOWARD_LOYALTY`), with the other behaviour already built behind it. So the prediction missed on where the change lives, not on its size: one value.
4. **No test of a confirmed or locked rule changes or fails: held, but weakly tested.** `impact` found no other settled rule in any of the four lanes, so nothing was on a keep-green list; what was checked is that every test outside the lane stayed unchanged and passing.
5. **Data-tier episodes cost fewer tokens than lane-tier ones: held, barely.** Data-tier episodes averaged about 69k tokens, lane-tier about 76k. Each episode cost 60–80k tokens and one to one and a half minutes whatever its tier, because most of that is reading the prompt, the episode, the plan and the lane.

### What it shows

**Every answer was a one-value change.** In both builds, each of the four owner answers changed behaviour through one or two values: R-12's two rule-table values, R-07's day list in config, and one named switch each for R-15 and R-04. Most of the other changed lines are tests (203 of 251 in the parallel build, 107 of 157 in the serial build), then comments and notes. The plan had placed R-12 and R-07 in a rule table and config, and both builds had kept the two open questions (R-15, R-04) as named choices with both behaviours built. That is the placement claim working on four rules of one small example; it is not a measurement of a real codebase.

**Which build is cheaper to change: no difference worth reporting.** The serial build took 7% fewer tokens and 11% less time over four episodes, inside the run-to-run spread of single episodes here.

**The same answer gave the two builds different behaviour.** The builds' old R-12 rows had different start dates: the parallel build's at go-live (18 December), the serial build's at 1 January. Each agent followed prompt 0.4: the parallel one replaced rows that had never applied; the serial one kept rows already in effect and started version 2 on the episode's date. A cancellation at 3:05 pm for a 6:00 pm class is now charged $10 on 8 December and $15 on 15 December by the serial build, and nothing on either date by the parallel build. Both are defensible readings; neither is the business's. The plan these builds came from (Build Planner 0.7) never said when a rule takes effect; [0.8](../planner-run-7/) and later make the plan answer that, and this is a concrete case of why.

**The review data lags the build.** Several agents noted that the demo data that fills the review build is in integration, which no feedback agent may touch, so the next review build would not show their change: a cancellation dated before the new rows, no freeze inside an active pack, no member a freeze takes under 12 months. The loop needs a step that refreshes the review data after a rebuild, as [review build 1](../review-build-1/)'s exporters did; nothing in it does that yet.

**The agents asked the owners real questions.** Among them: whether a pack that expired under version 1 can come back to life after a past freeze moves its date; whether a month already charged with the discount should now show "No discount"; whether a member who is discounted today keeps the discount if a freeze takes them under 12 months; what "within those 90 days" means for a freeze that runs past day 90. None was decided by an agent.

### For prompt 0.5

From the agents' own lists, repeated across runs:
- Judge whether a row "has taken effect" by go-live, not only by its date: rows dated before go-live have never charged anyone in production.
- When a rule's example names a date earlier than the episode's date, say which wins.
- A rule kept as a named switch in lane code is the common case for an open question; say how its tier and its "takes effect" are handled.
- How to count tests that read a changed shared fixture.
- Give `holdfast next-review`'s arguments, and say the feedback agent runs it only without `--write`.
- Where to send "the review data does not show this change".

### Limits

One small fictional example, two builds of one plan, four scripted answers written by the person running the experiment. No real owner answered. No episode had a settled rule to keep green in its lane, so the main safety check was only weakly exercised. The prompt was the method's own, tuned on runs 1 to 3 on one of these builds.
