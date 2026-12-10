# Wall feed 1

**Date:** 2026-12-10 · **Tool:** `holdfast wall` · **Wall:** [WALL Pattern](https://github.com/semanticintent/wall-pattern) 1.0 format, its renderer unchanged · **Result:** three snapshots of [owners route 1](../owners-route-1/) on one wall: the owners' step lights up while the question waits for them, goes calm when they answer, and the wall works out what changed on its own; under `--watch`, the arrows count moves and an agent at work shows as one

## Question

`holdfast requests` and `holdfast check` say where things stand when someone runs them. A wall says it without being asked: grey where work flows, colour only where a person must act. Can a Holdfast spec folder feed a WALL Pattern wall with no change to either, and does the wall read correctly across a real run?

## Setup

`holdfast wall <dir>` writes two files. [`wall.config.json`](wall.config.json) is the wall's fixed shape: six steps (Assumed, Shown, Settled, Queued, Agent working, Waiting on someone) and the connectors between them. Each `wall.feed.json` is what is true at one moment: rules by status, open episodes queued, taken by an agent or blocked, by who must act, failing checks, and the age of the oldest item at each step. Each blocked episode still waiting is an exception, with its question. The feed carries no deltas; the wall compares snapshots itself.

Three snapshots of owners route 1, each a full spec folder in [`snapshots/`](snapshots/):

| Snapshot | The spec folder | Built from |
|---|---|---|
| [1-blocked](snapshots/1-blocked/) | after step 1: ep-013 blocked `to: owners`, waiting | settled-rule run 1's end state, with ep-013 as the step 1 agent left it ([recorded](../owners-route-1/spec/ep-013.after-step1.sil)) |
| [2-answered](snapshots/2-answered/) | after step 3: the owner has answered on v9, R-13 is version 2, ep-014 is open, ep-013 waits for it | snapshot 1 plus v9, then `holdfast answer --write` with the run's [scripted answers](../owners-route-1/answers-v9.json). The four files it wrote are byte for byte the ones the run recorded |
| [3-closed](snapshots/3-closed/) | after step 6: ep-013 and ep-014 closed | the run's final spec folder |

The times passed to `--at` are the spec's own fictional clock: 17:00 on the day ep-013 was blocked, then 10:00 and 16:00 on the day of v9. Each feed is reproducible:

```
holdfast wall experiments/wall-feed-1/snapshots/1-blocked --at 2026-12-10T17:00:00-05:00 --sequence 1
```

The screenshots come from WALL Pattern's own `index.html`, given the config and a feed URL that served the three snapshots in turn, so the wall saw them as three live updates.

## Result

**1. The question is waiting for the owners.** One step is lit: *Waiting on someone*, red, because one episode waits on the owners. The connector into it stalls. Under *Who must act*, the owners' card holds ep-013 with the question for the studio manager. The three episodes under *Queued* are loop 1's answers to R-04, R-07 and R-15, still open in this run's folder; nothing blocks them, so they stay grey.

![The Holdfast wall after step 1: Waiting on someone lit red, one exception for the owners](wall-1-blocked.png)

**2. The owner has answered.** Everything is calm. *Waiting* fell by one and *On the owners* by one, both in blue, the better direction. *Queued* rose by two, in orange: ep-014 opened, and ep-013 came back from the owners. *Handed back* rose by one: ep-013 waits for ep-014 to close, then goes back to a feedback agent. *What changed* lists the owners' exception as resolved. None of these changes is in the feed; the wall worked them out from two snapshots.

![The wall after step 3: all calm, with the changes listed](wall-2-answered.png)

**3. Both episodes closed.** *Queued* fell by two and *Handed back* by one. All six rules are settled, and nothing waits on anyone.

![The wall after step 6: all calm, two fewer open episodes](wall-3-closed.png)

## Watching, with flows and agents at work

*Added the same day.* `holdfast wall --watch --out <folder>` keeps the feed current while agents work: it rewrites it whenever a `.sil` file changes (a file event, with a check of the folder every 2 seconds in case an event is missed) and every hour for the ages. Because it runs all the time, it can hold the previous snapshot in memory and count what moved along each arrow: since the last write, and since local midnight. Nothing is written to disk but the feed.

Each agent now runs `holdfast start` when it takes an episode and `holdfast stop` when it stops (Feedback 0.13, Integration request 0.4, Contract change 0.2). The started line puts the episode under *Agent working*, and one held for over an hour is flagged under *Who must act* as an agent that may be stuck.

The replay below copies the run's files into a watched folder in order. The run itself predates `holdfast start`, so the two `start` calls (before steps 5 and 6) were added by hand, where its agents would have made them; the files after each step are the recorded ones.

```
#1 start: queued 3, agent working 0, waiting 1 (owners 1), settled 6
#2 v9.review.sil: queued 5, agent working 0, waiting 0 (owners 0), settled 6 · moved: opened 1, handled 1
#3 ep-014.sil: queued 4, agent working 1, waiting 0 (owners 0), settled 6 · moved: taken 1
#4 poll: queued 4, agent working 0, waiting 0 (owners 0), settled 6 · moved: next 1
#5 ep-013.sil: queued 3, agent working 1, waiting 0 (owners 0), settled 6 · moved: taken 1
#6 v9.review.sil: queued 3, agent working 0, waiting 0 (owners 0), settled 6 · moved: next 1
```

Write #4 came from the folder check, not a file event: the event was missed, which is why the check is there.

While the step 5 agent works on ep-014, the wall shows it under *Agent working*, with "taken +1" on the arrow into it:

![The wall while an agent works on ep-014](wall-4-agent-working.png)

At the end, the arrows carry the day's counts ("taken 2") and *What changed* lists each close:

![The wall after step 6 under --watch: arrows with counts](wall-5-watching.png)

Two things the screenshots show about WALL Pattern itself, in the row layout with six steps: the two return loops' labels run into each other, and the lower loop's caption and count sit under the *Who must act* panel, so the counts on *closed → next review* are hidden; *What changed* still lists them.

## Open it yourself

On the [hosted WALL demo](https://semanticintent.github.io/wall-pattern/), drop `wall.config.json` and `feed-1-blocked.json` on the page, then `feed-2-answered.json`, then `feed-3-closed.json`. Nothing is uploaded. Or open one snapshot directly:
[1](https://semanticintent.github.io/wall-pattern/#config=https://raw.githubusercontent.com/semanticintent/holdfast/main/experiments/wall-feed-1/wall.config.json&feed=https://raw.githubusercontent.com/semanticintent/holdfast/main/experiments/wall-feed-1/feed-1-blocked.json&layout=row) ·
[2](https://semanticintent.github.io/wall-pattern/#config=https://raw.githubusercontent.com/semanticintent/holdfast/main/experiments/wall-feed-1/wall.config.json&feed=https://raw.githubusercontent.com/semanticintent/holdfast/main/experiments/wall-feed-1/feed-2-answered.json&layout=row) ·
[3](https://semanticintent.github.io/wall-pattern/#config=https://raw.githubusercontent.com/semanticintent/holdfast/main/experiments/wall-feed-1/wall.config.json&feed=https://raw.githubusercontent.com/semanticintent/holdfast/main/experiments/wall-feed-1/feed-3-closed.json&layout=row)
(a single snapshot shows the state, not the changes).

## What it shows

**The two formats fit without changing either.** Holdfast's model already held every number the wall needed for the first three snapshots; the feed is a reading of the spec folder. Showing agents at work took one new line, `started:`, written and removed by two commands. The wall needed no Holdfast-specific code.

**The wall answers a different question from the commands.** `holdfast requests` lists what is blocked. The wall shows it in its place in the process, next to what is calm, and says what changed since the last look.

## Limits

- Three snapshots of one run of one fictional example, not a wall watched over days.
- The three snapshots were taken by hand, then replayed through `--watch`, with the `start` calls added by hand. No wall has yet watched a real agent run as it happened, and no agent has yet run `holdfast start` and `holdfast stop` from its prompt.
- A single snapshot cannot count moves, so `holdfast wall` alone shows captions only on the arrows. `--watch` counts them, but only while it runs: restart it and the day's totals start again. Counting from dated records in the spec instead would survive a restart; the spec does not yet date when an episode was blocked or closed.
- "Go live as guessed within 7 days" counts pending rules once the latest review's go-live date is a week away. In this run every rule was settled, so it stayed at 0.
- The wall shows one spec folder. A wall across several projects, with Holdfast as one feed among others, is not built.
