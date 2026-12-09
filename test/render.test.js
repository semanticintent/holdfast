import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { load, render } from '../src/index.js'
import { REVIEW_ELEMENTS } from '../src/model.js'

const EXAMPLES = new URL('../spec/examples/', import.meta.url).pathname
const model = load(EXAMPLES)
const data = JSON.parse(readFileSync(new URL('data/membership.account.json', `file://${EXAMPLES}`), 'utf8'))
const review = render(model, data)
const production = render(model, data, { production: true })

test('no warnings for the worked example', () => {
  assert.deepEqual(review.warnings, [])
  assert.deepEqual(production.warnings, [])
})

test('the review build asks about every pending rule and nothing else', () => {
  const asked = [...review.html.matchAll(/Rule (R-\d+) · /g)].map((m) => m[1]).sort()
  assert.deepEqual(asked, ['R-04', 'R-12', 'R-15'])
})

test('an open rule offers its options instead of Yes/No', () => {
  assert.match(review.html, /Freeze counts \(current guess\)/)
  assert.match(review.html, /Expiry moves later by the freeze length/)
})

test('shown counts come from the reviews', () => {
  assert.match(review.html, /Rule R-04 · shown 3×/)
  assert.match(review.html, /Rule R-12 · shown 2×/)
  assert.match(review.html, /Rule R-15 · new in v7/)
})

test('the review build contains every review element the screen lists', () => {
  for (const name of REVIEW_ELEMENTS) assert.ok(review.html.includes(`data-element="${name}"`), name)
})

test('the production build contains no review-only element', () => {
  for (const name of REVIEW_ELEMENTS) assert.ok(!production.html.includes(`data-element="${name}"`), name)
  assert.doesNotMatch(production.html, /REVIEW BUILD|Is that right\?|Before go-live|class="viewswitch"/)
})

test('"why?" explanations ship to production', () => {
  const count = (html) => (html.match(/class="why"/g) ?? []).length
  assert.equal(count(review.html), 5)
  assert.equal(count(production.html), 5)
})

test('an element not marked review-only ships to production', () => {
  const screen = model.screens['membership.account']
  const original = screen.fields['review-only']
  try {
    screen.fields['review-only'] = original.filter((n) => n !== 'what-changed')
    const html = render(model, data, { production: true }).html
    assert.ok(html.includes('data-element="what-changed"'))
  } finally {
    screen.fields['review-only'] = original
  }
})

test('text from the spec files is escaped', () => {
  const rule = model.rules['R-12']
  const original = rule.fields.statement
  try {
    rule.fields.statement = '<script>alert(1)</script>'
    const html = render(model, data).html
    assert.ok(!html.includes('<script>alert(1)</script>'))
    assert.ok(html.includes('&lt;script&gt;'))
  } finally {
    rule.fields.statement = original
  }
})

// ─── answers from the page (feedback loop, piece 1) ──────────────────────────
import vm from 'node:vm'
import { mkdtempSync, cpSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { ANSWERS_FILE_SRC } from '../src/render.js'
import { applyAnswers } from '../src/feedback.js'

const answersFile = vm.runInNewContext(`(${ANSWERS_FILE_SRC})`)

test('each question names its rule, and the page offers a role and a download', () => {
  const asked = [...review.html.matchAll(/class="q" data-rule="(R-\d+)"/g)].map((m) => m[1]).sort()
  assert.deepEqual(asked, ['R-04', 'R-12', 'R-15'])
  assert.match(review.html, /data-review="v7" data-screen="membership.account"/)
  for (const owner of ['membership manager', 'studio manager', 'training lead']) assert.match(review.html, new RegExp(`<option>${owner}</option>`))
  assert.match(review.html, /id="download"/)
})

test('the production build has no answer form', () => {
  assert.doesNotMatch(production.html, /Download answers|id="role"|class="send"|answersFile/)
})

test('the page script parses', () => {
  const script = review.html.match(/<script>([\s\S]*?)<\/script>/)[1]
  assert.doesNotThrow(() => new vm.Script(script))
})

test('a file built by the page is one holdfast answer accepts', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'holdfast-page-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  cpSync(EXAMPLES, dir, { recursive: true })
  // What the owner of R-04 and R-12 might click: an option button's full text, a No with a note, and one left blank.
  const file = answersFile('v7', 'membership.account', 'membership manager', '2026-12-09', [
    { rule: 'R-04', answer: 'Freeze counts (current guess)', comment: '' },
    { rule: 'R-12', answer: 'No', comment: '  more like $15  ' },
    { rule: 'R-15', answer: '', comment: 'ignored: no answer picked' },
  ])
  // Compare as JSON: that is what the page saves, and objects from the vm have another realm's prototypes.
  assert.deepEqual(JSON.parse(JSON.stringify(file.answers)), [
    { rule: 'R-04', role: 'membership manager', answer: 'Freeze counts (current guess)' },
    { rule: 'R-12', role: 'membership manager', answer: 'No', comment: 'more like $15' },
  ])
  const res = applyAnswers(dir, JSON.parse(JSON.stringify(file)))
  assert.equal(res.ok, true, JSON.stringify(res.errors.concat(res.failures)))
  assert.match(res.log.join('\n'), /R-04: Freeze counts \(current guess\) from the owner → confirmed/)
  assert.match(res.log.join('\n'), /R-12: recorded No from membership manager; not the owner/)
})
