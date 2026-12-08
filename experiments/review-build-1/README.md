# Review build 1

**Date:** 2026-12-08 · **Builds:** [lane build 2](../lane-build-2/) (parallel) and [serial baseline 1](../serial-baseline-1/) (serial) · **Result:** review pages whose every value comes from a built app; they disagree with the hand-written example in three places, and the hand-written example is wrong in two of them

## Question

Until now `holdfast review` rendered a hand-written data file ([`spec/examples/data/membership.account.json`](../../spec/examples/data/membership.account.json)): a person typed every value on the review page. In the method, the values come from the running system. What does the review page show when they do?

## Setup

One exporter per build ([`export-parallel.ts`](export-parallel.ts), [`export-serial.ts`](export-serial.ts)) seeds the hand-written file's fictional member, Jordan Reyes, into a fresh temporary folder through the build's own operations: member since 14 March 2025 on Flex Monthly, a freeze from 6 to 27 July 2026, a 6:00 pm Spin class on 2 December cancelled at 3:05 pm, no guest visits, a 5-pack bought on 2 November with two sessions used. Then it asks the build's own lane and contract functions for every value on the screen, writes a data file, and `holdfast review` renders it. Today is the review data's date, 7 December 2026.

The exporters may format a build's numbers for display ([`display.ts`](display.ts) only rewrites strings) but compute nothing: no fee, discount, total, date or decision. Where a build ships no value (the parallel build's base fee), the exporter supplies a demo value and the row says so. The freeze is requested through each build's own check, not stored around it. Neither build was changed.

## Result

Pages: [`review-parallel.html`](review-parallel.html) and [`review-serial.html`](review-serial.html). Data: [`data/`](data/). The full comparison with file and line for each difference is in [COMPARISON.md](COMPARISON.md).

| Row | Hand-written | Parallel build | Serial build |
|---|---|---|---|
| Monthly fee (R-04) | $54.00 | $54.00 | **$53.10** |
| Late-cancellation fees (R-12) | $10.00 | **$0.00** | $10.00 |
| Guest passes left (R-07) | 2 of 2 | 2 of 2 | 2 of 2 |
| Freeze weeks available (R-09) | 0 of 3 left | **3 of 3 left** | **3 of 3 left** |
| Training sessions (R-15) | 3, expire 31 Jan 2027 | same | same |

## What it shows

- **The hand-written example was wrong, twice.** "Froze 3 weeks, 6–27 July" is 22 days if the end date is a frozen day, and both builds read it that way, so both refused the freeze: one day over the allowance. The example meant the 27th as the day the member came back. Nothing in the rules or the plan says whether a date range includes its last day. And "member 21 months" is 20 on 7 December; the member reaches 21 on the 14th. Neither error was visible in the hand-written page, because a hand-written page shows what its author believes.
- **The parallel build's $0.00 late fee is the review-date problem made visible.** Its R-12 rows start on 18 December, the go-live date, so a cancellation on 2 December is not charged. A business reviewer looking at this page sees a $10 rule producing $0 and asks why. That is the question Build Planner 0.8 now has the plan answer before building.
- **The serial build's $53.10 is its invented base fee ($59.00, marked as assumed in its data) showing through.** On a review page that is the right outcome: the assumed value is visible and can be answered.
- **Exporting was harder for the parallel build**: no single "this member's monthly fee" call, class times with an offset where its guest lane refuses offsets, a store path relative to the working folder. Each is a seam a person or an agent writing a review exporter has to find.

A review build earns its place by putting assumptions next to the code that runs on them. Here the first assumptions it exposed were in the method's own worked example.

## Run it

From the repository root:

```
node experiments/review-build-1/export-parallel.ts
node experiments/review-build-1/export-serial.ts
node bin/holdfast.js review spec/examples --data experiments/review-build-1/data/parallel.json --out experiments/review-build-1/review-parallel.html
node bin/holdfast.js review spec/examples --data experiments/review-build-1/data/serial.json --out experiments/review-build-1/review-serial.html
```

Needs Node 22.18 or later. No install step. The exporters write only to temporary folders and to `data/`.
