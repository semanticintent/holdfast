# Feedback run 4

**Date:** 2026-12-09 · **Prompt:** [Feedback](../../prompts/FEEDBACK.md) version 0.5 · **Build:** a fresh copy of the serial build ([serial baseline 1](../serial-baseline-1/)) · **Result:** the dating fix held, and it showed that loop 1's serial close passed only because of the old dating mistake: the agent stopped, build unchanged, episode left open

## Question

In [feedback loop 1](../feedback-loop-1/) the same R-12 answer gave the two builds different charges before go-live. The serial build's agent kept the old $10 / 4-hour rows, which it judged to have taken effect because they were dated 1 January, and added the new ones from the episode's date. Prompt 0.5 says a row has taken effect only once the build is live. Run again on the serial build with 0.5, does the agent replace the old rows, as the parallel build's agent did?

## Setup

The same starting point as loop 1's first serial episode: the serial build as built (84 tests passing), loop 1's spec folder with ep-009 to ep-012 open and no v8, all 12 checks passing. Same brief, same episode (R-12 Corrected: $15, 6 hours), one fresh agent. Only the prompt version differs.

## Result

Checked afterwards, including a separate probe of the row change on a copy of the build:

| | |
|---|---|
| Dating | the old rows are to be **replaced**, keeping their date: the episode (9 Dec) is before go-live (18 Dec), so they never charged anyone. No production-date question. This matches the parallel build's loop-1 agent |
| The build | unchanged, byte for byte |
| Tests | 84 of 84 before and after; with the new rows alone, L-03's own tests and two integration tests fail |
| Episode | open, with a `blocked:` block ([`spec/ep-009.sil`](spec/ep-009.sil)): two tests outside the lane encode the old fee, a request to the integration pass, and the lane work left for when it comes back |
| Review data | reported without being asked: the demo cancellation would show $15, but no demo cancellation is between 4 and 6 hours before its class, which is the case that would show the wider window |
| Cost | about 70k tokens, 11 tool calls, under a minute |

## What it found

**A rule value written into integration tests.** Two end-to-end tests in `tests/e2e/account.test.ts`, owned by the plan's integration pass, assert the demo late-cancellation fee as fixed values: `$10.00`, `1000` cents, a total of `5310 + 1000` and "Charged $63.10". The demo cancellation is late under both versions, so those tests check the same thing either way; only the amount is version 1's. They are not on the keep-green list and not in the lane, so the agent could not change them and had no blocked reason that fits. It undid its probe, asked the integration pass to change the amounts or read the fee from `data/rules/R-12.json`, and stopped.

**Loop 1's serial close was green by accident.** By starting the new rows on 9 December, loop 1's agent left the demo cancellation (3 December) under version 1, so the integration tests kept passing, and the review build kept showing $10. The dating mistake hid a placement leak: a data-tier change that cannot be finished inside its lane. The parallel build did not hit it because its demo cancellation fell before its rows' go-live date and its integration tests did not assert a fee.

The agent's points on the prompt:
- Nothing covers a test outside scope, not on the keep-green list, that encodes the old value; none of the blocked reasons fits.
- TESTS rule 7 (change data that was right only under the old version) and rule 2 (do not edit tests outside scope) do not say which wins for an integration test.
- It is not said whether to make the change and then block, or block before changing anything; it followed the keep-green "undo it" rule.

## What follows

- **Build Planner:** integration and end-to-end tests read rule values from the rule table or config, never as literals, so a data-tier change stays in its lane.
- **Feedback prompt 0.6:** "a test outside scope encodes the old value" as its own blocked reason, sent to the integration pass like a contract request, with the episode resumed once those tests are changed; rule 2 wins over the rule on old test data (rule 7 in 0.5) outside scope; probe, undo, then block. Done in Feedback 0.6 and Build Planner 0.10.

## Limits

One episode, one build, one agent. The resumed half (after the integration tests change) is not run. Loop 1's other serial episodes were not rerun with 0.5.
