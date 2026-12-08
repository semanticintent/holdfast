# Holdfast

**Reaction-Driven Delivery. Spec as a living contract.**

> Status: early (December 2026). The spec format, its checks and the review-page generator run on one fictional example. Nothing has been used with real business users, and no speed or quality claim has been measured.

---

## What Holdfast is after

A formal, AI-assisted way to deliver software: build a working system from incomplete requirements plus clearly labelled assumptions, let the business shape it by reacting to that running system, and take in changes quickly without breaking what the business has already confirmed.

## Why

Two observations:

1. **Business people are poor at stating rules in advance and good at reacting to something they can use.** So the requirements conversation should happen on working software, not on documents.
2. **Lean's "last responsible moment"** (don't commit until you must), applied to architecture. Uncertain rules go where they are cheap to change; only confirmed ones go into the foundations.

And one enabling fact: AI agents have cut the cost of one iteration from a sprint to hours. Working this way used to be too expensive, which is why delivery relied on documents and sign-off meetings.

## The name

A kelp's holdfast is the small anchor that grips the rock, so the rest of the plant can move freely with the current. In Holdfast, only the confirmed contracts are fixed; everything else moves with business feedback.

## The loop

```
        ┌─────────────── living contract (2) ───────────────┐
        │   rules · status · owner · change-likelihood      │
        └───────────────────────────────────────────────────┘
               ▲ read/write        ▲ read/write        ▲
   (1) PLAN ──────► (3) BUILD ──────► (4) REVIEW BUILD ─── business
        ▲            parallel lanes     why · Yes/No/?        │
        └──────────── (5) FEEDBACK LOOP ◄─────────────────────┘
              episode → rebuild affected parts → tests
```

Agents do the work in 1, 3 and 5. Part 2 is the memory they share. Part 4 is where people come in, at their own pace.

1. **Plan.** Each planning stage writes a fixed-format, version-controlled file. A program checks each gate before a person does, so people review only the judgment calls. Open questions are an output, not a footnote.
2. **Living contract.** Every business rule carries a status (assumed → shown → confirmed → locked), a business owner, and a rating for how likely it is to change. That rating decides where the rule lives in the design: uncertain rules in replaceable places (rule tables, configuration, one lane's own code), confirmed concepts in the shared contracts.
3. **Build.** A Build Planner turns specs into locked contracts, separate lanes with one owner each, a dependency graph, and checks per lane, so agents build in parallel without colliding. Speed comes from splitting the work; quality comes from checks written during planning.
4. **Review build.** Real data, not live, with a banner on every page. Any calculated result can explain which rule produced it. Questions are asked about real records, answered **Yes / No / Don't understand**. No answer is not approval: unconfirmed assumptions get an explicit, dated decision before go-live.
5. **Feedback loop.** An answer becomes an episode, only the affected parts are rebuilt, the accumulated acceptance tests protect what was already confirmed, and the next version says what changed and why.

## Try it

Needs Node 20 or later.

```
npm install
npm run check    # the seven spec checks on the worked example
npm run demo     # writes demo/review.html and demo/production.html
npm test
```

`holdfast check <dir>` runs the checks on any folder of `.sil` files. `holdfast review <dir> --data <file.json>` generates the review page for one screen; add `--production` to leave out everything the screen marks review-only. The generator refuses to run while any check fails.

The pages in [`demo/`](demo/) are generated from [`spec/examples/`](spec/examples/). The hand-drawn original they were built from is in [`mockups/`](mockups/review-page.html).

## How it differs

- **A big prompt treats the spec as a wish.** The model resolves ambiguity invisibly.
- **Staged spec-driven tools treat the spec as a set of instructions.** It is assumed right before building starts.
- **Holdfast treats the spec as a living contract.** People resolve the ambiguity, every guess is labelled, and requirements settle *through* the running system rather than before it.

## Related work

- **Project Phoenix:** the legacy entry point into the loop. It extracts intent from an existing system into specs, with confidence, gaps, episodes and per-spec certification.
- **Agentic Traffic Control** ([10.5281/zenodo.20533774](https://doi.org/10.5281/zenodo.20533774)): the build layer. Lanes, junctions and audit for parallel agents.
- **Governance-Driven Design:** specs as governed artifacts.

## Next steps

1. ~~Draw a mock review page with synthetic data.~~ Done: [mockups/review-page.html](mockups/review-page.html).
2. ~~Extend the spec format.~~ Draft 0.1: [spec/](spec/README.md), with a worked example.
3. ~~Ship the checks as a tool and generate the review page from the spec files.~~ Done: `holdfast check` and `holdfast review`.
4. Write the Build Planner prompt.
5. First experiment: the same specs built one pass after another versus in parallel lanes, measured on wall-clock time, defects after integration, rework and review time.
