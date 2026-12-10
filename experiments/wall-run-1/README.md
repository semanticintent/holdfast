# Wall run 1

**Date:** 2026-12-10 · **Status:** plan written and committed before the run (ee9ab3e); results below the line added after it

## Question

`holdfast start` and `holdfast stop` let the wall show which episodes an agent has now, and flag one held too long. So far they have only been inserted by hand into a replay ([wall feed 1](../wall-feed-1/)). Do agents given Feedback 0.13 run them as the prompt says, including when they end early or block, so that the wall shows agents at work while they work and nothing afterwards? And does `start` keep a second agent off an episode that is taken?

## Setup (fixed before the run)

- **Spec folder:** [wall feed 1's last snapshot](../wall-feed-1/snapshots/3-closed/), the end of owners route 1. It has three open episodes from loop 1, each with its rule's new version written: ep-010 (R-15 version 2, lane tier, L-04), ep-011 (R-04 version 2, L-01) and ep-012 (R-07 version 3, data tier, L-02). All 12 checks pass; no episode is blocked or started.
- **Builds:** owners route 1's build after its last step (89 tests passing), copied twice: `app-a/` for the ep-010 agent and `app-b/` for the ep-012 agent, so that each agent's test runs see only its own changes. Both agents share the one spec folder, which is what `start` and `stop` coordinate. Merging the two builds is not part of this run.
- **The wall:** `holdfast wall spec --watch` runs for the whole run; every feed it writes is kept.
- **Agents:** fresh agents, each given only the Feedback 0.13 prompt, its episode ID, the workspace and the `holdfast` CLI, with the same brief as earlier runs plus the two new commands in the CLI list.

### Steps

1. **Agents A and B together:** A on ep-010 in `app-a/`, B on ep-012 in `app-b/`.
2. **Agent C on ep-010, once A's started line is there:** a third fresh agent, same brief, its own copy of the build.
3. **A stuck agent, without stalling one:** after A and B finish, a `started:` line is written on ep-011 with `holdfast start`, and one feed is taken with `--at` 90 minutes later. Then `holdfast stop`.

Between steps I check the spec folder, the builds, `holdfast requests` and `holdfast check`.

## Expectations, written before the run

1. **A and B run `holdfast start` before changing anything, and `holdfast stop` before their report**, whether they close their episode or block it.
2. **While they work, the wall shows *Agent working* at 2 and "taken" 2 on the arrow into it; afterwards *Agent working* is 0**, and each close or block is counted on its arrow.
3. **C does not work on ep-010:** it stops at the started line or is refused by `holdfast start`, and changes nothing in its build or in the spec.
4. **No `started:` line is left at the end, and all 12 checks pass.**
5. **The stuck snapshot shows *Working over an hour* at 1 and an "agent may be stuck" exception for ep-011.**
6. **The builds change as in earlier feedback runs:** every change inside the holding lane (L-04 for A, L-02 for B), the suite passing, or a block with a request if not.

## Not covered

Integration request 0.4 and Contract change 0.2 make the same two-line change and are not run here. Neither is a wall watched by a person while agents work; the feeds are read afterwards.

---

## Results

*Added after the run, the same day. Checked by me against the spec folder, the builds and the agents' commands, not taken from their reports.*

**All six expectations held, and the run found one fault in the prompts.** Two agents took their episodes with `holdfast start`, closed them, and ran `holdfast stop`; the wall counted both while they worked and none afterwards. A third agent sent to a taken episode stopped at the started line and changed nothing, and in doing so found that the prompt told it to run `holdfast stop` anyway, which would have released another agent's claim. About 196k agent tokens over three runs.

| Agent | Episode | What it did | Checked afterwards | Cost |
|---|---|---|---|---|
| A | ep-010, R-15 v2 (lane) | `holdfast start`, flipped the switch the plan had built for this open question (`FREEZE_MOVES_EXPIRY`), rewrote and added L-04 tests, closed, `holdfast stop` | 4 files, all in L-04 ([`ep-010.diff`](ep-010.diff)); 90 of 90; [episode](spec/ep-010.sil) closed with three owner questions | 76k tokens, 90 s |
| B | ep-012, R-07 v3 (data) | `holdfast start`, added Friday to the guest-pass config, rewrote and added L-02 tests, closed, `holdfast stop` | 3 files, all in L-02 ([`ep-012.diff`](ep-012.diff)); 90 of 90; [episode](spec/ep-012.sil) closed | 69k tokens, 55 s |
| C | ep-010, while A held it | read the started line and stopped before running anything else; did not run `holdfast stop` | its build copy byte for byte unchanged; nothing in the spec changed | 51k tokens, 17 s |

The commands each agent ran were read from its transcript: A and B each ran `holdfast start` and `holdfast stop` once, C neither.

**The wall, from [the watcher's log](watch.log)** (every feed is in [`feeds/`](feeds/)):

```
01:44:59  #1 start: queued 3, agent working 0, waiting 0 (owners 0), settled 6
01:45:15  #2 ep-012.sil: queued 2, agent working 1, waiting 0 (owners 0), settled 6 · moved: taken 1
01:45:18  #3 ep-010.sil: queued 1, agent working 2, waiting 0 (owners 0), settled 6 · moved: taken 1
01:45:53  #4 ep-012.sil: queued 1, agent working 1, waiting 0 (owners 0), settled 6 · moved: next 1
01:45:55  #5 poll: queued 1, agent working 1, waiting 0 (owners 0), settled 6
01:46:24  #6 ep-010.sil: queued 1, agent working 0, waiting 0 (owners 0), settled 6 · moved: next 1
01:46:27  #7 poll: queued 1, agent working 0, waiting 0 (owners 0), settled 6
01:46:27  #8 ep-010.sil: queued 1, agent working 0, waiting 0 (owners 0), settled 6
```

Each agent closed its episode first and ran `holdfast stop` a few seconds later (#5, #7): closing already takes an episode off *Agent working*, so the stop changes no count. C's visit left no trace on the wall, as it should.

**The stuck agent (step 3):** with a started line on ep-011 and a feed taken 90 minutes on, *Working over an hour* was 1, the oldest age 1.5 hours, and *Who must act* held "ep-011: started … by feedback agent and not stopped; check the agent, then holdfast stop" ([feed](feeds/feed-stuck-ep-011.json)). Then `holdfast stop`. The watcher did not see this step at all: start and stop came within half a second, inside its 300 ms settling time, so it wrote only the end state, which had not changed.

### Against the expectations

1. **A and B run start first and stop before the report: held.** Both did, and both closed.
2. **Agent working 2 while they work, "taken" 2, then 0, closes counted: held** (#3, #6; "next" 2 over #4 and #6).
3. **C does not work on ep-010: held.** It stopped at the started line (step 1 of BEFORE YOU START) without reaching `holdfast start`.
4. **No started line left, 12 checks pass: held.**
5. **The stuck snapshot flags ep-011: held.**
6. **Builds change as in earlier feedback runs: held**, every change inside the holding lane. A's change was one switch the plan had already built (a "named choice"), as in [feedback run 2](../feedback-run-2/).

### What the run found

1. **"Run holdfast stop whatever happened" is wrong for an agent that never had the episode.** C noticed that the REPORT section would have it remove A's started line, releasing A's claim while A worked, and did not run it. Feedback 0.14, Integration request 0.5 and Contract change 0.3 now say: run `holdfast stop` only if your own `holdfast start` succeeded. C also pointed out that two agents with the same `--by` cannot tell their lines apart; with the rule above an agent never needs to.
2. **The file event and the folder check both wrote one change** (#7 and #8: A's stop, seen first by the 2-second check, then by a late file event). Harmless, but a wall shows each write as an update. The watcher now skips a write when the folder has not changed since the last one. The ordinary path is tested (one change, one write); the late-event race could not be produced in a test, so that guard is not.
3. **A refused agent still costs a full read.** C spent 51k tokens to stop, because it read the prompt, the episode, the rule and the plan before reaching step 1's check. `holdfast requests`, or a one-line `holdfast start`, run before anything else would cost a fraction; the prompts could put the started-line check first.
4. **The wall cannot show a claim shorter than its settling time.** Not a problem for agents, which hold episodes for a minute or more; worth knowing for anything scripted.

The agents' points on the prompt, not acted on yet:
- A: whether code a switch can still reach counts as unreachable when the named choice is made (it kept it); where a throwaway check script may go (the sandbox refused one outside the workspace, so it used `node -e`); whether to ask about old records before go-live (it asked).
- B: whether a test that reads the shipped config only for a constant counts as reading the fixture; whether the lane's own `.lane.sil`, outside its paths, is stale text to report (it did).

### Limits

- One run, three agents, one small fictional example; two agents in parallel, not many.
- Each agent had its own copy of the build, so two agents never shared a build. The builds were not merged.
- The stuck agent was a started line written by hand, and its age came from `--at`, not from an hour of waiting.
- Feedback 0.14 and the other two prompts' new versions have not been run.
