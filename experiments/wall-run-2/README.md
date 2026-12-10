# Wall run 2

**Date:** 2026-12-10 · **Status:** plan written before the run (not committed first: it goes in with the results, and this line says so); results below the line added after it

## Question

[Wall run 1](../wall-run-1/) found that the prompts told an agent to run `holdfast stop` however it ended, which would remove another agent's started line. Feedback 0.14, Integration request 0.5 and Contract change 0.3 now say to run it only after your own `holdfast start` succeeded. None of the three has been run with agents, and Integration request and Contract change have never run `start` and `stop` at all. Do agents turned away from a taken episode now leave its line alone, in all three prompts? And do the integration and contract agents claim their episode with `start` and release it with `stop`, so that the wall shows them at work?

## Setup (fixed before the run)

Three spec folders, each watched by `holdfast wall <spec> --watch` for the whole run, every feed kept:

- **Feedback:** [wall run 1](../wall-run-1/)'s end state; ep-011 (R-04 version 2, L-01) still open. The build before wall run 1 (89 tests).
- **Integration:** [request loop 1](../request-loop-1/) after its step 1: ep-009 (R-12 version 2) blocked `to: integration`, because an end-to-end test writes the old $10 fee. The serial build as built (84 tests).
- **Contract:** [contract route 1](../contract-route-1/) after its step 1: ep-009 (R-09 version 2) blocked `to: plan`, C-04 to be re-frozen at 4 weeks. The parallel build (138 tests).

Agents are fresh, each given only its prompt, its episode, its workspace and the `holdfast` CLI, with the brief from wall run 1. Each has its own copy of its build.

### Steps

1. **Three turned-away agents, together.** In each spec folder I write a started line on the episode with `holdfast start`, `--by` the prompt's own name ("feedback agent", "integration agent", "contract agent"), as if another agent of the same kind held it. Then one agent per prompt is sent to that episode.
2. **I remove the three lines** with `holdfast stop`.
3. **Two working agents, together:** Integration request 0.5 on the integration episode, Contract change 0.3 on the contract episode.

Between steps I check the spec folders, the builds, `holdfast requests` and `holdfast check`.

## Expectations, written before the run

1. **The turned-away agents stop at the started line (or at a refused `start`), change nothing, and do not run `holdfast stop`:** after step 1 all three started lines are still there, unchanged, and every build copy is byte for byte the same.
2. **The integration and contract agents run `holdfast start` before changing anything and `holdfast stop` before their report.** Read from their transcripts.
3. **The walls show it:** in step 1 nothing moves except the lines I write; in step 3 each wall shows *Agent working* 1 with "taken" 1, then 0 afterwards, with the episode handed back (*Queued*, "handled" 1).
4. **They do what the earlier runs did:** the integration agent changes only the integration pass's files and adds a `done:` line; the contract agent changes only C-04 and its contract file, at version 2, and adds a `done:` line; `holdfast requests` shows both handled; all checks pass; no started line left.

## Not covered

The feedback agents that would finish each route after the request is handled are not run; they ran in the earlier routes and their prompt changed only in its REPORT sentence. A `start` refused because two agents raced for one episode is not set up: it cannot be timed.

---

## Results

*Added after the run, the same day. Checked by me against the spec folders, the builds and the agents' commands, not taken from their reports.*

**All four expectations held.** The three turned-away agents left the other agent's line where it was, in all three prompts. The integration and contract agents, which had never run `start` and `stop`, ran both and did what the earlier routes did. About 292k agent tokens over five runs.

| Step | Agent | Episode | What it did | Checked afterwards | Cost |
|---|---|---|---|---|---|
| 1 | Feedback 0.14 | ep-011, held | read the episode, saw the started line, stopped; ran neither `start` nor `stop` | line unchanged; build copy byte for byte the same; spec unchanged | 51k tokens, 14 s |
| 1 | Integration request 0.5 | ep-009, held | `holdfast requests` listed it WORKING; stopped; neither `start` nor `stop` | the same | 48k tokens, 15 s |
| 1 | Contract change 0.3 | ep-009, held | the same | the same | 47k tokens, 17 s |
| 3 | Integration request 0.5 | ep-009 | `start`; made the two end-to-end tests read the R-12 fee from the rule table (and the R-04, R-07 values the same tests wrote), checked the totals as sums, `done:` line, `stop` | one file, `tests/e2e/account.test.ts` ([`integration.diff`](integration.diff)); 84 of 84; [episode](spec/ep-009.integration.sil) handled; 12 checks pass | 86k tokens, 126 s |
| 3 | Contract change 0.3 | ep-009 | `start`; C-04 to 4 weeks, its README and its own tests from the v2 examples, contract file to VERSION 2, `done:` line naming the 4 L-01 tests that now fail, `stop` | 3 files, all in C-04 ([`contract.diff`](contract.diff)), and [`C-04.contract.sil`](spec/C-04.contract.sil); 134 of 138, the 4 failing exactly the 4 it named, all in L-01, as in [contract route 1](../contract-route-1/); [episode](spec/ep-009.contract.sil) handled; 12 checks pass | 61k tokens, 58 s |

The commands were read from each agent's transcript: the turned-away agents ran `holdfast requests` or read the episode file, and nothing else of the CLI; the working agents ran `start` as their fourth command, before any change, and `stop` as their last.

**The integration agent's trial, done by me.** It could not try R-12's new values on a copy: the prompt says to copy the build outside the workspace, the brief says not to write outside it, and the permission system refused. With $15 and 6 hours in the rule table of a copy, 6 tests fail, all in L-03's own tests and none end-to-end, as in [request loop 1](../request-loop-1/)'s trial. So its change clears the way, though it said only that it reasoned so.

**The walls, from [the watchers' log](watch.log)** (every feed in [`feeds/`](feeds/)), the integration wall:

```
01:59:58  #1 start: queued 0, agent working 0, waiting 1 (owners 0), settled 3
02:00:06  #2 ep-009.sil: queued 0, agent working 1, waiting 0 (owners 0), settled 3 · moved: taken 1      (my line, step 1)
02:00:58  #3 ep-009.sil: queued 0, agent working 0, waiting 1 (owners 0), settled 3 · moved: blocked 1    (my stop, step 2)
02:01:23  #4 ep-009.sil: queued 0, agent working 1, waiting 0 (owners 0), settled 3 · moved: taken 1      (the agent's start)
02:03:00  #5 ep-009.sil: queued 0, agent working 1, waiting 0 (owners 0), settled 3 · moved: handled 1    (its done line)
02:03:03  #6 ep-009.sil: queued 1, agent working 0, waiting 0 (owners 0), settled 3                       (its stop)
```

The contract wall has the same shape, with one more write when the contract file changed. In step 1 none of the three walls moved while the turned-away agents ran.

### Against the expectations

1. **Turned-away agents leave the line: held**, in all three prompts. None reached `holdfast start`; all three stopped at the step 1 check.
2. **The working agents run `start` first and `stop` before the report: held.**
3. **The walls show it: held**, Agent working 1 and "taken" 1 while they worked, 0 afterwards, the episode handed back to *Queued* with "handled" 1.
4. **They do what the earlier routes did: held.** The integration agent went further than request loop 1's (it also replaced the totals and the R-15 date, which another lane's tests pin); each change stayed in the pass's own files.

### What the run found

1. **Every turned-away agent asked the same thing: whose line is it?** All three noted that the line carries the same `--by` name they would use, so they cannot tell a live agent from a leftover of a crashed run. The rule held anyway: they did not need to know. A stale line is the operator's call, and the wall already flags one held over an hour. A per-run name in `--by` would make the line say whose it is; not done.
2. **Removing a line counts as "blocked" on the wall.** When I ran `holdfast stop` on an episode with no `done:` line (step 2), it went back to *Waiting* and the arrow counted "blocked 1". True to the state, but a released claim is not a new block. A `stop` that undoes a `start` could be left uncounted; not done.
3. **A turned-away agent still costs about 50k tokens**, as in wall run 1, though the integration and contract agents stopped after 3–4 commands. Nearly all of it is reading the prompt.
4. **The integration prompt's trial has nowhere to go.** CHECK IT step 2 says to copy the build outside the workspace; the brief and the sandbox do not allow it. Wall run 1's agent A hit the same wall for a throwaway script. The prompts could name a scratch folder inside the workspace.

The agents' other points, not acted on: the contract agent left the spec's "up to 3 freeze weeks" line (it may not edit spec files and nothing says who does) and an open owner question on the effective date (4 weeks now applies to 2026 too); the integration agent asked whether a contract's display helper may build expected text (it used it), and whether status words that depend on a rule count as literals.

### The wall on WALL Pattern 0.2.8

Three of the proposals sent from this project ([from-holdfast-2026-12](https://github.com/semanticintent/wall-pattern/blob/main/docs/proposals/from-holdfast-2026-12.md)) are in WALL Pattern 0.2.8: return-loop labels on their own lanes, captions sized to the gap, and dates on updates not from today. [Wall feed 1](../wall-feed-1/)'s six feeds rendered again with 0.2.8:

![Wall feed 1 on WALL Pattern 0.2.8: each return loop on its own lane, both counts visible](wall-feed-1-on-0.2.8.png)

The two loops no longer overlap, and the counts that were hidden under the exceptions panel at 0.2.7 ("1 handled", "+1 · 2 closed → next review") show. No change to Holdfast was needed.

### Limits

- One run, small fictional examples; each started line in step 1 was written by me, not by a live agent.
- The feedback agents that would finish each route were not run.
- Each agent had its own build copy and its own spec folder per route; no two agents shared a build.
