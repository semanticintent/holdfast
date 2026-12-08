# Build Planner run 1

**Date:** 2026-12-08 · **Prompt:** [Build Planner](../../prompts/BUILD-PLANNER.md) version 0.1 · **Result:** valid plan, passed all 12 checks on the second checker run

## Question

Does the Build Planner prompt lead an agent that has never seen a plan to one that passes `holdfast check`?

## Setup

- A fresh agent, with no context from the session that wrote the prompt.
- It was given only the prompt and the fitness-club spec files from [`spec/examples/`](../../spec/examples/), without the hand-written plan, contract and lane files, and without the spec format README (which quotes parts of that plan).
- No architecture and no codebase: it was told to assume an ordinary web application with `src/` and `test/`.
- It was told to run `holdfast check`, fix failures, count the runs, and report every place the prompt was unclear.
- Input difference from today's example: episode `ep-007` then said the guest-pass check was "in the classes lane". That wording was a mistake in the example, and it was fixed after this run.

## Result

The plan in [`plan/`](plan/) passes all 12 checks:

```
Build order: contract pass (C-01, C-02, C-03, C-04) → wave 1: L-01, L-02, L-03 → integration
```

- **Run 1** failed check 10 three times: the agent wrote `depends-on:  none`, and the checker read "none" as a lane ID.
- **Run 2** passed after it left the field empty.

## How its cut differs from the hand-written plan

| | Hand-written plan | Run 1 |
|---|---|---|
| Lanes | 5, by business behaviour: billing, classes, guests, training, account screen | 3, by rule owner: membership manager (R-04, R-07), studio manager (R-12), training lead (R-15) |
| R-09 (locked) | in the member-data contract | in the member-data contract |
| Volatile rules | one lane each | grouped by owner; R-04's open question answered by a rule-table row |
| Lane-to-lane waits | none | none |

Both plans are valid. They are different cuts, which shows that the checks verify a cut is **valid**, not that it is **good**. Run 1's grouping by owner followed the prompt's step 4, but it bundled guest passes into billing.

## What it found in the prompt

Thirteen points, all addressed in version 0.2:

1. Nothing said what to write when a lane waits for nothing (it wrote `none`).
2. How owned paths match (file, folder, prefix) was not defined.
3. **No owner for integration files.** The agent gave the file that registers each lane's screen rows to a contract, so a frozen contract named lane code that did not exist yet. The checks could not see this. Version 0.2 lets the plan own integration files and forbids contracts from referring to lane code.
4. Whether a lane may display a value computed by a contract was not said.
5. A rule with `lives: rule-table` still needs a lane for the code that reads the table; the prompt did not say so.
6. Whether "medium" likelihood counts as volatile was not said.
7. Spec gaps had no place: only unsettled rules were mentioned.
8. Closed episodes naming lanes from an earlier plan: binding or not?
9. The plan ID format was not given.
10. Whether a contract may have no rules was not said.
11. "Do not add lanes to look parallel" and "group volatile rules by owner" pulled in different directions, with no guide for when to plan one lane.
12. The serial share had no unit.
13. The checker prints an assumption register that the summary format had no place for.

It also found the `ep-007` mistake in the example.

## Files

[`plan/`](plan/) holds the agent's eight files, unchanged.
