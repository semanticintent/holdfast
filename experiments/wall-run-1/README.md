# Wall run 1

**Date:** 2026-12-10 · **Status:** plan written and committed before the run; results below the line added after it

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

*To be added after the run.*
