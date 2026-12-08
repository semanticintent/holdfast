# Serial baseline 1

**Date:** 2026-12-08 · **Plan:** [planner run 6](../planner-run-6/) (Build Planner 0.7) · **Compared with:** [lane build 2](../lane-build-2/) · **Result:** on this small example the serial build was faster and cheaper; a blind review found the two builds equal on behaviour, with different defects

## Question

Holdfast claims that lanes cut this way let agents build faster without losing quality. [Lane build 2](../lane-build-2/) built run 6's plan in parallel. What does one agent building the same plan, one pass after another, give?

## Setup

- **Serial build.** One fresh agent, the same inputs, the same [stack note](../lane-build-2/STACK.md) and the same plan paths, with the same instructions per pass, did the contract pass, then L-01 to L-04 one after another, then the integration pass, in one working copy. It is in [`app/`](app/).
- **Blind review.** Both trees were exported without git history and named A and B at random. A fresh review agent got the rules, the plan and both trees, was told not to guess how either was made, and checked every rule example and every lane check with its own probes, not the builds' tests. Then it listed defects by severity, checked conformance to the plan, listed invented business values and gave a verdict. The key was opened only afterwards: **A was the parallel build, B the serial one.** Its probes are in [`probes/`](probes/), pointed at the two builds.

The blinding was imperfect: the test counts differ, and a few comments mention other lanes.

## Speed and cost

| | Serial | Parallel (lane build 2) |
|---|---|---|
| Wall-clock | **12.1 min** | about 15 min on the critical path (contract pass 4.1, slowest lane 8.0, integration 2.9), plus handover between passes |
| Agent time, summed | 12.1 min | 26.6 min |
| Tokens | about 147k | about 513k (3.5×) |
| Files, tests | 71, 84 | 90, 138 |
| Contract change requests | 0 | 0 |
| Writes outside the plan's paths | 0 | 0 |

On this example the parallel build was slower and cost three and a half times as much. The lanes are small, so each lane agent's reading (the plan, the contracts, their READMEs) costs about as much as its building; the slowest lane (8 minutes) set the pace; and the contract and integration passes were about half the critical path, against the plan's estimate of 25%. The planner's own guidance covers this case ("when not to cut"): the work was too small for the cut to pay.

## Quality (blind review)

| | A (parallel) | B (serial) |
|---|---|---|
| Rule examples and lane checks (33) | 33 pass | 33 pass |
| High defects | 1 | 1 (the same) |
| Medium defects | 4 | 5 |
| Low defects | 4 | 6 |
| Business values invented | none; plan fees left empty, day-pass price left to the desk | Flex Monthly $59, a whole invented plan at $45, a $15 day pass (marked as assumed in the data files, not on screen) |
| Integration wiring only | yes | no: demo data, including an invented plan name, sits in `main.ts` |
| Reviewer's verdict for a review build | | **B, narrowly** |

**Shared by both builds**, so from the plan and the rules, not from how the work was split:
- **High: a late fee recorded after the month's charge has run is never charged.** The month answers "already charged", and the next month takes only its own fees. Confirmed by a probe in each build. The plan asked "monthly or immediately?" but not what happens to a fee that arrives after the month is closed.
- **Viewing the account screen records late fees.** Both builds work out and record a fee in one step, and the screen calls it.
- **A missing fee or rule row crashes the monthly charge** instead of recording a failure.

**Only the parallel build:** the effective dates two lanes chose separately (R-04 from 1 December, R-12 from 18 December) mean the review data shows no late fees, and earlier billing months crash. With plan fees left empty, no monthly fee shows either. Correct about what no rule gives, but a review build that cannot show R-04 and R-12 cannot be reacted to.

**Only the serial build:** no "not due yet" check (it will charge a month in the future), a "fees charged" list that shows uncharged fees after a charge, an empty Classes stand-in wired by default that makes late fees silently zero, more crash paths on bad input, and the invented values above.

## What it means

- **Speed.** Not shown. On a small spec, one agent is faster and much cheaper. The claim needs a spec large enough that the lanes are longer than the reading, and a serial share well under half. That is an experiment still to run.
- **Quality.** Equal on behaviour. The parallel build stayed closer to the rules (no invented values, integration only wiring) and had fewer defects; the serial build was more usable as a review build because one author made the cross-lane choices consistently, and filled gaps with assumptions. The parallel build's worst problems are the cross-lane decisions lane build 2 already listed for the next planner version.
- **The shared defects matter most.** The one high defect is in both builds, so splitting the work neither caused it nor prevented it. It is a question the plan did not ask, which is where the method says the work should go.

## Run it

```
cd app && npm test                  # the serial build: 84 tests
cd probes && node probe-a.ts        # the reviewer's probes against the parallel build
cd probes && node probe-b.ts        # and against the serial build
```

Needs Node 22.18 or later. No install step.
