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
