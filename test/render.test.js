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
