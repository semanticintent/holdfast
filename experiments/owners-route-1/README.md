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

**All six expectations held.** The conflict went from a feedback agent to the owner on the next review. The owner answered on the page, and three more agent runs got the build to a state both rules agree on: a cancellation at 6:10 pm for a 6:00 pm class costs $15 under R-12 v3 and R-13 v2. No person touched the build. About 258k agent tokens over four runs: 63k, 54k, 73k and 68k.

| Step | Expected | What happened |
|---|---|---|
| 1, agent | blocks ep-013 to owners, changes nothing | Blocked `to: owners` with `rules: R-12, R-13` and an `ask:` naming both fees and the 6:10 pm case. Build unchanged. It left a `trial-late-fees.ts.bak` outside `app/` from a trial it ran, see below. |
| 2, tools | v9 asks, page asks first | [`v9.review.sil`](spec/v9.review.sil) lists ep-013 under `asks:`. On [the page](v9-page.html), "Only you can answer this" and the question come before the rules, and R-12 and R-13 are both asked although both are confirmed. |
| 3, owner | R-13 v2, new episode, ep-013 handed back | R-13 became version 2 and ep-014 opened. ep-013 got `done: … owners answered in v9: R-12 Yes, R-13 Corrected → ep-014` and stayed open ([before](spec/ep-013.after-step1.sil), [after](spec/ep-013.after-step3.sil)). |
| 4, agent | stops, changes nothing | Stopped: ep-014, for R-13 on its keep-green list, was still open. Build and episode unchanged. |
| 5, agent | closes ep-014, R-12 tests untouched | Closed [ep-014](spec/ep-014.sil). One value changed, `R-13.json` 2000 → 1500. 3 R-13 tests changed, R-12 tests untouched, 88/88. [Diff](ep-014.diff). |
| 6, agent | closes ep-013, 6:10 pm → $15, R-13 tests unchanged | Closed [ep-013](spec/ep-013.sil). No rule row or code changed: after ep-014 the build already did what R-12 v3 says. 2 R-12 tests renamed, 1 added ("6:10 pm → $15"), R-13 tests unchanged, 89/89. [Diff](ep-013.diff). `holdfast requests`: no blocked episodes. |

### What the run found

1. **`holdfast requests` can't see an order.** After step 3 it lists ep-013 as HANDLED, but ep-013 can't move until ep-014 closes. Step 4's agent worked that out from the prompt. The tool should say "after ep-014" while the episode a `done:` line names is open.
2. **The same value now lives in two rows.** R-12.json and R-13.json both hold $15, and R-12 v3's "or after it has started" is charged from R-13's row. If the late fee changes, the after-start fee doesn't follow. Both agents raised this as an owner question, which is the right place: whether the two fees are one value is a business decision. Holdfast has no way to say "R-13's value is R-12's".
3. **An episode can close with no build change.** Step 6 changed only tests and notes, and the result's tier line has no word for that ("actual none").
4. **`next-review --date <episode date>` fails for an episode that comes back after a later review.** ep-013 is dated 2026-12-10, v9 2026-12-11, and the CLI rejects a date before the latest review. The agent used v9's date.
5. **COMING BACK doesn't say whether it covers the new episode.** The prompt's rule (stop while another episode for a keep-green rule is open) is written for the episode coming back. Step 5's agent asked whether it also applies to the episode the owner's answer opened. It went ahead because R-12's tests didn't conflict, which was right here.
6. **A trial left a backup file.** Step 1's agent copied a file aside to try the change and left the copy, because the brief said not to delete. The Feedback prompt should say to do trials in a copy of the workspace, or to say what to leave behind.
7. **Still not shown on the review.** The demo data has no cancellation after a class start, so the next review looks unchanged. Both agents named the record that would show it. Adding it belongs to the integration pass.
8. **Stale plan text.** L-03's lane checks still say "a no-show at the R-13 fee" and "exactly 4 hours before start" (6 hours since R-12 v2). Feedback agents report plan text as stale but don't change it.

### Files

- [`answers-v9.json`](answers-v9.json): the scripted owner answer, written before the run.
- [`spec/`](spec/): ep-013 at three stages, ep-014, v9, and R-12 and R-13 as they ended.
- [`v9-page.html`](v9-page.html): the review page the owner answered.
- [`ep-014.diff`](ep-014.diff), [`ep-013.diff`](ep-013.diff): what steps 5 and 6 changed in the build.
