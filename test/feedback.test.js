import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, cpSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { load, check } from '../src/index.js'
import { impact, impactLines, applyAnswers, applyAnswersToDir, requests, subfields } from '../src/feedback.js'

const EXAMPLES = new URL('../spec/examples/', import.meta.url).pathname

/** A fresh copy of the worked example; tests never touch spec/examples. */
function copy(t) {
  const dir = mkdtempSync(join(tmpdir(), 'holdfast-fb-'))
  cpSync(EXAMPLES, dir, { recursive: true })
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}
const read = (dir, name) => readFileSync(join(dir, name), 'utf8')
const field = (text, key) => text.match(new RegExp(`^${key}:\\s+(.*)$`, 'm'))?.[1]
const version = (text) => Number(text.match(/^VERSION\s+(\d+)/m)[1])

// ─── impact ──────────────────────────────────────────────────────────────────

test('impact: a rule-table rule is a data change in the lane that holds it', () => {
  const im = impact(load(EXAMPLES), 'R-12')
  assert.equal(im.tier, 'data')
  assert.deepEqual(im.placedIn, { id: 'L-02', kind: 'lane', owns: ['src/classes/'] })
  assert.deepEqual(im.rebuild, [])
  assert.deepEqual(im.screens, ['membership.account'])
})

test('impact: a lane rule changes that lane’s code', () => {
  const im = impact(load(EXAMPLES), 'R-15')
  assert.equal(im.tier, 'lane')
  assert.deepEqual(im.rebuild, ['L-04'])
  assert.match(impactLines(im)[1], /L-04 +→ holds it .*change its code/)
})

test('impact: a contract rule rebuilds every lane that uses the contract and protects their settled rules', () => {
  const im = impact(load(EXAMPLES), 'R-09')
  assert.equal(im.tier, 'contract')
  assert.equal(im.placedIn.id, 'C-01')
  assert.deepEqual(im.rebuild, ['L-01', 'L-02', 'L-03', 'L-04', 'L-05'])
  assert.ok(im.protect.includes('R-07'), 'R-07 is confirmed and lives in L-03, which uses C-01')
})

test('impact: an unknown rule is an error', () => {
  assert.match(impact(load(EXAMPLES), 'R-99').error, /not found/)
})

// ─── answer ──────────────────────────────────────────────────────────────────

test('answer: Yes from the owner confirms a shown rule, and the result passes every check', (t) => {
  const dir = copy(t)
  const res = applyAnswersToDir(dir, { review: 'v7', answers: [{ rule: 'R-12', role: 'studio manager', answer: 'Yes' }] })
  assert.equal(res.ok, true, JSON.stringify(res.failures))
  const r = read(dir, 'R-12.rule.sil')
  assert.equal(field(r, 'status'), 'confirmed')
  assert.match(r, /^  - v7 · studio manager · Yes$/m)
  assert.deepEqual(check(load(dir)).failures, [])
})

test('answer: an answer from anyone but the owner is recorded and moves nothing', (t) => {
  const dir = copy(t)
  const res = applyAnswersToDir(dir, { review: 'v7', answers: [{ rule: 'R-12', role: 'front desk lead', answer: 'Yes', comment: 'fine' }] })
  assert.equal(res.ok, true)
  const r = read(dir, 'R-12.rule.sil')
  assert.equal(field(r, 'status'), 'shown')
  assert.match(r, /v7 · front desk lead · Yes · "fine"/)
})

test('answer: any answer moves an assumed rule the review showed to shown', (t) => {
  const dir = copy(t)
  applyAnswersToDir(dir, { review: 'v7', answers: [{ rule: 'R-15', role: 'front desk lead', answer: 'Yes' }] })
  assert.equal(field(read(dir, 'R-15.rule.sil'), 'status'), 'shown')
})

test("answer: Don't understand from the owner keeps the status and asks for a new question", (t) => {
  const dir = copy(t)
  const res = applyAnswersToDir(dir, { review: 'v7', answers: [{ rule: 'R-12', role: 'studio manager', answer: "Don't understand", comment: 'which window?' }] })
  assert.equal(res.ok, true)
  assert.equal(field(read(dir, 'R-12.rule.sil'), 'status'), 'shown')
  assert.match(res.todo.join('\n'), /R-12: rewrite the question/)
  assert.equal(existsSync(join(dir, 'ep-009.sil')), false)
})

test('answer: Corrected with a replacement writes a confirmed new version and opens an episode with its impact', (t) => {
  const dir = copy(t)
  const res = applyAnswersToDir(dir, {
    review: 'v7',
    answers: [{
      rule: 'R-12', role: 'studio manager', answer: 'Corrected', comment: '$15 within 6 hours',
      replacement: { statement: 'Cancelling a class less than 6 hours before it starts costs $15', examples: ['cancelled 5 hours before → $15 fee'] },
    }],
  })
  assert.equal(res.ok, true, JSON.stringify(res.failures))
  const r = read(dir, 'R-12.rule.sil')
  assert.equal(version(r), 2)
  assert.equal(field(r, 'status'), 'confirmed')
  assert.equal(field(r, 'revised-in'), 'v7')
  assert.match(field(r, 'source'), /^Owner's answer in v7 \(ep-009\)\. Version 1: Cancelling a class less than 4 hours/)
  assert.match(r, /examples:\n  - cancelled 5 hours before → \$15 fee\n/)
  const ep = read(dir, 'ep-009.sil')
  assert.match(ep, /status: +open/)
  assert.match(ep, /R-12 +→ version 2, confirmed; values only/)
  assert.match(ep, /L-02 +→ holds it/)
  assert.deepEqual(check(load(dir)).failures, [])
})

// ─── keep-green examples at answer time ──────────────────────────────────────

/** The example with a confirmed R-13 placed beside R-12 in L-02, as in settled-rule run 1. */
function settledCopy(t) {
  const dir = copy(t)
  writeFileSync(join(dir, 'R-13.rule.sil'), `CONSTRUCT  rule
ID         R-13
VERSION    1
─────────────────────────────────────────
statement:         Cancelling a class after it has started counts as a no-show and costs $20
spec:              membership.billing
status:            confirmed
owner:             studio manager
likely-to-change:  low
lives:             rule-table
source:            Class booking terms signed off 2026-11-20

examples:
  - 6:00 pm Spin cancelled at 6:10 pm → $20 no-show fee
  - 6:00 pm Spin cancelled at 6:00 pm → $20 no-show fee

answers:
  - v7 · studio manager · Upstream · "class booking terms signed off 2026-11-20"
`)
  const lane = join(dir, 'L-02.lane.sil')
  writeFileSync(lane, readFileSync(lane, 'utf8').replace('rules:\n  - R-12\n', 'rules:\n  - R-12\n  - R-13\n'))
  assert.deepEqual(check(load(dir)).failures, [], 'the fixture passes every check')
  return dir
}
const correct12 = (examples) => ({
  review: 'v7',
  answers: [{ rule: 'R-12', role: 'studio manager', answer: 'Corrected', comment: '$15, and after the start too', replacement: { statement: 'Cancelling a class less than 6 hours before it starts, or after it has started, costs $15', examples } }],
})

test('answer: a new version that gives a settled rule\'s case a different result is flagged, with both rules\' examples', (t) => {
  const dir = settledCopy(t)
  const res = applyAnswersToDir(dir, correct12(['6:00 pm Spin cancelled at 1:00 pm → $15 fee', '6:00 pm  Spin cancelled at 6:10 PM → $15 fee']))
  assert.equal(res.ok, true, JSON.stringify(res.errors.concat(res.failures)))
  assert.equal(res.warnings.length, 1, 'only the case R-13 also decides; spacing and case are ignored')
  assert.match(res.warnings[0], /^R-12 version 2: "6:00 pm  Spin cancelled at 6:10 PM" → \$15 fee, but confirmed R-13 says \$20 no-show fee\.$/)
  assert.deepEqual(res.keep.map((k) => [k.episode, k.rules.map((r) => r.id), k.clashes.length]), [['ep-009', ['R-13'], 1]])
  const ep = read(dir, 'ep-009.sil')
  assert.match(ep, /^keep-green:\n  R-13 version 1, confirmed: Cancelling a class after it has started counts as a no-show and costs \$20\n    - 6:00 pm Spin cancelled at 6:10 pm → \$20 no-show fee\n    - 6:00 pm Spin cancelled at 6:00 pm → \$20 no-show fee\n  same case, different result: /m)
  assert.deepEqual(check(load(dir)).failures, [], 'the episode with its keep-green block passes every check')
})

test('answer: a same-case clash opens the episode blocked to the owners, and the next review asks them', (t) => {
  const dir = settledCopy(t)
  const res = applyAnswersToDir(dir, correct12(['6:00 pm Spin cancelled at 1:00 pm → $15 fee', '6:00 pm Spin cancelled at 6:10 pm → $15 fee']))
  assert.equal(res.ok, true, JSON.stringify(res.errors.concat(res.failures)))
  const b = subfields(load(dir).episodes['ep-009'].fields.blocked)
  assert.equal(b.to, 'owners')
  assert.equal(b.rules, 'R-12, R-13')
  assert.equal(b.ask, 'For "6:00 pm Spin cancelled at 6:10 pm", is it $15 fee (R-12 version 2) or $20 no-show fee (R-13)?')
  assert.match(b.reason, /^keep-green conflict, found by holdfast answer: /)
  assert.equal(b.done, undefined)
  assert.deepEqual(requests(load(dir)).map((r) => [r.episode, r.to, r.state]), [['ep-009', 'owners', 'waiting']])
  assert.deepEqual(check(load(dir)).failures, [])
  const next = nextReviewToDir(dir, { id: 'v8', date: '2026-12-10', data: 'demo data' })
  assert.equal(next.ok, true, JSON.stringify(next.errors.concat(next.failures)))
  const v8 = read(dir, 'v8.review.sil')
  assert.match(v8, /^asks:\n  - ep-009 → For "6:00 pm Spin cancelled at 6:10 pm"/m)
  assert.match(v8, /^shown:\n(?:  - .*\n)*  - R-13\n/m, 'the settled rule is asked again')
})

test('answer: a new version that agrees with the settled rules still shows their examples, with no warning', (t) => {
  const dir = settledCopy(t)
  const res = applyAnswersToDir(dir, correct12(['6:00 pm Spin cancelled at 1:00 pm → $15 fee', '6:00 pm Spin cancelled at 6:10 pm → $20 no-show fee']))
  assert.equal(res.ok, true)
  assert.deepEqual(res.warnings, [])
  assert.match(read(dir, 'ep-009.sil'), /^keep-green:\n  R-13 version 1/m)
  assert.doesNotMatch(read(dir, 'ep-009.sil'), /^blocked:/m, 'no clash found: the episode goes to a feedback agent as usual')
  assert.doesNotMatch(read(dir, 'ep-009.sil'), /same case/)
})

test('answer: with no settled rule to keep green, the episode has no keep-green block', (t) => {
  const dir = copy(t)
  const res = applyAnswersToDir(dir, correct12(['6:00 pm Spin cancelled at 6:10 pm → $15 fee']))
  assert.equal(res.ok, true)
  assert.deepEqual([res.warnings, res.keep], [[], []])
  assert.doesNotMatch(read(dir, 'ep-009.sil'), /keep-green:/)
})

test('answer: No with a replacement writes an assumed new version, which check 7 accepts through revised-in', (t) => {
  const dir = copy(t)
  const res = applyAnswersToDir(dir, {
    review: 'v7',
    answers: [{
      rule: 'R-12', role: 'studio manager', answer: 'No', comment: 'no fee at all for members',
      replacement: { statement: 'Late cancellations cost nothing; the class place is released', examples: ['cancelled at 5:55 pm → no fee'] },
    }],
  })
  assert.equal(res.ok, true, JSON.stringify(res.failures))
  const r = read(dir, 'R-12.rule.sil')
  assert.equal(field(r, 'status'), 'assumed')
  assert.equal(version(r), 2)
  assert.deepEqual(check(load(dir)).failures, [])
})

test('check 7: without revised-in, an assumed rule shown in an earlier review still fails', (t) => {
  const dir = copy(t)
  const p = join(dir, 'R-12.rule.sil')
  writeFileSync(p, read(dir, 'R-12.rule.sil').replace(/^status:(\s+)shown$/m, 'status:$1assumed'))
  const before = check(load(dir)).failures.filter((f) => f.check === 7 && f.id === 'R-12')
  assert.equal(before.length, 1)
  writeFileSync(p, read(dir, 'R-12.rule.sil').replace(/^(source:.*)$/m, '$1\nrevised-in:        v7'))
  assert.deepEqual(check(load(dir)).failures, [])
})

test('check 2: revised-in must name an existing review', (t) => {
  const dir = copy(t)
  const p = join(dir, 'R-12.rule.sil')
  writeFileSync(p, read(dir, 'R-12.rule.sil').replace(/^(source:.*)$/m, '$1\nrevised-in:        v99'))
  assert.ok(check(load(dir)).failures.some((f) => f.check === 2 && /revised-in review v99/.test(f.message)))
})

test('answer: No without a replacement keeps the version, opens an episode and says what is still to write', (t) => {
  const dir = copy(t)
  const res = applyAnswersToDir(dir, { review: 'v7', answers: [{ rule: 'R-07', role: 'membership manager', answer: 'No', comment: 'Fridays too' }] })
  assert.equal(res.ok, true)
  const r = read(dir, 'R-07.rule.sil')
  assert.equal(version(r), 2)
  assert.equal(field(r, 'status'), 'confirmed')
  assert.match(read(dir, 'ep-009.sil'), /R-07 rejected by the owner; new version to be written/)
  assert.match(res.todo.join('\n'), /R-07: write version 3/)
})

test('answer: choosing the current guess confirms the rule and settles its open question', (t) => {
  const dir = copy(t)
  const res = applyAnswersToDir(dir, { review: 'v7', answers: [{ rule: 'R-04', role: 'membership manager', answer: 'Freeze counts' }] })
  assert.equal(res.ok, true, JSON.stringify(res.failures))
  const r = read(dir, 'R-04.rule.sil')
  assert.equal(field(r, 'status'), 'confirmed')
  assert.doesNotMatch(r, /^open:/m)
  assert.match(r, /^options:/m, 'options stay as the record check 4 reads')
})

test('answer: choosing another option opens an episode instead of confirming', (t) => {
  const dir = copy(t)
  const res = applyAnswersToDir(dir, { review: 'v7', answers: [{ rule: 'R-04', role: 'membership manager', answer: 'Freeze pauses the count' }] })
  assert.equal(res.ok, true)
  assert.equal(field(read(dir, 'R-04.rule.sil'), 'status'), 'shown')
  assert.match(read(dir, 'ep-009.sil'), /owner chose "Freeze pauses the count"/)
})

test('answer: one bad answer stops the whole set, and nothing is written', (t) => {
  const dir = copy(t)
  const before = read(dir, 'R-12.rule.sil')
  const res = applyAnswersToDir(dir, {
    review: 'v7',
    answers: [
      { rule: 'R-12', role: 'studio manager', answer: 'Yes' },
      { rule: 'R-09', role: 'membership manager', answer: 'Yes' },
    ],
  })
  assert.equal(res.ok, false)
  assert.match(res.errors.join('\n'), /R-09 .*review v7 did not show this rule/)
  assert.equal(read(dir, 'R-12.rule.sil'), before)
})

test('answer: Upstream, unknown answers and a Corrected without a comment are refused', () => {
  const res = applyAnswers(EXAMPLES, {
    review: 'v7',
    answers: [
      { rule: 'R-12', role: 'studio manager', answer: 'Upstream', comment: 'spec sign-off' },
      { rule: 'R-07', role: 'membership manager', answer: 'Maybe' },
      { rule: 'R-15', role: 'training lead', answer: 'Corrected' },
    ],
  })
  assert.equal(res.ok, false)
  assert.equal(res.errors.length, 3)
  assert.match(res.errors[0], /not a review answer/)
})

test('answer: the owner answering one rule twice in one review is refused', () => {
  const res = applyAnswers(EXAMPLES, {
    review: 'v7',
    answers: [
      { rule: 'R-12', role: 'studio manager', answer: 'Yes' },
      { rule: 'R-12', role: 'studio manager', answer: 'No' },
    ],
  })
  assert.equal(res.ok, false)
  assert.match(res.errors[0], /twice/)
})

test('answer: an unsettled new version of a contract rule is refused by check 3, and nothing is written', (t) => {
  const dir = copy(t)
  writeFileSync(join(dir, 'v8.review.sil'), `CONSTRUCT  review
ID         v8
VERSION    1
─────────────────────────────────────────
date:      2026-12-15
data:      copy of production, 2026-12-14, masked
go-live:   2026-12-18

shown:
  - R-04
  - R-09
  - R-12
  - R-15
`)
  const before = read(dir, 'R-09.rule.sil')
  const res = applyAnswersToDir(dir, {
    review: 'v8',
    answers: [{
      rule: 'R-09', role: 'membership manager', answer: 'No', comment: 'four weeks',
      replacement: { statement: 'A member can freeze for up to 4 weeks per calendar year', examples: ['4th week requested → allowed'] },
    }],
  })
  assert.equal(res.ok, false)
  assert.ok(res.failures.some((f) => f.check === 3 && f.id === 'R-09'))
  assert.equal(read(dir, 'R-09.rule.sil'), before)
  assert.equal(existsSync(join(dir, 'ep-009.sil')), false)
})

test('answer: an unknown review is refused', () => {
  const res = applyAnswers(EXAMPLES, { review: 'v99', answers: [] })
  assert.equal(res.ok, false)
  assert.match(res.errors[0], /review v99 not found/)
})

// ─── next review (feedback loop, piece 5) ────────────────────────────────────
import { nextReview, nextReviewToDir } from '../src/feedback.js'
import { render } from '../src/render.js'

const V8 = { id: 'v8', date: '2026-12-15', data: 'copy of production, 2026-12-14, masked' }
const corrected = {
  review: 'v7',
  answers: [{
    rule: 'R-12', role: 'studio manager', answer: 'Corrected', comment: '$15 within 6 hours',
    replacement: { statement: 'Cancelling a class less than 6 hours before it starts costs $15', examples: ['cancelled 5 hours before → $15 fee'] },
  }],
}

test('next review: shows every pending rule, and a rule the last review showed as new becomes shown', (t) => {
  const dir = copy(t)
  const res = nextReviewToDir(dir, V8)
  assert.equal(res.ok, true, JSON.stringify(res.errors.concat(res.failures)))
  const v8 = read(dir, 'v8.review.sil')
  assert.match(v8, /shown:\n  - R-04\n  - R-12\n  - R-15\n/)
  assert.match(v8, /go-live: +2026-12-18/, 'go-live carried from v7')
  assert.doesNotMatch(v8, /changed:/, 'ep-007 and ep-008 were already listed in v7')
  assert.equal(field(read(dir, 'R-15.rule.sil'), 'status'), 'shown')
  assert.deepEqual(check(load(dir)).failures, [])
})

test('next review: an open episode is left out with a warning, and its rule waits', (t) => {
  const dir = copy(t)
  applyAnswersToDir(dir, { review: 'v7', answers: [{ rule: 'R-04', role: 'membership manager', answer: 'Freeze pauses the count' }] })
  const res = nextReview(dir, V8)
  assert.equal(res.ok, true)
  assert.match(res.warnings.join('\n'), /ep-009 is open/)
  assert.doesNotMatch(res.review, /R-04/)
  assert.doesNotMatch(res.review, /ep-009/)
})

test('next review: a closed episode is listed as changed, and its rule is shown again', (t) => {
  const dir = copy(t)
  applyAnswersToDir(dir, corrected)
  writeFileSync(join(dir, 'ep-009.sil'), read(dir, 'ep-009.sil').replace(/^status:(\s+)open$/m, 'status:$1closed'))
  const res = nextReviewToDir(dir, V8)
  assert.equal(res.ok, true, JSON.stringify(res.errors.concat(res.failures)))
  assert.match(res.review, /changed:\n  - ep-009 → R-12 Cancelling a class less than 6 hours before it starts costs \$15\n/)
  assert.match(res.review, /  - R-12\n/)
  assert.deepEqual(check(load(dir)).failures, [])
})

const closeWith = (dir, questions) => writeFileSync(join(dir, 'ep-009.sil'), read(dir, 'ep-009.sil')
  .replace(/^status:(\s+)open$/m, 'status:$1closed').replace(/\n*$/, `\n\nresult:\n  tier:      data\n  questions: ${questions}\n`))
const Q = 'Does the $15 fee apply to bookings made before go-live?'

test('next review: a question a closed episode left the owners is asked once, when the episode is listed', (t) => {
  const dir = copy(t)
  applyAnswersToDir(dir, corrected)
  closeWith(dir, 'Does the $15 fee apply to bookings\n             made before go-live?')
  const res = nextReviewToDir(dir, V8)
  assert.equal(res.ok, true, JSON.stringify(res.errors.concat(res.failures)))
  assert.match(res.review, /changed:\n  - ep-009 → /)
  assert.ok(res.review.includes(`asks:\n  - ep-009 → ${Q}\n`), 'a question over several lines is asked whole')
  assert.deepEqual(check(load(dir)).failures, [])
  const v9 = nextReview(dir, { id: 'v9', date: '2026-12-16', data: 'demo data' })
  assert.equal(v9.ok, true, JSON.stringify(v9.errors))
  assert.doesNotMatch(v9.review, /asks:/, 'listed in v8, so not asked again')
})

test('next review: a closed episode with no questions asks nothing', (t) => {
  const dir = copy(t)
  applyAnswersToDir(dir, corrected)
  closeWith(dir, 'none (the plan gives the date)')
  const res = nextReview(dir, V8)
  assert.equal(res.ok, true, JSON.stringify(res.errors.concat(res.failures)))
  assert.doesNotMatch(res.review, /asks:/)
})

test('next review: the page asks a rebuild\'s question about its confirmed rule, and says why', (t) => {
  const dir = copy(t)
  applyAnswersToDir(dir, corrected)
  closeWith(dir, Q)
  nextReviewToDir(dir, V8)
  const data = JSON.parse(readFileSync(join(EXAMPLES, 'data/membership.account.json'), 'utf8'))
  const { html } = render(load(dir), data)
  assert.ok(html.includes(Q))
  assert.match(html, /Rule R-12 · confirmed, asked again: a question from the rebuild/)
  assert.doesNotMatch(html, /two rules disagree/)
})

test('next review: the page asks only about rules the latest review shows', (t) => {
  const dir = copy(t)
  applyAnswersToDir(dir, { review: 'v7', answers: [{ rule: 'R-04', role: 'membership manager', answer: 'Freeze pauses the count' }] })
  nextReviewToDir(dir, V8)
  const data = JSON.parse(readFileSync(join(dir, 'data', 'membership.account.json'), 'utf8'))
  const { html } = render(load(dir), data)
  const asked = [...html.matchAll(/class="q" data-rule="(R-\d+)"/g)].map((m) => m[1]).sort()
  assert.deepEqual(asked, ['R-12', 'R-15'])
  assert.match(html, /data-review="v8"/)
})

test('next review: refuses a duplicate id, a bad date, or a date before the latest review', () => {
  assert.match(nextReview(EXAMPLES, { ...V8, id: 'v7' }).errors.join(), /already exists/)
  assert.match(nextReview(EXAMPLES, { ...V8, date: '15 Dec' }).errors.join(), /YYYY-MM-DD/)
  assert.match(nextReview(EXAMPLES, { ...V8, date: '2026-12-01' }).errors.join(), /before the latest review/)
})

test('next review: warns when the data line is copied and when go-live has passed', () => {
  const res = nextReview(EXAMPLES, { id: 'v8', date: '2026-12-20' })
  assert.match(res.warnings.join('\n'), /data line copied from v7/)
  assert.match(res.warnings.join('\n'), /go-live 2026-12-18 is before the review date/)
})

test('answer: another option with a replacement writes a confirmed new version and keeps the options as the record', (t) => {
  const dir = copy(t)
  const res = applyAnswersToDir(dir, {
    review: 'v7',
    answers: [{
      rule: 'R-15', role: 'training lead', answer: 'Expiry moves later by the freeze length',
      replacement: { statement: 'Packs expire 90 days after purchase, moved later by any freeze in that time', examples: ['bought 2 Nov, frozen 1 to 14 Dec → expires 14 Feb'] },
    }],
  })
  assert.equal(res.ok, true, JSON.stringify(res.errors.concat(res.failures)))
  const r = read(dir, 'R-15.rule.sil')
  assert.equal(version(r), 2)
  assert.equal(field(r, 'status'), 'confirmed')
  assert.doesNotMatch(r, /^open:/m)
  assert.match(r, /^options:\n  - Expiry stays the same\n  - Expiry moves later by the freeze length\n/m)
  assert.deepEqual(check(load(dir)).failures, [])
})

// ─── requests ────────────────────────────────────────────────────────────────

const episode = (id, status, blocked) => `CONSTRUCT  episode
ID         ${id}
VERSION    1
─────────────────────────────────────────
date:     2026-12-09
trigger:  owner answer in review build v7
status:   ${status}

change:
  R-12 Cancelling a class less than 6 hours before it starts costs $15

reason:
  Studio manager answered Corrected

affects:
  R-12     → version 2
${blocked ? `
blocked:
${blocked.map((l) => '  ' + l).join('\n')}
` : ''}`

test('subfields: reads key lines and joins indented continuation lines', () => {
  const b = subfields('to:        integration\nrequest:   change the fee\n            in two tests\ndone:      2026-12-10 integration pass')
  assert.equal(b.to, 'integration')
  assert.equal(b.request, 'change the fee\nin two tests')
  assert.match(b.done, /^2026-12-10/)
})

test('requests: lists open blocked episodes by who must act, and whether they have', (t) => {
  const dir = copy(t)
  writeFileSync(join(dir, 'ep-020.sil'), episode('ep-020', 'open', ['reason:    out-of-scope test encodes the old value', 'to:        integration', 'request:   read the fee from the rows']))
  writeFileSync(join(dir, 'ep-021.sil'), episode('ep-021', 'open', ['reason:    contract change', 'to:        plan', 'request:   re-freeze C-04', 'done:      2026-12-10 C-04 version 2']))
  writeFileSync(join(dir, 'ep-022.sil'), episode('ep-022', 'open', ['reason:    keep-green conflict']))
  writeFileSync(join(dir, 'ep-023.sil'), episode('ep-023', 'closed', ['reason:    old request', 'to:        integration', 'done:      2026-12-10']))
  writeFileSync(join(dir, 'ep-024.sil'), episode('ep-024', 'open'))
  const m = load(dir)
  const all = requests(m)
  assert.deepEqual(all.map((r) => [r.episode, r.to, r.state]), [
    ['ep-020', 'integration', 'waiting'],
    ['ep-021', 'plan', 'handled'],
    ['ep-022', 'unrouted', 'waiting'],
  ], 'closed episodes and open ones without a blocked block are not requests')
  assert.deepEqual(all[0].rules, ['R-12'])
  assert.equal(all[0].request, 'read the fee from the rows')
  assert.deepEqual(requests(m, { to: 'integration' }).map((r) => r.episode), ['ep-020'])
  assert.deepEqual(check(m).failures, [], 'a blocked block with to and done lines passes every check')
})

test('requests: an unknown to is flagged, not dropped', (t) => {
  const dir = copy(t)
  writeFileSync(join(dir, 'ep-020.sil'), episode('ep-020', 'open', ['reason:    something', 'to:        the database team']))
  const [r] = requests(load(dir))
  assert.equal(r.to, 'the database team')
  assert.equal(r.unknownTo, true)
})

// ─── owners route ────────────────────────────────────────────────────────────

const ASK = 'Is a weekday guest refused, or charged a day pass?'
/** A copy of the example with ep-020 (R-07) blocked to the owners over R-07 and R-04, and the next review written. */
function ownersCopy(t, { review = true } = {}) {
  const dir = copy(t)
  writeFileSync(join(dir, 'ep-020.sil'), `CONSTRUCT  episode
ID         ep-020
VERSION    1
─────────────────────────────────────────
date:     2026-12-09
trigger:  owner answer in review build v7
status:   open

change:
  R-07 Flex Monthly members get 2 guest passes a month, Friday to Sunday

reason:
  Membership manager answered Corrected

affects:
  R-07     → version 2

blocked:
  reason:    keep-green conflict
  to:        owners
  rules:     R-07, R-04
  ask:       ${ASK}
`)
  if (review) {
    const res = nextReviewToDir(dir, { id: 'v8', date: '2026-12-10', data: 'demo data' })
    assert.equal(res.ok, true, JSON.stringify(res.errors.concat(res.failures)))
  }
  return dir
}
const MM = 'membership manager'
const corrected07 = { rule: 'R-07', role: MM, answer: 'Corrected', comment: 'weekends only after all', replacement: { statement: 'Flex Monthly members get 2 guest passes a month, weekends only', examples: ['Saturday guest visit → pass used'] } }

test('owners: next review asks the episode’s question and shows its rules, settled ones too', (t) => {
  const dir = ownersCopy(t)
  const v8 = read(dir, 'v8.review.sil')
  assert.match(v8, /^shown:\n(?:  - .*\n)*  - R-07\n/m, 'R-07 is confirmed, and shown again only because the owners were asked')
  assert.match(v8, new RegExp(`^asks:\\n  - ep-020 → ${ASK.replace('?', '\\?')}$`, 'm'))
  assert.deepEqual(check(load(dir)).failures, [])
})

test('owners: an ask written over several lines is asked whole', (t) => {
  const dir = ownersCopy(t, { review: false })
  const f = join(dir, 'ep-020.sil')
  writeFileSync(f, readFileSync(f, 'utf8').replace(`ask:       ${ASK}`, 'ask:       Is a weekday guest refused,\n             or charged a day pass?'))
  const res = nextReview(dir, { id: 'v8', date: '2026-12-10', data: 'demo data' })
  assert.equal(res.ok, true, JSON.stringify(res.errors.concat(res.failures)))
  assert.match(res.review, new RegExp(`^  - ep-020 → ${ASK.replace('?', '\\?')}$`, 'm'))
})

test('owners: the page puts the question first and asks about a confirmed rule', (t) => {
  const dir = ownersCopy(t)
  const data = JSON.parse(readFileSync(join(EXAMPLES, 'data/membership.account.json'), 'utf8'))
  const { html } = render(load(dir), data)
  assert.match(html, /Only you can answer this/)
  assert.ok(html.includes(ASK))
  assert.match(html, /Rule R-07 · confirmed, asked again: two rules disagree/)
})

test('owners: a new answer to the episode’s own rule supersedes the episode', (t) => {
  const dir = ownersCopy(t)
  const res = applyAnswersToDir(dir, { review: 'v8', answers: [corrected07, { rule: 'R-04', role: MM, answer: 'Yes' }] })
  assert.equal(res.ok, true, JSON.stringify(res.errors.concat(res.failures)))
  const ep = read(dir, 'ep-020.sil')
  assert.equal(field(ep, 'status'), 'superseded')
  assert.equal(field(ep, 'superseded-by'), 'ep-021')
  assert.match(ep, /^  done:\s+2026-12-10 owners answered in v8: R-07 Corrected → ep-021, R-04 Yes$/m)
  assert.deepEqual(requests(load(dir)), [], 'a superseded episode is no longer a request')
  const next = nextReview(dir, { id: 'v9', date: '2026-12-11', data: 'demo data' })
  assert.ok(!next.warnings.some((w) => w.startsWith('ep-020')), 'a superseded episode is not warned about')
})

test('owners: answers that leave the episode’s rule as it is send it back to a feedback agent', (t) => {
  const dir = ownersCopy(t)
  const res = applyAnswersToDir(dir, { review: 'v8', answers: [{ rule: 'R-07', role: MM, answer: 'Yes' }, { rule: 'R-04', role: MM, answer: 'Corrected', comment: 'freezes count', replacement: { statement: 'Members get 10% off after 12 months, freezes included', examples: ['member 12 months → 10% off'] } }] })
  assert.equal(res.ok, true, JSON.stringify(res.errors.concat(res.failures)))
  const ep = read(dir, 'ep-020.sil')
  assert.equal(field(ep, 'status'), 'open')
  assert.match(ep, /^  done:\s+2026-12-10 owners answered in v8: R-07 Yes, R-04 Corrected → ep-021$/m)
  assert.deepEqual(requests(load(dir)).map((r) => [r.episode, r.state, r.after]), [['ep-020', 'after', ['ep-021']]],
    'ep-021, opened by the owner\'s correction, must close before ep-020 can move')
  const ep21 = join(dir, 'ep-021.sil')
  writeFileSync(ep21, readFileSync(ep21, 'utf8').replace(/^status:(\s+)open$/m, 'status:$1closed'))
  assert.deepEqual(requests(load(dir)).map((r) => [r.episode, r.state, r.after]), [['ep-020', 'handled', []]],
    'once ep-021 closes, ep-020 goes back to a feedback agent')
})

test('owners: an answer from someone else, or none, leaves the question waiting', (t) => {
  const dir = ownersCopy(t)
  const res = applyAnswersToDir(dir, { review: 'v8', answers: [{ rule: 'R-07', role: 'front desk lead', answer: 'No', comment: 'not my call' }] })
  assert.equal(res.ok, true, JSON.stringify(res.errors.concat(res.failures)))
  assert.doesNotMatch(read(dir, 'ep-020.sil'), /done:/)
  assert.ok(res.log.some((l) => /ep-020: asked in v8, no owner answer yet/.test(l)))
})
