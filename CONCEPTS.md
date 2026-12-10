# Concepts, and where they come from

A short guide to every term Holdfast uses: what it is here, where it comes from, and why Holdfast needs it. Read it top to bottom once; after that, use it to look things up. The [spec format](spec/README.md) has the exact fields and rules.

## The idea

**Reaction-Driven Delivery.** Build a working system from what is known plus clearly labelled guesses, let the business shape it by reacting to that running system, and take in changes without breaking what they have already confirmed. *Why:* rules are easier to recognise than to recall. Asked to list the rules in advance, anyone ends up guessing; shown something they can use, they see at once what is wrong.

**Living contract.** The spec, kept as the shared record between the business and the build. Unlike a signed-off document, it is expected to change, rule by rule, as answers come in. *Not* Design by Contract: Holdfast's "contract" is an agreement with the business, not preconditions in code.

**Last responsible moment.** Commit to a decision only when waiting longer would close off an option. *From:* Mary and Tom Poppendieck, *Lean Software Development* (2003). *Here:* applied to architecture. A rule that may still change goes where change is cheap; only settled rules go into the foundations.

## A rule

**Rule.** One business rule, in one file: a statement, examples, and everything known about how sure anyone is of it. The unit everything else is built around.

**Status: assumed → shown → confirmed → locked.** *Assumed:* a guess, labelled as one. *Shown:* a review build has asked about it. *Confirmed:* its owner said yes. *Locked:* it went live, or moved into a shared contract. *Why:* so nobody mistakes a guess for a decision, and every guess stays visible until someone decides it.

**Owner.** The one person whose answer confirms the rule, named by role ("studio manager"). Others can answer; their answers are recorded but move nothing. *Why:* someone has to be able to say yes, and only one person can.

**Likely to change.** High, medium or low: how settled the rule seems. It decides where the rule may live.

**Where a rule lives.** A rule table (data), configuration, one lane's own code, or a shared contract. Only a confirmed, unlikely-to-change rule may live in a contract, and a program check (check 3) refuses anything else. *From:* business rules as data, as in decision tables and [DMN](https://www.omg.org/spec/DMN/). *Here:* the place is chosen by how settled the rule is, and moves as it settles.

**Examples.** Concrete cases: "6:00 pm Spin cancelled at 3:05 pm → $10 fee". They become tests, and questions on the review page. *From:* Specification by Example (Gojko Adzic, 2011) and BDD (Dan North, 2006).

**Answers.** Yes, No, Don't understand, one of the options the rule left open, or Corrected (a No that says what instead). Upstream records a decision the owner made before the rule was written down. *Silence is not approval:* a rule nobody answers stays unconfirmed, and goes on a dated list that someone must decide before go-live.

## The files

**`.sil` files and EMBER.** Every Holdfast file is plain text: a construct type, an ID, a version, then fields. They are parsed by [EMBER](https://github.com/semanticintent/ember), the artifact language from Project Phoenix, unchanged. *Why:* people can read and diff them, agents can write them, and programs can check them.

**Constructs.** `rule`, `spec` (a feature and its rules), `screen` (what a page shows, and which parts are review-only), `review` (one review build: date, data, rules shown, what changed), `episode` (one change in flight), and the build plan's `plan`, `contract` and `lane`.

**Checks.** Twelve program checks: seven on the spec, five on the build plan. They run before a person looks, so people review only the judgment calls. Nothing is generated while a check fails.

## Building

**Build plan.** How the work is cut for agents: frozen contracts first, then lanes, then the integration pass. Written by the [Build Planner](prompts/BUILD-PLANNER.md) agent and checked by checks 8 to 12.

**Contract.** A shared interface several lanes use, frozen before they start. Only settled rules may live in one. Changing it means re-freezing it at a new version and rebuilding every lane that uses it.

**Lane.** One piece of the build with one owner: the paths it owns, the rules it holds, the contracts it uses, its checks. One agent builds one lane; lanes with no dependency between them are built side by side. *From:* [Agentic Traffic Control](https://doi.org/10.5281/zenodo.20533774), the build layer for parallel agents: lanes, junctions and audit.

**Integration pass.** The last pass, which owns the wiring between lanes, the end-to-end tests and the demo data.

## Reviewing

**Review build.** The system, running on real but not live data, with a banner on every page. Any calculated value can say which rule produced it. Questions are asked about real records. The page saves the answers as a file on the reviewer's computer; nothing is sent.

**Production page.** The same screen with every review-only element left out: what users see once the rules are settled.

## The loop

**Episode.** One change in flight, opened when an owner's answer changes a rule. It records the change, the reason, what it affects, and in the end the result: files, tests, and whether the review shows it. *From:* Project Phoenix, which records its changes as episodes too.

**Tier.** How deep a change goes: *data* (a value in a rule table), *lane* (one lane's code) or *contract* (a frozen interface). `holdfast impact` works it out from the plan.

**Keep green.** The confirmed rules a change must not break: their examples' tests stay untouched and passing. When an answer's new example gives one of their cases a different result, `holdfast answer` sends the episode straight to the owners.

**Feedback agent.** A fresh agent given the [Feedback](prompts/FEEDBACK.md) prompt and one episode. It changes only what the episode touches, inside its own lane, and closes the episode.

**Blocked, and who must act.** When the change needs files the agent does not own, it changes nothing and says who must act: `integration` (a test or demo data writes the old value), `plan` (the rule is in a frozen contract) or `owners` (two rules disagree). Each has its route: the [Integration request](prompts/INTEGRATION-REQUEST.md) prompt, the [Contract change](prompts/CONTRACT-CHANGE.md) prompt, or a question on the next review page. Whoever acts adds a `done:` line, and the episode goes back to a feedback agent.

**Requests.** `holdfast requests` lists blocked episodes: waiting, handled, or after another episode that must close first.

**Next review.** `holdfast next-review` writes the next review from the rules still pending, the closed episodes, and any question for the owners. The loop starts again.

**Wall.** `holdfast wall` writes where things stand as a feed for a wall: rules by status, episodes queued, taken by an agent (`holdfast start` and `holdfast stop`) or blocked, by who must act, and failing checks. The wall stays grey while work flows and lights only the step where a person must act; it compares snapshots to show what changed. *From:* the andon board on a factory floor, by way of [WALL Pattern](https://github.com/semanticintent/wall-pattern) (Workflow At-a-glance, Live & Legible). *Why:* the commands answer when someone runs them; a wall answers without being asked.

## Where Holdfast sits

**[Project Phoenix](https://phoenix.semanticintent.dev).** The entry for an existing system: it extracts the intent of legacy code into specs, with confidence, gaps and episodes. Holdfast's constructs extend Phoenix's. Holdfast starts from requirements; Phoenix starts from a system that exists.

**[Governance-Driven Design](https://gdd.semanticintent.dev).** Specs as governed artifacts: constraints and open decisions written down, with a named owner, before any agent runs.

**What Holdfast adds.** None of the parts above is new on its own. The claim is the combination: a rule lifecycle with one owner who confirms, a review build generated from the spec where silence never counts as approval, and design placement tied to how settled each rule is, enforced by a program check.
