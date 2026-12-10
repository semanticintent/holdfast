<img src="glyph/holdfast-teal.svg" width="56" alt="Holdfast glyph: a frond rising from a low grip on a rock line, with a dot at the fixed point">

# Holdfast

**Reaction-Driven Delivery. Spec as a living contract.**

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24972164.svg)](https://doi.org/10.5281/zenodo.24972164)

**Docs and a review page to try:** [holdfast.semanticintent.dev](https://holdfast.semanticintent.dev) · **New here?** [Concepts, and where they come from](CONCEPTS.md)

> Status: early (December 2026). The spec format, its checks and the review-page generator run on one fictional example. Nothing has been used with real business users, and no speed or quality claim has been measured.

---

## What Holdfast is after

A formal, AI-assisted way to deliver software: build a working system from incomplete requirements plus clearly labelled assumptions, let the business shape it by reacting to that running system, and take in changes quickly without breaking what the business has already confirmed.

## Why

Two observations:

1. **Rules are easier to recognise than to recall.** Asked to list the rules in advance, anyone ends up guessing; shown something they can use, they see at once what is wrong. So the requirements conversation should happen on working software, not on documents.
2. **Lean's "last responsible moment"** (don't commit until you must), applied to architecture. Uncertain rules go where they are cheap to change; only confirmed ones go into the foundations.

And one enabling fact: AI agents have cut the cost of one iteration from a sprint to hours. Working this way used to be too expensive, which is why delivery relied on documents and sign-off meetings.

## The name

A kelp's holdfast is the small anchor that grips the rock, so the rest of the plant can move freely with the current. In Holdfast, only the confirmed contracts are fixed; everything else moves with business feedback.

The glyph draws the same idea: a low grip on a rock line, one frond swaying above it, and a dot at the fixed point where they meet. It follows the semanticintent.ai glyph rules: 24-unit grid, 1.75 stroke, round caps and joins, lines only plus one solid dot, `currentColor`, readable at 16 px. [`glyph/holdfast.svg`](glyph/holdfast.svg) is the mark for pages; [`glyph/holdfast-teal.svg`](glyph/holdfast-teal.svg) is the teal version used here.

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

1. **Plan.** Each planning stage writes a fixed-format, version-controlled file. An [Intake](prompts/INTAKE.md) agent turns whatever requirements exist into rule files, marking which are decided and which are guesses. A program checks each gate before a person does, so people review only the judgment calls. Open questions are an output, not a footnote.
2. **Living contract.** Every business rule carries a status (assumed → shown → confirmed → locked), a business owner, and a rating for how likely it is to change. That rating decides where the rule lives in the design: uncertain rules in replaceable places (rule tables, configuration, one lane's own code), confirmed concepts in the shared contracts.
3. **Build.** A [Build Planner](prompts/BUILD-PLANNER.md) turns specs into locked contracts, separate lanes with one owner each, a dependency graph, and checks per lane, so agents build in parallel without colliding. Speed comes from splitting the work; quality comes from checks written during planning.
4. **Review build.** Real data, not live, with a banner on every page. Any calculated result can explain which rule produced it. Questions are asked about real records, answered **Yes / No / Don't understand**. No answer is not approval: unconfirmed assumptions get an explicit, dated decision before go-live.
5. **Feedback loop.** An answer becomes an episode, only the affected parts are rebuilt, the accumulated acceptance tests protect what was already confirmed, and the next version says what changed and why.

## Try it

Needs Node 20 or later.

```
npm install
npm run check    # the twelve checks on the worked example, and its build order
npm run demo     # writes demo/review.html and demo/production.html
npm test
```

`holdfast check <dir>` runs the checks on any folder of `.sil` files. `holdfast review <dir> --data <file.json>` generates the review page for one screen; add `--production` to leave out everything the screen marks review-only. The generator refuses to run while any check fails. `holdfast answer <dir> --answers <file.json>` applies the answers a reviewer downloads from the review page, `holdfast impact <dir> <rule or episode>` says what a change touches, and `holdfast next-review <dir> --id <v8> --date <date>` writes the next review from what is pending and what has been rebuilt, and `holdfast requests <dir>` lists the episodes a feedback agent left blocked and who must act; see [Applying answers](spec/README.md#applying-answers). `holdfast wall <dir>` writes the same state as a feed for a [WALL Pattern](https://github.com/semanticintent/wall-pattern) wall, grey where work flows and lit where a person must act; `--watch` keeps it current while agents work and counts what moved along each arrow; `holdfast start` and `holdfast stop`, run by each agent, show which episodes an agent has now and flag one that has held an episode for over an hour; see [wall feed 1](experiments/wall-feed-1/).

The pages in [`demo/`](demo/) are generated from [`spec/examples/`](spec/examples/). The hand-drawn original they were built from is in [`mockups/`](mockups/review-page.html).

## How it differs

- **A big prompt treats the spec as a wish.** The model resolves ambiguity invisibly.
- **Staged spec-driven tools treat the spec as a set of instructions.** Gaps are clarified between the developer and the AI, and changes are made by editing the spec. The business is not part of the loop.
- **Holdfast treats the spec as a living contract.** The business owner of each rule resolves the ambiguity, every guess is labelled, and requirements settle *through* the running system rather than before it.

## Related work

Most of Holdfast's parts are not new. This section says where each idea comes from and what Holdfast adds, so the contribution can be judged on its own.

### Prior art

**Requirements uncertainty.** Watts Humphrey's *requirements uncertainty principle*, attributed to *A Discipline for Software Engineering* (1995): for a new system, the requirements are not fully known until users have worked with it. The Agile Manifesto's principles (2001) draw the practical conclusion: ["welcome changing requirements, even late in development"](https://agilemanifesto.org/principles.html). Holdfast's first premise, that rules are easier to recognise than to recall, is this idea. *Adds:* a working system with every guess labelled, shown early enough that the reaction shapes the design rather than following it.

**Last responsible moment.** Mary and Tom Poppendieck, *Lean Software Development: An Agile Toolkit* (2003), under the principle "decide as late as possible": commit at the point where waiting longer would close off an important option. Critics such as Rebecca Wirfs-Brock note the moment is hard to spot. *Adds:* a way to spot it per rule. Each rule records how likely it is to change and where it lives, and a check (check 3) refuses an unsettled rule in a contract.

**Specification by Example and BDD.** Gojko Adzic, [*Specification by Example*](https://www.manning.com/books/specification-by-example) (2011): key examples, worked out collaboratively, become automated tests and "living documentation". Dan North, ["Introducing BDD"](https://dannorth.net/introducing-bdd/) (2006), and the given-when-then form. Holdfast's rule `examples` come straight from here. *Adds:* each example also becomes a question shown to the business on their own data, and the answer moves the rule along a lifecycle with a named owner.

**Business rules as data.** Decision tables and the OMG [Decision Model and Notation](https://www.omg.org/spec/DMN/) standard keep business rules outside the code so they can change without a rebuild. Holdfast's `lives: rule-table` uses the same idea. *Adds:* where a rule lives is decided by how settled it is, and can change as it settles.

**Spec-driven development with AI.** GitHub's [Spec Kit](https://github.github.com/spec-kit/) (2025) runs spec → plan → tasks → implement, with a step for clarifying gaps and the option of running tasks in parallel. AWS's [Kiro](https://kiro.dev/docs/specs/) writes requirements (in EARS notation), design and tasks files, and updates the later files when requirements change. Holdfast shares their premise that versioned spec files drive the agents. *Adds:* rule-level status, business ownership and confirmation, a review build that collects answers on real data, silence treated as "not confirmed", and program checks that tie the design to how settled each rule is. Parallel building is *not* a difference: Spec Kit already runs tasks in parallel where it can.

**Design by Contract.** Bertrand Meyer's Design by Contract uses "contract" for preconditions and postconditions in code. Holdfast's "living contract" is a different, looser use: an agreement with the business about what the system does, which settles over time.

### Within this project family

- **Project Phoenix:** the legacy entry point into the loop. It extracts intent from an existing system into specs, with confidence, gaps, episodes and per-spec certification. Holdfast's `.sil` constructs extend Phoenix's.
- **Agentic Traffic Control** ([10.5281/zenodo.20533774](https://doi.org/10.5281/zenodo.20533774)): the build layer. Lanes, junctions and audit for parallel agents.
- **Governance-Driven Design:** specs as governed artifacts.

### What Holdfast claims as its own

Taken alone, none of the parts above is new. The claim is the combination, made practical by AI-speed iteration:

1. a **rule lifecycle** (assumed → shown → confirmed → locked) with one business **owner** whose answer is the only one that confirms;
2. a **review build generated from the spec**, asking about real records with Yes / No / Don't understand, where silence never counts as approval;
3. **design placement tied to how settled a rule is**, enforced by a program check rather than judgment.

Whether this combination delivers faster without losing quality is not yet measured.

## Status of claims

What has been tested, and what is still a claim. Updated with each version.

| Claim | Status | Evidence |
|---|---|---|
| The spec format can express each rule's status, owner, likelihood of change and place in the design | **Tested** on one fictional example | 12 spec `.sil` files in [`spec/examples/`](spec/examples/) |
| The files stay compatible with EMBER and Project Phoenix | **Tested** | They parse with `@semanticintent/ember` 0.1.2, unchanged |
| The twelve checks catch the problems they describe | **Tested** | 27 tests, each making one deliberate violation, plus a clean run of the example and two tests of cases the checks must allow |
| The review page can be generated from the spec, and the production build contains no review-only element | **Tested** on one screen | 9 tests; [`demo/review.html`](demo/review.html) and [`demo/production.html`](demo/production.html) |
| A review page can show values from a running build, and doing so exposes assumptions | **Tested once**, on two builds | [Review build 1](experiments/review-build-1/): exporters seed one fictional member into each built app and take every value from its own code. Three rows differ from the hand-written example; two of the differences are errors in the example (a date range read as including its last day, a month count), one is a build's rule start date hiding a fee |
| Business people will answer questions asked on their own data, and the rule lifecycle works with real owners | **Not tested** | Never used with real business users |
| Treating silence as "not confirmed", with a dated go-live list, leads to better decisions than sign-off documents | **Not tested** | |
| An owner's answer can go from the review page to the spec by program, which works out what the change touches and writes the next review | **Tested** on the fictional example | The page's answers file, clicked through once in a headless browser, is accepted by `holdfast answer`; `holdfast impact`; `holdfast next-review`; `holdfast requests`, which lists blocked episodes by who must act; owner questions carried into the next review and settled by `holdfast answer`. 38 tests, including answers from someone other than the owner, a new version of a rule shown before (check 7 now reads `revised-in`), and a contract rule that check 3 refuses to reopen as a guess. The new rule text itself is still written by a person or an agent |
| A spec folder can feed a wall that shows where a person must act, with no change to either format | **Tested once**, on three snapshots of one run | [Wall feed 1](experiments/wall-feed-1/): `holdfast wall` on owners route 1 after steps 1, 3 and 6. The WALL Pattern renderer, unchanged, lit the owners' step while the question waited, went calm when the owner answered, and worked out what changed from the snapshots alone. Replayed through `--watch`, the arrows carried counts of what moved, and an agent at work (`holdfast start`, `holdfast stop`) showed under its own step. 16 tests |
| An agent given the [Feedback prompt](prompts/FEEDBACK.md) changes only what an episode touches, keeps what is confirmed, and closes the episode | **Tested in ten experiments**, on the fictional example | [Feedback run 1](experiments/feedback-run-1/) (prompt 0.1, a rule-table change) and [run 2](experiments/feedback-run-2/) (0.2, a lane change) on copies of the parallel build: every file inside the holding lane, all tests passing, the episode closed and listed by `next-review`. Run 1 showed the prompt's rule for dating new rows was wrong; the agent did the right thing and said why. [Run 3](experiments/feedback-run-3/) (0.3, a rule in a frozen contract, one constant to change): the agent changed nothing in the build, wrote a contract change request and left the episode open. In [feedback loop 1](experiments/feedback-loop-1/) (0.4) four scripted answers were applied to both builds, eight episodes: all closed, no file changed outside the holding lane, all eleven new examples confirmed by separate probes. The same R-12 answer gave the two builds different charges before go-live, because the plan never said when the rule takes effect. Prompt 0.5 takes in loop 1's findings. [Run 4](experiments/feedback-run-4/) (0.5, R-12 again on the serial build): the agent now replaced the rows as the parallel one had, which exposed two integration tests asserting the old fee as a literal; it stopped with a request to the integration pass. Once those tests read the fee from the rules file, a fresh agent with prompt 0.6 finished the change inside the lane and closed the episode. Loop 1's serial close had passed only because its dating mistake left the demo record under the old rows. [Request loop 1](experiments/request-loop-1/) (0.7 with Integration request 0.1): the same episode blocked, was handled by an integration agent and closed, with no person changing the build. [Settled-rule run 1](experiments/settled-rule-run-1/) (0.9, a second confirmed rule, R-13, scripted into L-03): a compatible change closed with R-13's tests untouched, and a conflicting answer was blocked to the owners with nothing changed. [Contract route 1](experiments/contract-route-1/) (0.10 with Contract change 0.1): run 3's R-09 change blocked to the plan, C-04 was re-frozen at version 2, L-01 was rebuilt, and the episode closed. [Owners route 1](experiments/owners-route-1/) (0.10): settled-rule run 1's conflict went to the owner on v9, and agents closed both episodes after the owner's correction. 0.11 blocks an episode whose `keep-green:` block already flags a same-case clash, without trying the change ([answer-time check 1](experiments/answer-check-1/): blocked to the owners, build untouched). 0.12 takes in those runs' small fixes (not run). Untested: a contract change that alters an interface, or a contract several lanes use |
| Placing rules by how settled they are makes later changes cheaper | **Not tested** | No real codebase built this way yet. In [feedback run 2](experiments/feedback-run-2/) a question the plan had kept as one named choice cost one changed value when the owner answered: one rule, not a measurement. In [feedback loop 1](experiments/feedback-loop-1/) every one of four answers changed one or two values in both builds, and `holdfast impact` predicted the tier right 6 times in 8 (R-04 was kept as a switch in lane code, not in the rule table). Each episode still cost 60–80k tokens whatever the tier: reading dominates. Four rules of one small example; no real codebase yet |
| A build plan's cut can be checked by a program: no path owned twice, every rule placed once, no unsettled rule in a contract, lanes in a valid order | **Tested** on one plan | Checks 8–12; a 10-file plan in [`spec/examples/`](spec/examples/); 16 tests |
| The [Build Planner prompt](prompts/BUILD-PLANNER.md) leads an agent to a plan that passes those checks | **Tested nine times** on the fictional example, **three times** at scale | Nine fresh agents, each given only the prompt and the spec: [run 1](experiments/planner-run-1/) (prompt 0.1) passed on its second checker run; [run 2](experiments/planner-run-2/) (0.2), [run 3](experiments/planner-run-3/) (0.3), [run 4](experiments/planner-run-4/) (0.4), [run 5](experiments/planner-run-5/) (0.5), [run 6](experiments/planner-run-6/) (0.7), [run 7](experiments/planner-run-7/) and [run 8](experiments/planner-run-8/) (0.8) and [run 9](experiments/planner-run-9/) (0.9) on their first; 0.10, which keeps rule values out of tests outside their lane, has not been run. Each version fixed the structural problems the run before it found; run 6 closed the four gaps lane build 1 found in run 5's plan, run 7 answered the cross-lane questions lane build 2 and the serial baseline found, and run 8, with the measured cost of small lanes in the prompt, planned one lane for this small spec. All nine plans are in the repo. Three runs on a real project's larger specs (privately held, not in the repo) passed all checks: with prompt 0.3 on the second checker run (14 contracts, 12 lanes), with 0.4 and 0.5 on the first (11 contracts with 15 and 13 lanes) |
| The checks judge whether a plan's cut is good, not only whether it is valid | **No** | The hand-written plan and the runs are different valid cuts. Run 1 put a lane's code inside a contract and run 2 put business logic in integration; no check caught either. A person still has to review the cut. The same small example was used every time, so the prompt is tuned to it |
| The [Intake prompt](prompts/INTAKE.md) turns existing requirements into rule files without passing a guess off as a decision | **Tested once**, at scale | A fresh agent with prompt 0.1 on a real project's sources (50 files, privately held, not in the repo) passed checks 1–7 first time: 79 rule files, 37 confirmed (all by `Upstream`, none by a plain Yes, against 47 Yes lines in the earlier hand-guided intake), 42 assumed, 18 duplicate groups merged, 11 rules written for behaviour that had none, 27 disagreements between sources offered as options, no stale stack wording left. One flaw, fixed in 0.2: a higher-ranked source's plainly wrong reading became the current guess. Chained: Build Planner 0.5 on that intake output passed all 12 checks first time (12 contracts, 13 lanes) and had to group only one pair of rules itself, against six on the hand-guided intake. Its points on the inputs (rules under the wrong spec, related rules that disagree) are in intake 0.3, which is untested |
| Agents can build a plan's lanes in parallel without colliding | **Tested twice**, on the fictional example | [Lane build 1](experiments/lane-build-1/) (plan 0.5) and [lane build 2](experiments/lane-build-2/) (plan 0.7): six fresh agents each (contract pass, four lanes at once in separate copies, integration). Both: no write outside ownership, no merge conflict, integration wiring only; 128 and 138 tests pass. Build 1 exposed what the plan did not say (a field a rule needs, where state lives, who builds real adapters); with 0.7 those stayed closed, with no contract change request. Build 2 found decisions that span lanes (when a rule takes effect, one clock, shared names) and a flaw inside a lane no check catches |
| Lanes cut this way let agents build faster without losing quality | **Not shown**: measured once, on a spec too small for it | [Serial baseline 1](experiments/serial-baseline-1/): one agent built the same plan in 12.1 min and about 147k tokens; the parallel build took about 15 min on its critical path and 3.5× the tokens. A blind review found both pass all 33 rule examples and lane checks and share the one high defect; the parallel build invented no business values and kept integration to wiring, the serial build was more usable as a review build. Speed needs a larger spec |
| A blocked episode reaches whoever must act (the integration pass, the plan, the owners) and comes back closed with no person changing the build | **Tested once per route**, on the fictional example | [Request loop 1](experiments/request-loop-1/) (integration), [contract route 1](experiments/contract-route-1/) (plan) and [owners route 1](experiments/owners-route-1/) (owners, with scripted answers on the review page). In [answer-time check 1](experiments/answer-check-1/) a clash between two confirmed rules was found when the answer was applied; `holdfast answer` now blocks such an episode to the owners itself. Only one episode per route, and no real owner |
| AI cuts one iteration from a sprint to hours | **Assumed** | The enabling premise; not measured here |

**Known limits of version 0.2:**

- The data file is written by hand. It stands in for what a running system would show; generating it from a real system is not built.
- One screen, one record. The generator has not been tried on a multi-screen system.
- Check 8 compares owned paths as folders and files. It does not expand wildcards such as `src/**/*.ts`.
- Answers are collected by hand. The review page saves them as a file on the reviewer's computer, and someone sends it on; nothing is stored online.
- `holdfast answer` drives the lifecycle but does not write rules. A No or Corrected becomes a new version only when the answer carries the replacement statement and examples.
- The clash check at answer time compares only case text written the same way. A clash written differently reaches a feedback agent, which finds it by running the tests.
- `holdfast check` does not warn when an episode's `affects` and a fresh `holdfast impact` differ; the Feedback prompt tells the agent to trust `impact`.
- Feedback 0.13 ran in [wall run 1](experiments/wall-run-1/); Feedback 0.14, Integration request 0.5 and Contract change 0.3 in [wall run 2](experiments/wall-run-2/), Feedback 0.14 only as an agent turned away from a taken episode. Integration request 0.4, Contract change 0.2 and Build Planner 0.10 have not been run with agents. The changes since Feedback 0.12 only add `holdfast start` and `holdfast stop` around the work, and say an agent removes only its own started line.

## Cite

Michael Shatny (2026). *Holdfast: Reaction-Driven Delivery — spec as a living contract.* Zenodo. [10.5281/zenodo.24972164](https://doi.org/10.5281/zenodo.24972164)

This concept DOI always points to the latest version. Version 0.2.1 alone is [10.5281/zenodo.25016972](https://doi.org/10.5281/zenodo.25016972); version 0.2.0 is [10.5281/zenodo.25011392](https://doi.org/10.5281/zenodo.25011392); version 0.1.0 is [10.5281/zenodo.24972165](https://doi.org/10.5281/zenodo.24972165). [`CITATION.cff`](CITATION.cff) has the details.

## Next steps

1. ~~Draw a mock review page with synthetic data.~~ Done: [mockups/review-page.html](mockups/review-page.html).
2. ~~Extend the spec format.~~ Draft 0.1: [spec/](spec/README.md), with a worked example.
3. ~~Ship the checks as a tool and generate the review page from the spec files.~~ Done: `holdfast check` and `holdfast review`.
4. ~~Write the Build Planner prompt.~~ Done: [prompts/BUILD-PLANNER.md](prompts/BUILD-PLANNER.md), with the `plan`, `contract` and `lane` formats and checks 8–12.
5. ~~Run the prompt with an agent on the example.~~ Done twice: [run 1](experiments/planner-run-1/) and [run 2](experiments/planner-run-2/), with the fixes between them in prompt 0.2.
6. ~~Prompt 0.3 from run 2's findings.~~ Done, and [run 3](experiments/planner-run-3/) confirms the fixes. Its remaining points are edge cases; the next real test is a different, larger spec, not another run on this one.
7. ~~Prompt 0.4 from a larger spec.~~ Done. A planner run on a real project's specs (107 files, privately held) produced a plan that passed all checks at a scale of 14 contracts and 12 lanes. Prompt 0.4 holds the lessons from that run: which inputs to trust when they disagree, rules that state the same behaviour in several specs, behaviour no rule describes, and ownership of tests and toolchain. [Run 4](experiments/planner-run-4/) and a rerun at scale both passed on their first checker run with 0.4.
8. ~~Prompt 0.5 from run 4's findings.~~ Done: it fixes two contradictions in 0.4 (who shows a computed value under sections; packaging versus toolchain ownership), defines "the same behaviour" and multi-value rule-table rows, and covers missing architecture, open questions against frozen contracts, and unsettled values in fixtures. [Run 5](experiments/planner-run-5/) and a third run at scale both passed on their first checker run; the points left are narrower edge cases.
9. Intake prompt 0.1: [prompts/INTAKE.md](prompts/INTAKE.md), and the `Upstream` answer for an owner decision made before a rule file existed (a spec signed off as a whole, an episode). A fresh agent ran 0.1 on a real project's sources and passed checks 1–7 first time; its findings are in 0.2. Build Planner 0.5 then planned from that output, passing first time; its findings are in intake 0.3 and Build Planner 0.6 (a toolchain file may name a lane's entry path; a rule that orders sections lives in a lane or config, not in integration). Neither is tested yet.
10. ~~Build lanes from a plan.~~ Done: [lane build 1](experiments/lane-build-1/), from planner run 5's plan. The cut held; the gaps it found are inputs for the next Build Planner version.
11. ~~Build Planner 0.7 from lane build 1.~~ Done: the plan names the data each rule reads, an owner for all state, real adapters in lanes, and the questions no rule answers. [Run 6](experiments/planner-run-6/) closed all four gaps on paper; a second lane build would test them in practice.
12. ~~Lane build 2 from run 6's plan.~~ Done: [lane build 2](experiments/lane-build-2/). The gaps 0.7 closed stayed closed; the next planner version should ask when each rule takes effect, fix one clock for the system, and name values shared between lanes.
13. ~~Serial baseline.~~ Done: [serial baseline 1](experiments/serial-baseline-1/). On the small example the serial build was faster and cheaper, quality was equal on behaviour, and the worst defect came from the plan, not the split.
14. ~~Build Planner 0.8.~~ Done: questions that span lanes are answered once in the plan (one clock, review dates for each rule with production dates asked of owners, shared names, values no rule gives, what arrives after a period closes); reading never writes; "when not to cut" weighs lane size against the reading each lane agent does. [Run 7](experiments/planner-run-7/); with the edits it led to, [run 8](experiments/planner-run-8/) planned one lane for the small example and left production dates to the owners.
15. ~~Review build from a running app.~~ Done: [review build 1](experiments/review-build-1/). Next planner version: say whether a date range includes its last day.
16. ~~Build Planner 0.9.~~ Done: the clock contract says whether a date range includes its last day, rules without rows or config get a review date and a test, and the one-lane flag and screen-pattern line fit one-lane plans. [Run 9](experiments/planner-run-9/).
17. Next experiment: the same comparison on a spec large enough that lanes take longer than reading the plan and contracts, with the serial share well under half, measured on wall-clock time, tokens, defects found by a blind review, and the rework each build needs after a business answer.
18. Feedback loop, in progress. Done: the review page saves the answers as a file, `holdfast answer` applies them and opens episodes, `holdfast impact` says what a change touches, and `holdfast next-review` writes the next review from the closed episodes. The [Feedback prompt](prompts/FEEDBACK.md) rebuilds what an episode touches and closes it; version 0.4 after runs [1](experiments/feedback-run-1/), [2](experiments/feedback-run-2/) and [3](experiments/feedback-run-3/) (a rule-table change, a lane change, and a contract change it rightly refused to make). [Feedback loop 1](experiments/feedback-loop-1/) applied four scripted answers to both builds: eight episodes closed, nothing outside the holding lanes, one or two values changed per answer. Prompt 0.5 takes in its findings: a row has taken effect only once the build is live, an example's date belongs to its case, a named choice in lane code is lane tier, tests that only read a changed fixture are named apart, the agent checks its close with `next-review` without `--write`, and the result says whether the review data shows the change [Run 4](experiments/feedback-run-4/) reran R-12 on the serial build with 0.5: dating fixed, and a fee written as a literal in integration tests blocked the episode. Build Planner 0.10 now has tests outside a rule's lane read its value instead of writing it as a literal, and Feedback 0.6 gives an out-of-scope test that encodes the old value its own blocked reason and request, says scope wins over rewriting old test data, and has every stop undo the build first (0.6 resumed and closed run 4's episode after the integration tests were changed by hand; planner 0.10 not run). A blocked episode now says who must act (`to: integration`, `plan` or `owners`), `holdfast requests` lists them, the [Integration request](prompts/INTEGRATION-REQUEST.md) prompt (0.1) answers `to: integration` by making tests read rule values rather than write them, and adds a `done:` line; Feedback 0.7 resumes from that line In [request loop 1](experiments/request-loop-1/) the R-12 request went round with no person in it: a feedback agent blocked, an integration agent made the end-to-end tests read rule values, a feedback agent closed the episode inside L-03; about 213k tokens for the three steps. Integration request 0.2 makes end-to-end tests read a value or check what the rule decided, never work it out again with a lane's arithmetic or function; Feedback 0.8 asks for review data the agent looked at ("not checked" otherwise), keeps the tier about behaviour (a comment is not a code change), counts a replaced example as changed, and adds the tier to a blocked block (Integration 0.2 rerun on loop 1's step 2: no lane arithmetic or function left in the tests, same failures with new values and with a wiring break; Feedback 0.8 then closed the episode with the tier kept to behaviour and "not checked" for review data it could not see). Feedback 0.9 reports demo data and the review's own data separately, says when an unedited test whose fixture now means something else still counts as valid, and gives each changed, added and removed test a line (not run yet). Integration request 0.3 draws the line: an end-to-end test proves what a lane decided reaches the page and the charge intact, the lane's own tests pin the exact value, and every loosened check names the lane test that still pins it; a shared contract loader counts as reading the value, and the prompt wins over a request's suggested fix. [Settled-rule run 1](experiments/settled-rule-run-1/): with a second confirmed rule in L-03, a compatible answer left its tests untouched and a conflicting one was blocked to the owners; nothing before the agent noticed the two confirmed rules disagreed. The owners route is built (`asks:` in the next review, the page asks the conflict, `holdfast answer` supersedes or hands back the episode; 5 tests), and the [Contract change](prompts/CONTRACT-CHANGE.md) prompt and Feedback 0.10 cover the re-freeze; the contract route then ran in [contract route 1](experiments/contract-route-1/): C-04 re-frozen at version 2 and L-01 rebuilt by agents, about 203k tokens for three steps. [Owners route 1](experiments/owners-route-1/) took settled-rule run 1's conflict to the owner on review v9; the owner corrected R-13 on the page, and agents closed R-13's episode and then R-12's: a cancellation after the start costs $15 under both rules, about 258k tokens over four agent runs. `holdfast requests` now lists a handed-back episode as `AFTER ep-014` while the episode its done line names is open. `holdfast answer` now shows the settled rules' examples beside a new version, writes them into the episode's `keep-green:` block and warns on a same-case clash; Feedback 0.11 blocks a flagged episode to the owners without trying it (not run yet). [Answer-time check 1](experiments/answer-check-1/) ran it: the agent blocked the flagged episode to the owners without touching the build, 57k tokens against about 63k. `holdfast answer` now does that itself: a same-case clash opens the episode blocked to the owners, and the next review asks them (on the v8 answer: no agent run). Feedback 0.12 takes in the small fixes owners route 1 and answer-time check 1 found: tier `none` for a change that touches only tests and notes, the latest review's date for `next-review` when an episode comes back after it, a one-line `ask:` and a `suite:` line in the blocked block, the suite run before every stop, no backup copies from a trial, the order between an episode and the one the owners' answer opened, and stale text that predates the episode; `next-review` now reads an `ask:` written over several lines whole (0.12 not run). Next: release 0.2.0.

## Roadmap

Where things stand (December 2026): all five stages exist and are tested, on one small fictional example. The feedback loop runs end to end for data, lane and contract changes, and each route for a blocked episode (integration, plan, owners) has been run once with agents. Version 0.2.0 (2026-12-09) releases it; 0.2.1 adds a guide to the concepts for newcomers. No real codebase, owner or answer has been through it.

**1. Close the loop.** Small, and the loop is not whole without it.
- **Owners route.** Built and run once, in [owners route 1](experiments/owners-route-1/): an episode blocked `to: owners` goes into the next review's `asks:` as a question only the owner can answer, the page asks about each rule in the conflict, and the owner's answers either supersede the episode or send it back to a feedback agent.
- **Conflicts at answer time.** Built and run once: when `holdfast answer` writes a new version, it prints the examples of the rules it must keep green beside the new ones, writes them into the episode's `keep-green:` block, and warns when a new example gives a settled rule's case another result. On settled-rule run 1's v8 answer it flags the 6:10 pm clash between R-12 version 3 and R-13 before any agent runs. Feedback 0.11 blocks such an episode to the owners without trying the change; in [answer-time check 1](experiments/answer-check-1/) it did, with the build untouched, for 57k tokens against about 63k when the agent had to find the clash itself. `holdfast answer` now opens such an episode already blocked to the owners, with an `ask:` built from the cases, so this clash needs no agent run at all. Only identical case text is compared.
- **Contract changes.** Run once, in [contract route 1](experiments/contract-route-1/): the [Contract change](prompts/CONTRACT-CHANGE.md) prompt answers `to: plan` by changing the contract, its code and tests, raising its version, and listing the lane tests left failing; Feedback 0.10 then rebuilds those lanes. Run 3's R-09 episode went round with no person in it and closed.
- **Live impact wins.** Feedback 0.10 says that `holdfast impact`, run now, wins over an episode's `affects`; `holdfast check` does not yet warn when they differ.

**2. Write it up.** Version 0.2.0, the feedback loop, is released; a short write-up of what the loop runs showed is still to do.

**3. Evidence on real work.** The biggest gaps in [Status of claims](#status-of-claims).
- **One real case, end to end,** on a real project: intake to review to an owner's answers.
- **A real person answering a review build,** instead of scripted answers.
- **Step 17,** parallel lanes against a serial build on a spec large enough to matter, best on the real case's spec.

**4. Tooling, when a real case needs it.** Review data refreshed after a rebuild (route `review-data` gaps to the integration pass), answers sent somewhere other than a downloaded file, more than one screen, wildcards in owned paths.

**5. See where people are needed.** `holdfast wall` is built and run once, in [wall feed 1](experiments/wall-feed-1/): rule statuses, open episodes, blocked ones by who must act, and failing checks as a feed for a [WALL Pattern](https://github.com/semanticintent/wall-pattern) wall. `--watch` keeps the feed current as files change and counts moves while it runs. Still to do: date when an episode is blocked and closed, so counts can come from the spec itself and survive a restart; a shared feed published on each push; and the feed beside other projects' walls on one page.
