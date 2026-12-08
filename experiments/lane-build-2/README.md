# Lane build 2

**Date:** 2026-12-08 · **Plan:** [planner run 6](../planner-run-6/) (Build Planner 0.7) · **Result:** no contract change request, every lane used the store the plan gave it, no write outside ownership, no merge conflict, 138 tests pass

## Question

[Lane build 1](../lane-build-1/) built from a 0.5 plan and found four things the plan did not say. Build Planner 0.7 was written to say them, and [run 6](../planner-run-6/) did, on paper. Do the gaps stay closed when agents build from that plan?

## Setup

The same as lane build 1: the same [stack note](STACK.md), the same ownership checker ([`../lane-build-1/ownership.sh`](../lane-build-1/ownership.sh)), fresh agents, three passes, four lanes started together in separate copies of the frozen contracts. One change to the lane instructions: build 1 told lanes how to treat outside systems; build 2 told them nothing about adapters or stores, so that guidance had to come from the plan. Lanes were also asked to answer the plan's listed questions for their lane, and to report every decision the plan did not list.

## Result

| | Lane build 1 (plan 0.5) | Lane build 2 (plan 0.7) |
|---|---|---|
| Contract change requests | 1, plus a missing store | **0** |
| Writes outside ownership | 0 | 0 |
| Merge conflicts | 0 | 0 |
| Tests after integration | 128 | 138 |
| Stores | three lanes invented in-memory stores | every lane used the store the plan gave it |
| Adapters | interface only; the real one left to integration | each lane built a stand-in and a test naming it as one |
| Questions no rule answers | answered by builders, unlisted | every listed question answered, each choice in one place |
| Integration | wiring only | wiring only |
| Lane phase, wall-clock | about 4 min | about 8.5 min |

| Pass | Agent time | Files | Outside ownership | Tests |
|---|---|---|---|---|
| Contract pass | 4.1 min | 27 | 0 | 33 |
| L-01 membership | 8.0 min | 17 | 0 | 32 |
| L-02 guests | 2.6 min | 11 | 0 | 21 |
| L-03 classes | 6.7 min | 16 | 0 | 30 |
| L-04 training | 2.3 min | 9 | 0 | 17 |
| Integration | 2.9 min | 10 | 0 | 138 in all |

The lanes took twice as long as in build 1 because they did more of the real work: file stores, the plan's questions settled in code, stand-in adapters, and the contract's own test suites run against each lane's store and provider. Build 1's lanes were faster partly because they left those to integration or to nobody.

All tests write to temporary folders; none touches the shipped `data/` files.

## What the build found

The gaps from build 1 stayed closed. What is left is a different kind of gap: decisions that span lanes, and one flaw inside a lane.

- **When does a rule take effect?** L-01 dated R-04's rows from 1 December; L-03 dated R-12's from 18 December, the go-live date, so no cancellation before then is charged, including everything in the review build's data. No rule and no plan question asks when a rule starts to apply, so two lanes chose, differently.
- **What is "today"?** L-01 defaults to UTC, L-02 uses the club's local clock, L-04 takes a date from outside. Integration made them agree. On a past month's screen, L-01 shows freeze weeks for that month's year while L-04 judges pack expiry against today. A shared idea of time is something the plan should have put in a contract.
- **A name two lanes must agree on.** L-02's config names the plan that gets guest passes ("Flex Monthly"); L-01 owns plan names. If they differ, no member gets guest passes, and nothing fails.
- **Values no rule gives.** No rule gives the base monthly fee, so L-01 ships an empty fee file and integration's demo used an invented fee on a real plan name.
- **Viewing the page writes data.** L-03's section and its fee provider both call one function that records each late fee as it works it out. Opening the account page records fees. It cannot charge twice, but a read with a side effect is a design flaw inside one lane that no check, contract or reviewer of the plan would catch. Build 1's L-03 kept working out and recording apart. ([Serial baseline 1](../serial-baseline-1/) later found the same flaw in a serial build of the same plan, so it comes from the plan's provider design, not from splitting the work.)

The first four are questions the plan could ask: when each rule takes effect, one clock for the whole system, values shared between lanes, and values no rule gives. The last needs a person or a review agent reading the lane's code.

## Run it

```
cd app
npm test     # 138 tests: contracts, lanes, end-to-end
```

Needs Node 22.18 or later. No install step.

## Files

[`app/`](app/) is the built tree as committed after the integration pass, unchanged. Three commits made it: the contract pass, the merge of the four lanes, and the integration pass.
