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
| `open` | no | list | What is still undecided about the rule. |
| `options` | when `open` is set | list | The choices offered to the owner instead of Yes/No. |
| `answers` | no | list | `version · role · answer · "comment"`. Answer is `Yes`, `No`, `Corrected`, `Don't understand`, or an option. `Corrected` is a No that states the replacement rule in the comment. |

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
- **Don't understand** never changes the status. It flags the `statement` or the question for rewording, and may mean the concept itself is wrong.
- **No answer** never changes the status either. Silence is not approval.

---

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

## Checks a program runs before a person looks

Run them with `holdfast check <dir>`.

A review build or a release is blocked until these pass:

1. Every rule has every required field, and at least one example.
2. Every rule ID in a spec or screen resolves to a rule file, and every rule's `spec` resolves.
3. **No uncertain rule in a contract.** A rule with `lives: contract` must be `confirmed` or `locked` and `likely-to-change: low`. This is Lean's "last responsible moment" turned into a check: don't build into the foundations what the business hasn't settled.
4. A `confirmed` or `locked` rule has a `Yes`, `Corrected` or option answer from its `owner`.
5. An `open` field has `options`.
6. If any rule is still `assumed` or `shown`, the latest review sets a `go-live` date, and those rules make up the generated before-go-live list. Nothing ships as an unlisted guess.
7. A rule's status agrees with the reviews. A `shown` rule appears in at least one review. An `assumed` rule appears in no review except the latest, where it is new.

## Views that are generated, not written

These are produced from the files above and never edited by hand, so they cannot drift:

- the **assumption register** (every rule still `assumed` or `shown`)
- the **questions** on each screen (from the screen's `rules`, using each rule's `examples` and `options`)
- the **"why?" explanations** (from each rule's `statement`, `status` and inputs)
- the **"what changed"** note (from the review's `changed` list)
- the **before go-live** list (check 6)

## Example

[`examples/`](examples/) holds the fictional fitness club from the [review-page mockup](../mockups/review-page.html): one spec, five rules, one screen, two episodes and three reviews, plus [`data/`](examples/data/) standing in for what the running system shows for one member.
