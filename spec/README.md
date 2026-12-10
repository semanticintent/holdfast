# Holdfast spec format

> Status: draft 0.1 (December 2026). Extends the EMBER `.sil` format used by Project Phoenix.

Holdfast treats the spec as a living contract. A business rule is not settled before building starts. It is built as a labelled guess, shown to the business in a review build, and settled by their answers. This format records where each rule stands, who decides it, and where it lives in the design.

All files are EMBER `.sil` constructs: a three-line header, a separator line of `─` characters, then flat fields. A field holds one value or a one-level list. Nothing nests, so every file reads and diffs cleanly in git.

---

## What is new

| Construct | New or changed | Purpose |
|---|---|---|
| `rule` | **new** | One business rule, with status, owner, likelihood of change, examples and answers. |
| `spec` | changed | `rules:` lists rule IDs instead of free text. |
| `screen` | changed | Adds `rules:` (which rules the screen shows) and `review-only:` (which elements never ship). |
| `review` | **new** | One review build: what was shown, what changed, the go-live date. |
| `episode` | unchanged | A change that flows downstream, as in Phoenix. An owner's correction to a rule creates one. |
| `plan` | **new** | A build plan: the specs it covers, its contracts and lanes, the integration pass. Written by the [Build Planner](../prompts/BUILD-PLANNER.md). |
| `contract` | **new** | Something frozen before the lanes start: a schema, API, event, fixture or rule-table shape. |
| `lane` | **new** | One piece of business behaviour that one agent builds end to end, owning its paths alone. |

---

## The `rule` construct

```
CONSTRUCT  rule
ID         R-04
VERSION    1
─────────────────────────────────────────
statement:         10% off the monthly fee after 12 consecutive months of membership
spec:              membership.billing
status:            shown
owner:             membership manager
likely-to-change:  high
lives:             rule-table
source:            AI guess. The request said "loyal members get a discount" with no threshold.

examples:
  - member 21 months, froze 3 weeks in July → 10% off
  - member 11 months → full fee

open:
  - Does a freeze count toward the 12 months?

options:
  - Freeze counts (current guess)
  - Freeze pauses the count

answers:
  - v6 · front desk lead · Yes · "seems fine to me"
```

| Field | Required | Values | Meaning |
|---|---|---|---|
| `statement` | yes | plain sentence | The rule as the business would say it. |
| `spec` | yes | spec ID | The spec this rule belongs to. |
| `status` | yes | `assumed` · `shown` · `confirmed` · `locked` | Where the rule stands (see lifecycle). |
| `owner` | yes | a business role | The only person whose answer confirms the rule. A role, not a name. |
| `likely-to-change` | yes | `high` · `medium` · `low` | How likely the business is to change it. Decides where it may live. |
| `lives` | yes | `rule-table` · `config` · `lane` · `contract` | Where it is implemented. Cheapest to change on the left. |
| `source` | yes | text | Where the rule came from: a stakeholder, the legacy system, an owner's answer, or an AI guess. |
| `examples` | yes, at least one | list | Concrete cases. They become acceptance tests and the questions shown in the review build. |
| `revised-in` | no | review ID | The review whose answer produced this `VERSION`. Earlier reviews showed an earlier version, so check 7 counts only reviews after this one. `holdfast answer` sets it. |
| `open` | no | list | What is still undecided about the rule. |
| `options` | when `open` is set | list | The choices offered to the owner instead of Yes/No. |
| `answers` | no | list | `version · role · answer · "comment"`. Answer is `Yes`, `No`, `Corrected`, `Upstream`, `Don't understand`, or an option. `Corrected` is a No that states the replacement rule in the comment. `Upstream` records an owner decision made before the rule file existed (a signed-off spec, an episode); the comment must name that decision. |

### Lifecycle

```
assumed ──shown in a review build──► shown ──owner answers Yes──► confirmed ──moved into a contract or go-live──► locked
   ▲                                   │
   └────────── owner answers No: new VERSION, recorded as an episode ──┘
```

- **assumed → shown** happens automatically when a `review` lists the rule.
- **shown → confirmed** needs an answer from the rule's `owner`. Answers from anyone else are recorded but do not change the status.
- **No from the owner** creates an episode and a new `VERSION` of the rule, which starts as `assumed`.
- **Corrected from the owner** (a No that states the replacement rule) also creates an episode and a new `VERSION`, but the new version starts as `confirmed`, with the answer as its `source`.
- **Upstream** confirms a rule written from something the owner already decided: a spec signed off as a whole, or an episode. It is weaker than a Yes, because the owner never saw this rule on its own, and the answer says so instead of passing as a Yes. Intake uses it (see [prompts/INTAKE.md](../prompts/INTAKE.md)). A later Yes, No or Corrected in a review build replaces it.
- **Don't understand** never changes the status. It flags the `statement` or the question for rewording, and may mean the concept itself is wrong.
- **No answer** never changes the status either. Silence is not approval.
- **An option** from the owner settles the open question. If it is the option marked `(current guess)`, it confirms the rule as written: `open` goes, and `options` stays as the record of what was offered. Any other option is a change, handled like Corrected.

### Applying answers

`holdfast answer <dir> --answers <file.json>` applies a review's answers as the lifecycle says. It shows what would change, and `--write` writes it, only if every check passes on the result; one bad answer stops the whole set.

When an answer writes a new version and the change must keep other settled rules green, `holdfast answer` prints their examples beside the new ones and writes them into the episode's `keep-green:` block. A new example whose case is word for word one of theirs, ignoring spacing and capitals, but with a different result, gets a "same case, different result" line in that block and a warning, and the episode opens already blocked to the owners: a `blocked:` block with `to: owners`, the clashing `rules:`, and an `ask:` built from the cases ("For "6:00 pm Spin cancelled at 6:10 pm", is it $15 fee (R-12 version 3) or $20 no-show fee (R-13)?"). The next review asks it, and no feedback agent runs until the owners answer. The question is built from the example text, so read it before the review goes out and reword it if it is unclear. Only exact case text is compared, so no warning does not prove there is no clash: a clash written differently still reaches a feedback agent, which blocks it as before.

```json
{
  "review": "v7",
  "answers": [
    { "rule": "R-12", "role": "studio manager", "answer": "Corrected", "comment": "$15, and within 6 hours",
      "replacement": {
        "statement": "Cancelling a class less than 6 hours before it starts costs $15",
        "examples": ["6:00 pm Spin cancelled at 1:00 pm → $15 fee"] } },
    { "rule": "R-15", "role": "training lead", "answer": "Don't understand", "comment": "which freeze?" }
  ]
}
```

Every answer is recorded on its rule, and a rule the review showed becomes at least `shown`. When the owner's No, Corrected or other option changes a rule, the command opens an episode (`status: open`) whose `affects:` is filled in by `holdfast impact`. It writes the new `VERSION` only when the answer carries a `replacement`: turning "guests on Fridays too" into a statement and examples is a judgment call, so the program leaves it to a person or an agent and lists it as still to do. A new version of a rule in a contract must be settled, or check 3 refuses it: the plan has to move the rule out of the contract first.

The review page writes this file. Under **Send your answers** the reviewer picks their role (the owners of the screen's rules, or someone else) and downloads the answers they gave; nothing is sent anywhere. The page sends a No as a No: if its note states the replacement, whoever applies the file can make it a `Corrected` and add the `replacement`.

### The next review

`holdfast next-review <dir> --id v8 --date 2026-12-15 --data "copy of production, 2026-12-14, masked"` writes the next `review`. It shows every rule still `assumed` or `shown`, and lists as `changed` every **closed** episode no review has listed yet, showing its rule again. An open episode has not been rebuilt, so its change is not in this build: it is left out with a warning, and a rule waiting for it is not asked about again. A rule the outgoing review showed as new moves from `assumed` to `shown`. `go-live` carries over unless `--go-live` gives a new date. Like `answer`, it shows the result and writes only with `--write`, and only if every check passes. The review page asks only about rules the latest review shows.

A question a feedback agent leaves for the owners in a closed episode's result (`questions:`, anything but `none`) goes into the `asks:` of the review that lists the episode, so it is asked once, in the same review that shows the change. The page puts it first and asks about the episode's rule again, labelled "asked again: a question from the rebuild". The owner's answer goes through `holdfast answer` like any other: Yes is recorded and the rule stays as it is; a correction writes a new version and opens an episode. In [wall run 4](../experiments/wall-run-4/) the contract route closed with R-09's effective date unanswered (2026 already, or from 1 January 2027?); this is how it now reaches the owner.

`holdfast impact <dir> <rule or episode>` reads the plan to say what a change touches: the tier (`data` for a rule table or config, `lane`, or `contract`), the lane or contract that holds the rule, the lanes to rebuild or retest, the screens that show it, and the settled rules whose examples must stay green. The tier is the expected path, not a guarantee: a rule-table rule whose change needs a new value name, or data a lane does not read yet, is a lane change after all.

### Blocked episodes and requests

A feedback agent that cannot finish inside its scope leaves the episode `open` with a `blocked:` block: `reason`, `to`, `request`, `unblock`, `questions`, `stale`. `to` says who must act, in one word: `integration` (the integration pass's files: wiring, end-to-end tests, demo data), `plan` (a contract change: the plan re-freezes it) or `owners` (a conflict only the business can settle). Whoever acts adds a `done:` line to the block saying what changed and how it was checked; the episode stays open and goes back to a feedback agent, which closes it and keeps the `blocked:` block above its `result:` as history.

`holdfast requests <dir> [--to integration]` lists open blocked episodes, who they wait on, and whether the request is handled (a `done:` line). It exits 1 while any request is waiting. The [Integration request](../prompts/INTEGRATION-REQUEST.md) prompt answers `to: integration` requests.

**To the plan: a contract change.** The [Contract change](../prompts/CONTRACT-CHANGE.md) prompt does the plan's part: it changes the contract's code and own tests, keeps its interface if it can, raises the contract file's `VERSION` and adds a `changes:` line, updates any end-to-end test that writes the rule's old value, and adds `done:`. Tests may then fail only in the lanes that use the contract; the `done:` line lists them, and a feedback agent rebuilds those lanes and closes the episode.

**To the owners: a conflict.** The blocked block also names the `rules:` the owners must settle and one `ask:` for the review page. `holdfast next-review` lists such an episode under the review's `asks:` and shows its rules again, confirmed ones included; the review page puts the question first and asks about each rule. When `holdfast answer` applies that review's answers, an owner's answer to any of those rules adds a `done:` line to the episode. If the owner gave the episode's own rule a new version, the episode becomes `status: superseded` with `superseded-by:` the new episode, and drops out of requests and reviews; otherwise it goes back to a feedback agent. If the `done:` line names an episode that is still open (one the owners' correction opened), `holdfast requests` lists the episode as `AFTER ep-014` instead of handled: that episode must close first.

---

### An agent at work

An agent that takes an open episode runs `holdfast start <dir> <episode> --by <who>`, which adds a `started:` line under `status:` with the time and who:

```
status:   open
started:  2026-12-10T14:05:00.000Z · feedback agent
```

It runs `holdfast stop <dir> <episode>` when it stops, however the work ended, and the line goes; an agent that found another agent's line, or whose `start` was refused, leaves the line alone. While the line is there, `holdfast requests` lists the episode as `WORKING` instead of waiting, and `holdfast wall` counts it under *Agent working*; one held for over an hour is flagged, in case the agent stopped without saying so. `holdfast start` refuses an episode another agent has started, a closed one, and one waiting on the owners, whose answer comes from the review page.

Whoever launches agents can run `holdfast requests` first and skip a `WORKING` episode: an agent sent to one stops at its first step, but has already cost what starting an agent costs (about 50k tokens in [wall run 2](../experiments/wall-run-2/)). On the wall, an agent that takes a waiting episode and stops without handling it puts the episode back where it was; that is not counted as a new block.

## Changes to `spec`

`rules:` lists rule IDs, each with a short label. The rule files hold the detail.

```
rules:
  - R-04 loyalty discount after 12 months
  - R-07 guest passes, weekends only
```

`gaps:` stays for questions that are not yet rules. Once a gap gets a guessed answer, it becomes a rule with status `assumed` and an `open:` field.

## Changes to `screen`

```
rules:
  - R-04
  - R-12

review-only:
  - review-banner
  - rule-status-tags
  - questions-panel
```

`rules:` tells the generator which "why?" explanations and questions belong on the screen. `review-only:` lists elements that exist only in the review build. Everything not listed ships to production. The generator removes review-only elements from the production build, so nothing meant for reviewers can leak into production by hand.

## The `review` construct

```
CONSTRUCT  review
ID         v7
VERSION    1
─────────────────────────────────────────
date:      2026-12-08
data:      copy of production, 2026-12-07, masked
go-live:   2026-12-18

shown:
  - R-04
  - R-07
  - R-12
  - R-15

changed:
  - ep-007 → R-07 weekends only
  - ep-008 → R-18 dropped
```

---

## Build plan constructs

Written by the [Build Planner](../prompts/BUILD-PLANNER.md) after the architecture is decided and before anything is built. The plan says what is frozen first (contracts), what can then be built at the same time (lanes), and how it comes together (integration).

```
CONSTRUCT  plan
ID         build-plan
VERSION    1
─────────────────────────────────────────
specs:
  - membership.billing

contracts:
  - C-01 member data: members, memberships, freezes
  - C-02 rule table shape: key, value, effective-from

lanes:
  - L-01 monthly fee and loyalty discount
  - L-05 member account screen

owns:
  - src/app/

integration:
  - run every rule example and contract test together

serial-share:  about 25%, the contract pass and the integration pass
```

```
CONSTRUCT  contract
ID         C-02
VERSION    1
─────────────────────────────────────────
kind:      rule-table-shape
describes: The shape of the rules table. The rows are not part of the contract.
owns:
  - src/contracts/rule-table/

used-by:
  - L-01
```

```
CONSTRUCT  lane
ID         L-01
VERSION    1
─────────────────────────────────────────
purpose:   Work out each member's monthly fee, including the loyalty discount
owns:
  - src/billing/

rules:
  - R-04

uses:
  - C-01
  - C-02

checks:
  - statement totals match the sum of fee, discounts and charges
```

| Construct | Field | Meaning |
|---|---|---|
| `plan` | `specs`, `contracts`, `lanes` | What the plan covers. Every contract and lane file must be listed. |
| `plan` | `owns` | Files the integration pass writes: the app entry point, route tables, registries of lane modules. The only files allowed to import from more than one lane. |
| `plan` | `integration`, `serial-share`, `risks` | The pass that brings lanes together, the share of build effort that cannot run in parallel, and what could force a contract to change. |
| `contract` | `kind` | `schema` · `api` · `event` · `type` · `fixture` · `rule-table-shape` |
| `contract` | `owns`, `rules`, `used-by` | Paths only the contract pass writes; rules built into it (only `lives: contract`); the lanes that use it. |
| `lane` | `owns`, `rules`, `uses` | Paths only this lane writes; rules it implements; contracts it builds on. |
| `lane` | `depends-on`, `checks` | Other lanes it must wait for (avoid; leave empty when there are none); checks beyond its rules' examples, which are included automatically. |

The shape of a rule table is a contract; its rows are not. That is how a rule with `lives: rule-table` can change without touching any contract.

## Checks a program runs before a person looks

Run them with `holdfast check <dir>`. Checks 1–7 apply to every spec folder; checks 8–12 apply when it holds a build plan.

A review build or a release is blocked until these pass:

1. Every rule has every required field, and at least one example.
2. Every rule ID in a spec or screen resolves to a rule file, and every rule's `spec` resolves.
3. **No uncertain rule in a contract.** A rule with `lives: contract` must be `confirmed` or `locked` and `likely-to-change: low`. This is Lean's "last responsible moment" turned into a check: don't build into the foundations what the business hasn't settled.
4. A `confirmed` or `locked` rule has a `Yes`, `Corrected`, `Upstream` or option answer from its `owner`. An `Upstream` answer must name the decision in its comment.
5. An `open` field has `options`.
6. Once a review build exists, if any rule is still `assumed` or `shown`, the latest review sets a `go-live` date, and those rules make up the generated before-go-live list. Nothing ships as an unlisted guess.
7. A rule's status agrees with the reviews. A `shown` rule appears in at least one review. An `assumed` rule appears in no review except the latest, where it is new. For a rule with `revised-in`, only reviews after that one count, and `revised-in` must name an existing review.

When the folder holds a plan, five more checks run on it:

8. **No path is owned twice.** Lanes, contracts and the plan's integration files own separate paths. A path is a file, or a folder ending in `/` that covers everything inside it; a path inside another owner's folder counts as overlap. Every lane owns at least one path.
9. **Every rule is placed exactly once.** Each rule of the planned specs is in one lane or one contract. Only rules with `lives: contract` go in a contract, and those must.
10. **The plan's references hold.** Specs, contracts and lanes it names exist; every contract and lane file is in the plan; lanes use existing contracts; a contract's `used-by` matches the lanes that use it.
11. **The lanes can be ordered.** No cycle in `depends-on`. `holdfast check` prints the build order: contract pass, waves of lanes, integration.
12. **Every lane can be checked.** It implements rules with examples, or lists its own checks.

## Views that are generated, not written

These are produced from the files above and never edited by hand, so they cannot drift:

- the **assumption register** (every rule still `assumed` or `shown`)
- the **questions** on each screen (from the screen's `rules`, using each rule's `examples` and `options`)
- the **"why?" explanations** (from each rule's `statement`, `status` and inputs)
- the **"what changed"** note (from the review's `changed` list)
- the **before go-live** list (check 6)

## Example

[`examples/`](examples/) holds the fictional fitness club from the [review-page mockup](../mockups/review-page.html): one spec, five rules, one screen, two episodes, three reviews and a build plan (one plan, four contracts, five lanes), plus [`data/`](examples/data/) standing in for what the running system shows for one member.
