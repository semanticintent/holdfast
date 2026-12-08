# Build Planner run 2

**Date:** 2026-12-08 · **Prompt:** [Build Planner](../../prompts/BUILD-PLANNER.md) version 0.2 · **Result:** valid plan, passed all 12 checks on the first checker run

## Question

Do the version 0.2 fixes, made after [run 1](../planner-run-1/), remove the problems run 1 found?

## Setup

The same as run 1, so the two runs compare: a fresh agent, given only the prompt and the fitness-club spec files without the hand-written plan, told to run `holdfast check` and report every unclear point. It was not told what run 1 found. Two inputs differed: the prompt was version 0.2, and episode `ep-007` had its mistaken lane reference fixed.

## Result

The plan in [`plan/`](plan/) passes all 12 checks on the first run:

```
Build order: contract pass (C-01, C-02, C-03, C-04, C-05) → wave 1: L-01, L-02, L-03, L-04 → integration
```

## Compared with run 1 and the hand-written plan

| | Hand-written | Run 1 (0.1) | Run 2 (0.2) |
|---|---|---|---|
| Checker runs to pass | – | 2 | **1** |
| Lanes | 5, by behaviour, screen as its own lane | 3, by rule owner | 4, by behaviour, each lane adds its own rows to the shared screen |
| Contracts | 4 | 4 | 5 |
| Where R-09 (locked) lives | member-data contract | member-data contract | its own freeze-allowance contract |
| Guest passes (R-07) | own lane | merged into billing (same owner) | own lane |
| Contract refers to lane code | no | **yes** (screen registry) | no |
| Integration owns files | yes (`src/app/`) | – (field did not exist) | yes, 6 paths |
| Lane-to-lane waits | 0 | 0 | 0 |

## Did the run 1 problems go away?

Yes, for every one the plan files can show:

- **No contract refers to lane code.** The file that lists each lane's screen rows is now owned by the integration pass.
- **It cut by behaviour.** Guest passes got their own lane, though they share an owner with the loyalty discount. The prompt now says not to merge unrelated behaviour just because one person owns the rules.
- **`depends-on` was left empty,** not written as `none`.
- **Rule-table and config rules** are placed in the lane that reads them, with their values in separate files.
- **Medium-likelihood rules** are listed as volatile, and the summary includes the integration paths and the assumption register.

The change in the cut is partly the prompt steering: version 0.2 says "cut by behaviour first", and run 2 did. Run 2 agreeing with the hand-written plan is not independent evidence that this cut is better.

## What it found in version 0.2

Fifteen points. The ones worth fixing in version 0.3:

1. **Business logic in integration.** It gave `src/billing/monthly-charge.ts`, which assembles the member's charge, to the integration pass, because it combines several lanes' output. That is business logic, not wiring. The prompt needs a place for it: a lane that consumes the other lanes' charge lines through a contract.
2. **Several lanes sharing one screen.** This is the common case, and the prompt doesn't cover it. Run 2 split the screen into per-lane sections behind a contract and gave the page that composes them to integration. That works, and the prompt should say so.
3. **Who shows a value computed by a contract** (the freeze weeks left) was not said, so it was an arbitrary choice.
4. **Whether the planner may move a rule away from its `lives` field.** R-15 is high-likelihood but `lives: lane`. The prompt should say: follow `lives`, and flag it if the placement looks wrong.
5. **The one-lane guide is ambiguous** at exactly five rules, and the summary has no field for the reason a cut was chosen.
6. **Review-only screen elements** (the review banner, questions and so on) come from `holdfast review`. The prompt should say they are not planned.
7. **Smaller points:** file naming (`C-01.contract.sil`), the separator length, the fact that the checker reads only the first word of a list item as the ID, where config and row files may sit, how to treat boundary adapters, and answers from someone other than a rule's owner (not the planner's job, but worth flagging, as it did).

One claim in its report was wrong: it said the checker counted 22 files when 21 existed. There were 12 input files and 10 output files, so 22 is correct.

## Files

[`plan/`](plan/) holds the agent's ten files, unchanged.
