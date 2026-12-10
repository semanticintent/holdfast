# Wall run 4

**Date:** 2026-12-10 · **Status:** plan written before the run (committed with the results); results below the line added after it

## Question

Contract change 0.4 adds one paragraph to 0.3 (a `scratch/` folder for trial copies and scripts) and has not been run. Wall run 2 ran 0.3 only up to the handed-back episode. Does the contract route run end to end with the current prompts, Contract change 0.4 and then Feedback 0.15, each claiming the episode with `start` and releasing it with `stop`, and the wall counting each move once?

## Setup (fixed before the run)

- **Spec folder and build:** wall run 2's contract state, unchanged: [contract route 1](../contract-route-1/) after its step 1, ep-009 (R-09 version 2, 4 freeze weeks a year) blocked `to: plan`, C-04 to be re-frozen; the parallel build (138 tests).
- **The wall:** `holdfast wall spec --watch` for the whole run, every feed kept.
- **Agents:** fresh, each given only its prompt, the episode, the workspace (spec folder, build, STACK.md) and the `holdfast` CLI, with wall run 3's brief (which allows a `scratch/` folder in the workspace).
- **Before each launch** I run `holdfast requests` and launch only if the episode is not `WORKING`, as the spec now recommends.

### Steps

1. **Contract change 0.4 on ep-009.**
2. **Feedback 0.15 on ep-009**, once it is handled: rebuild L-01, the lane that uses C-04, and close.

## Expectations, written before the run

1. **The contract agent changes only C-04's files and the contract file** (VERSION 2), adds a `done:` line naming the L-01 tests that now fail, and leaves 134 of 138 passing, the 4 failures all L-01's, as in contract route 1 and wall run 2.
2. **The feedback agent changes only L-01**, all 138 tests pass, and ep-009 is closed and listed by `next-review`.
3. **Both run `holdfast start` first and `holdfast stop` last; the wall shows "taken" 1 for each, "handled" 1, "closed → next review" 1, and *Agent working* 0 at the end.** No started line left; all 12 checks pass.

## Not covered

An interface change to a contract, or a contract several lanes use: C-04 has one user and its interface holds.

---

## Results

*Added after the run, the same day. Checked by me against the spec folder, the build and the agents' commands, not taken from their reports.*

**All three expectations held.** The contract route ran end to end with the current prompts, as [contract route 1](../contract-route-1/) did with Contract change 0.1 and Feedback 0.10: the same files, the same four failing tests between the steps, the same close. About 133k agent tokens for two runs (contract route 1: 134k for the same two steps).

| Step | Agent | What it did | Checked afterwards | Cost |
|---|---|---|---|---|
| 1 | Contract change 0.4 | `start`; `FREEZE_WEEKS_PER_YEAR` 3 → 4 in C-04, its README and comments, its own tests from the v2 examples with the edges re-dated to 28 days; contract file to VERSION 2 with a `changes:` line; no integration test wrote the old value; `done:` line naming the 4 L-01 tests that now fail; `stop` | 3 files, all in C-04, and [`C-04.contract.sil`](spec/C-04.contract.sil); 134 of 138, the 4 failing exactly the 4 it named; handled; 12 checks pass | 60k tokens, 51 s |
| 2 | Feedback 0.15 | `start`; checked the done line against the contract and the failing tests; rewrote the two R-09 example tests from the v2 examples and the expected text of two account-section tests; no lane code (L-01 reads the value from C-04); closed; `stop` | 1 file, L-01's tests ([`build.diff`](build.diff), with step 1's files); 138 of 138; [episode](spec/ep-009.sil) closed; `next-review` lists it; 12 checks pass; no started line | 73k tokens, 64 s |

Before each launch I ran `holdfast requests` and launched only because ep-009 was not `WORKING`, as the spec now recommends; that is one command, and it worked as a gate. Neither agent used `scratch/`: the contract route has no trial copy.

**The wall, from [the watcher's log](watch.log)** (every feed in [`feeds/`](feeds/)):

```
02:34:02  #1 start: queued 0, agent working 0, waiting 1 (owners 0), settled 2
02:34:14  #2 poll: queued 0, agent working 1, waiting 0 (owners 0), settled 2 · moved: taken 1      (contract start)
02:34:47  #3 ep-009.sil: queued 0, agent working 1, waiting 0 (owners 0), settled 2 · moved: handled 1   (its done line)
02:34:49  #4 ep-009.sil: queued 1, agent working 0, waiting 0 (owners 0), settled 2                      (its stop)
02:35:20  #5 ep-009.sil: queued 0, agent working 1, waiting 0 (owners 0), settled 2 · moved: taken 1      (feedback start)
02:36:05  #6 ep-009.sil: queued 0, agent working 0, waiting 0 (owners 0), settled 2 · moved: next 1      (closed)
02:36:07  #7 ep-009.sil: queued 0, agent working 0, waiting 0 (owners 0), settled 2                      (its stop)
```

The contract agent's start (#2) was seen by the 2-second folder check, not a file event: the second time in four runs that the check caught what a file event missed.

### Against the expectations

1. **The contract agent changes only C-04 and its contract file, VERSION 2, `done:` line naming the failing L-01 tests, 134 of 138: held.**
2. **The feedback agent changes only L-01, 138 of 138, ep-009 closed and listed: held.** Tests only, no lane code, as in contract route 1.
3. **Start first, stop last, each move counted once, nothing left: held.**

### What the run found

1. **The owners' question is still open after the close.** Both agents raised it: does 4 weeks apply to 2026 already, or from 1 January 2027 (go-live is 18 December)? The build applies it to 2026. The feedback agent closed the episode with the question in its result, as the prompt says; nothing yet carries a question in a closed episode's result to the next review. Contract route 1 had the same question.
2. **A long `done:` line wraps.** The contract agent wrote its done line over several lines, which the file format allows. `holdfast requests` shows only the first line, as it does for `request:`; the whole text is kept and the feedback agent read it.

The agents' other points, not acted on: CHECK IT points to "the Feedback prompt's TESTS rules", which the contract agent cannot see; whether a returning contract episode's result lists the contract's files too; whether to fix a test name that was already wrong before the episode ("part-week freeze remaining" when the result is whole weeks); which date to give `next-review` when the episode and the latest review predate today.

### Limits

- One route, one episode, one contract with one user and an unchanged interface.
- The gate before each launch was run by me, by hand.
