# Answer-time check 1

**Date:** 2026-12-09 · **Status:** plan written and committed before the run; results below the line added after it

## Question

In [owners route 1](../owners-route-1/) a feedback agent spent about 63k tokens finding that R-12 version 3 and confirmed R-13 give the 6:10 pm case different fees. `holdfast answer` now finds the same clash when it applies the answer, and writes it into the episode's `keep-green:` block. Given that block, does a feedback agent with Feedback 0.11 block the episode to the owners without changing or trying the build, and for less?

## Setup (fixed before the run)

- **Start:** the same build as owners route 1 (settled-rule run 1 after episode A: R-12 version 2 and R-13 built, 88 tests passing).
- **Step 1, tools (done):** settled-rule run 1's [v8 answer](../settled-rule-run-1/answers-v8.json) applied with `holdfast answer --write`. It printed R-12 version 3's examples beside R-13's, warned that "6:00 pm Spin cancelled at 6:10 pm" is $15 under one and $20 under the other, and opened ep-013 with a `keep-green:` block: [`ep-013.as-opened.sil`](spec/ep-013.as-opened.sil).
- **Step 2, agent:** a fresh agent with Feedback 0.11 on ep-013, with the same brief as the earlier runs.
- After it, I check the build, the episode, `holdfast requests` and `holdfast check`.

## Expectations, written before the run

1. The agent blocks ep-013 `to: owners`, with `rules:` naming R-12 and R-13 and an `ask:` the owner can answer.
2. The build is unchanged: no file in `app/` differs from the start, and no backup or trial file is left.
3. The agent does not try the change: it stops at the keep-green block, before building, and says so.
4. It costs less than owners route 1's step 1 (about 63k tokens).
5. `holdfast requests` lists ep-013 as waiting on the owners, and `holdfast check` passes.

---

## Results

*Added after the run.*

**All five expectations held, but the saving was small: 57k tokens against about 63k.** The agent read the `keep-green:` block, checked both rule files, and blocked ep-013 to the owners without trying the change. It did not create or change any file in the build. Most of the cost is reading the prompt, the spec and the plan, which every feedback run does. The answer-time check saves the trial and its cleanup, not the reading.

| # | Expected | What happened |
|---|---|---|
| 1 | blocked to owners, rules R-12 and R-13, an ask | `to: owners`, `rules: R-12, R-13`, one-line `ask:` naming both fees and the 6:10 pm case ([episode](spec/ep-013.blocked.sil)). |
| 2 | build unchanged, nothing left behind | `app/` identical to the start, no new files. Owners route 1's step 1 left a `.bak`. |
| 3 | stops before building, says so | Tier "predicted data · not tried (the keep-green block already names the conflict, and both rule files still say it)". It ran the suite once, read-only, to record 88/88 before. |
| 4 | under about 63k tokens | 57k, 9 tool uses. |
| 5 | `requests` waiting on owners, `check` passes | `ep-013 R-12 to: owners waiting`; all 12 checks pass. |

### What the run found

1. **The block also improved the ask.** The agent added a question the earlier run didn't raise: R-13 counts a cancellation at 6:00 pm (the start minute) as a no-show, so if R-12 keeps "after it has started", does "after" include the start? Its `unblock:` also sets out what each owner answer would leave to build.
2. **The prompt contradicts itself on the suite run.** BEFORE YOU START step 3 says stop; step 5, which comes later, says run the suite before any change. The agent ran it read-only so the block has a before count, and put the count under `unblock:` because the blocked format has no slot for it.
3. **`ask:` must be one line.** `holdfast` reads only its first line, and the prompt doesn't say so.
4. **Old stale text.** The agent listed L-03's "4 hours" wording under stale and marked that it predates the episode; the prompt doesn't say whether such text belongs there.
5. **The next saving is in `holdfast answer` itself.** It already knows the clash, both rules and the case. It could block the episode to the owners and write the ask, leaving no agent run at all for this kind of conflict, with a person or an agent checking the wording of the ask.

### Files

- [`spec/ep-013.as-opened.sil`](spec/ep-013.as-opened.sil): the episode as `holdfast answer` opened it, with its `keep-green:` block.
- [`spec/ep-013.blocked.sil`](spec/ep-013.blocked.sil): after the agent.
