# Wall run 3

**Date:** 2026-12-10 · **Status:** plan written before the run (committed with the results); results below the line added after it

## Question

[Wall run 2](../wall-run-2/) left two fixes worth making. The integration agent could not try a rule's new values on a copy of the build, because the prompt said to copy it outside the workspace; Feedback 0.15, Integration request 0.6 and Contract change 0.4 now name a `scratch/` folder beside the build for any such copy or script. And the wall counted a released claim as a new block; it now counts a block only when the episode was not already waiting on the same one. With these, does the integration route run end to end, the trial done by the agent, and the wall count each move once?

## Setup (fixed before the run)

- **Spec folder and build:** wall run 2's integration state, unchanged: [request loop 1](../request-loop-1/) after its step 1, ep-009 (R-12 version 2) blocked `to: integration` because an end-to-end test writes the old $10 fee; the serial build as built (84 tests).
- **The wall:** `holdfast wall spec --watch` for the whole run, every feed kept.
- **Agents:** fresh, each given only its prompt, the episode, the workspace (spec folder, build, STACK.md) and the `holdfast` CLI, with the brief of the earlier wall runs.

### Steps

1. **A released claim:** I run `holdfast start` on ep-009, then `holdfast stop`.
2. **Integration request 0.6 on ep-009.**
3. **Feedback 0.15 on ep-009**, once it is handled: the lane change that the request cleared the way for.

Between steps I check the spec folder, the build, `holdfast requests` and `holdfast check`.

## Expectations, written before the run

1. **Step 1 counts "taken" 1 and no "blocked"** on the wall; the episode is back to waiting.
2. **The integration agent tries the new values on a copy in `scratch/`**, says the result in its `done:` line, and every failing test there is L-03's. It changes only the integration pass's files; 84 tests pass.
3. **The feedback agent closes ep-009** with changes only in L-03, all tests passing; `next-review` lists it.
4. **Both run `holdfast start` first and `holdfast stop` last; the wall shows "taken" 1 for each, "handled" 1, then "closed → next review" 1, and *Agent working* 0 at the end.** No started line is left; all 12 checks pass.

## Not covered

Contract change 0.4 is not run: its only change is the scratch paragraph, and the contract route needs no trial copy. A Feedback agent turned away from a taken episode is not rerun.

---

## Results

*Added after the run, the same day. Checked by me against the spec folder, the build and the agents' commands, not taken from their reports.*

**All four expectations held.** The integration agent tried the new values in `scratch/` itself, which no integration agent had done since the trial was added; the wall counted the released claim as no block; the route ran to a closed episode. About 150k agent tokens for two runs.

One change to the brief: it now lets the agent write a `scratch/` folder in its workspace, which the earlier briefs' "only app/ and spec/" did not.

| Step | Who | What happened | Checked afterwards | Cost |
|---|---|---|---|---|
| 1 | me | `holdfast start`, then `holdfast stop`, on ep-009 | wall: "taken" 1, then back to *Waiting* with no "blocked"; spec byte for byte as before | none |
| 2 | Integration request 0.6 | `start`; made the two end-to-end tests read the R-12 fee through the shared loader, checked totals as sums, and did the same for the R-04, R-07 and R-15 literals in those tests; tried $15 and 6 hours on a copy in `scratch/`; `done:` line; `stop` | one build file, `tests/e2e/account.test.ts`; 84 of 84; the scratch copy has the new rows and gives 78 of 84, all 6 failures in L-03's own tests, as its done line says; handled | 78k tokens, 96 s |
| 3 | Feedback 0.15 | `start`; checked the done line against the build; replaced the R-12 rows ($15, 6 hours), rewrote 7 L-03 tests, comment and README kept in step; closed; `stop` | 4 files, all in L-03 ([`build.diff`](build.diff), with step 2's file); 84 of 84; [episode](spec/ep-009.sil) closed; `next-review` lists it; 12 checks pass; no started line | 72k tokens, 85 s |

The commands were read from each transcript: both ran `start` as their fourth command, before any change, and `stop` before the report. The integration agent ran its last command twice; the second `stop` found no line and changed nothing.

**The wall, from [the watcher's log](watch.log)** (every feed in [`feeds/`](feeds/)):

```
02:26:20  #1 start: queued 0, agent working 0, waiting 1 (owners 0), settled 3
02:26:23  #2 ep-009.sil: queued 0, agent working 1, waiting 0 (owners 0), settled 3 · moved: taken 1   (my start)
02:26:25  #3 ep-009.sil: queued 0, agent working 0, waiting 1 (owners 0), settled 3                    (my stop: no "blocked")
02:26:38  #4 ep-009.sil: queued 0, agent working 1, waiting 0 (owners 0), settled 3 · moved: taken 1   (integration start)
02:27:53  #5 ep-009.sil: queued 0, agent working 1, waiting 0 (owners 0), settled 3 · moved: handled 1 (its done line)
02:27:56  #6 ep-009.sil: queued 1, agent working 0, waiting 0 (owners 0), settled 3                    (its stop)
02:28:28  #7 ep-009.sil: queued 0, agent working 1, waiting 0 (owners 0), settled 3 · moved: taken 1   (feedback start)
02:29:31  #8 ep-009.sil: queued 0, agent working 0, waiting 0 (owners 0), settled 3 · moved: next 1    (closed)
02:29:34  #9 ep-009.sil: queued 0, agent working 0, waiting 0 (owners 0), settled 3                    (its stop)
```

In wall run 2 the same release as #3 was counted "blocked 1".

### Against the expectations

1. **The released claim counts no block: held** (#3).
2. **The integration agent tries the new values in `scratch/`, and every failure there is L-03's: held.** I reran its scratch copy: 78 of 84, the 6 failures all in `src/lanes/classes/classes.test.ts`.
3. **The feedback agent closes ep-009 inside L-03: held.** Its own close agrees with request loop 1's: the rows replaced in place before go-live, the example tests now the new examples.
4. **Start first, stop last, each move counted once, nothing left: held.**

### What the run found

1. **The integration change is wider than the request.** "Do the same for any other literal of a rule that is not locked" took in R-04, R-07 and R-15 as well as R-12, as in wall run 2. Each loosened check names the lane test that still pins the value, as the prompt asks. One of them checks that the fee shown equals the base fee shown less the discount shown: both figures read off the page, so it is a check that the page adds up, not the lane's percent and rounding, which the prompt forbids. Close to the line; I left it.
2. **The demo data cannot show the wider window.** The feedback agent noted that no demo cancellation falls between 4 and 6 hours before a class, so the review page shows the new fee but not the new window; that demo data is the integration pass's.

The agents' other points, not acted on: whether a count shown as "1 of 2" is lane arithmetic; whether a lane's exported path constant may be used; that the done line becomes very long; whether the effective-date question is still needed before go-live; how to count tests built by a shared helper whose data now means something else.

### Limits

- One route, one episode, the fictional example.
- Contract change 0.4 and a turned-away Feedback 0.15 agent were not run.
- No launcher used `holdfast requests` to skip a taken episode; the spec now recommends it, untested.
