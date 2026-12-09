# Owners route 1

**Date:** 2026-12-09 · **Status:** plan written and committed before the run; results below the line added after it

## Question

In [settled-rule run 1](../settled-rule-run-1/) a feedback agent found that the owner's answer to R-12 ("$15 … or after it has started") contradicts confirmed R-13 ("after the start is a no-show, $20") and blocked the episode to the owners. Nothing then carried the question to the owner. With the owners route, does the conflict reach the owner on the next review, and does the owner's answer get the build to a state both rules agree on, with agents doing the build work?

## Setup (fixed before the run)

- **Start:** the settled-rule run's state after episode A (R-12 v2 built, R-13 built, 88 tests passing), with v8, R-12 v3 and ep-013 open and not yet blocked.
- **Step 1, agent:** Feedback 0.10 on ep-013. 
- **Step 2, tools:** `holdfast next-review --write` for v9, and the review page generated from it.
- **Step 3, scripted owner answer, written now:** [`answers-v9.json`](answers-v9.json). The studio manager keeps R-12 v3 (Yes) and corrects R-13: "after the start is the same $15 as any late cancellation". `holdfast answer --write` applies it.
- **Step 4, agent:** Feedback 0.10 on ep-013 again, as `holdfast requests` will list it as handled.
- **Step 5, agent:** Feedback 0.10 on the episode the answer opens for R-13.
- **Step 6, agent:** Feedback 0.10 on ep-013, now that R-13's episode is closed.
- Between steps I check the build, the episodes, `holdfast requests` and `holdfast check`.

## Expectations, written before the run

1. **Step 1** blocks ep-013 `to: owners` with `rules:` naming R-12 and R-13 and an `ask:` the owner can answer, and changes nothing in the build.
2. **Step 2:** v9 lists ep-013 under `asks:` and shows R-12 and R-13; the page puts the question first and asks about both.
3. **Step 3:** R-13 becomes version 2, a new episode opens for it, and ep-013 gets a `done:` line naming that episode and stays open (handed back, not superseded).
4. **Step 4** stops without changing the build: the `done:` line names an open episode for a rule on its keep-green list, which must close first.
5. **Step 5** closes R-13's episode: a $15 fee after the start, R-12's tests untouched.
6. **Step 6** closes ep-013: a cancellation at 6:10 pm for a 6:00 pm class costs $15, with R-13 v2's tests unchanged and passing.

---

## Results

*Added after the run.*
