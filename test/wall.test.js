import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, cpSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { load } from '../src/index.js'
import { wallConfig, wallFeed, WALL_ID } from '../src/wall.js'

const EXAMPLES = new URL('../spec/examples/', import.meta.url).pathname

/** A fresh copy of the worked example; tests never touch spec/examples. */
function copy(t) {
  const dir = mkdtempSync(join(tmpdir(), 'holdfast-wall-'))
  cpSync(EXAMPLES, dir, { recursive: true })
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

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

const AT = '2026-12-01T12:00:00Z'

test('wall: config and feed fit together', () => {
  const model = load(EXAMPLES)
  const config = wallConfig(model)
  const feed = wallFeed(model, { at: AT, sequence: 4 })
  assert.equal(feed.wallId, config.id)
  assert.equal(config.id, WALL_ID)
  assert.equal(feed.generatedAt, '2026-12-01T12:00:00.000Z')
  assert.equal(feed.sequence, 4)
  const indicators = config.steps.flatMap((s) => [s.hero, ...(s.indicators ?? [])].map((d) => d.id))
  assert.deepEqual([...indicators].sort(), Object.keys(feed.values).sort(), 'every indicator has a value and every value an indicator')
  const steps = new Set(config.steps.map((s) => s.id))
  for (const k of config.connectors) assert.ok(steps.has(k.from) && steps.has(k.to), k.id)
  for (const s of Object.keys(feed.ages)) assert.ok(steps.has(s), s)
  assert.equal(config.title, 'Holdfast · membership.billing')
})

test('wall: the worked example, rule by rule', () => {
  const feed = wallFeed(load(EXAMPLES), { at: AT })
  // R-15 assumed; R-04 and R-12 shown; R-07 confirmed; R-09 locked.
  assert.deepEqual(feed.values, {
    assumed_n: 1, shown_n: 2, golive_soon: 0, settled_n: 2, confirmed_n: 1, locked_n: 1, checks_failing: 0,
    changing_n: 0, back_n: 0, waiting_n: 0, owners_n: 0, integration_n: 0, plan_n: 0,
  })
  // R-04 was first shown on v5, 2026-11-24: 7.5 days before AT.
  assert.deepEqual(feed.ages, { shown: { oldestHours: 180 } })
  assert.deepEqual(feed.exceptions, [])
})

test('wall: pending rules count toward go-live only in the last 7 days before it', () => {
  const model = load(EXAMPLES) // go-live 2026-12-18 on v7
  assert.equal(wallFeed(model, { at: '2026-12-10T12:00:00Z' }).values.golive_soon, 0)
  assert.equal(wallFeed(model, { at: '2026-12-12T12:00:00Z' }).values.golive_soon, 3)
  assert.equal(wallFeed(model, { at: '2026-12-25T12:00:00Z' }).values.golive_soon, 0)
})

test('wall: an episode blocked to the owners lights the owners, with their question as the exception', (t) => {
  const dir = copy(t)
  writeFileSync(join(dir, 'ep-009.sil'), episode('ep-009', 'open', [
    'reason:    keep-green conflict',
    'to:        owners',
    'rules:     R-12, R-07',
    'ask:       For a 6:00 pm class cancelled at 6:10 pm, is the fee $15 or $20?',
  ]))
  const feed = wallFeed(load(dir), { at: '2026-12-10T12:00:00Z' })
  assert.equal(feed.values.changing_n, 1)
  assert.equal(feed.values.waiting_n, 1)
  assert.equal(feed.values.owners_n, 1)
  assert.equal(feed.values.integration_n + feed.values.plan_n, 0)
  assert.deepEqual(feed.exceptions, [{
    id: 'ep-009:owners',
    type: 'owners',
    step: 'waiting',
    ref: 'ep-009',
    text: 'ep-009 (R-12, R-07): For a 6:00 pm class cancelled at 6:10 pm, is the fee $15 or $20?',
    openedAt: '2026-12-09',
  }])
  assert.deepEqual(feed.ages.waiting, { oldestHours: 36 })
})

test('wall: a handled request leaves the waiting step and counts as back to an agent', (t) => {
  const dir = copy(t)
  writeFileSync(join(dir, 'ep-009.sil'), episode('ep-009', 'open', [
    'reason:    an out-of-scope test encoding the old value',
    'to:        integration',
    'request:   change the two e2e tests',
    'done:      2026-12-10 integration pass: tests read the fee from the rule table',
  ]))
  writeFileSync(join(dir, 'ep-010.sil'), episode('ep-010', 'open', [
    'reason:    contract change',
    'to:        plan',
    'request:   re-freeze C-04',
  ]))
  const v = wallFeed(load(dir), { at: AT }).values
  assert.deepEqual([v.changing_n, v.back_n, v.waiting_n, v.integration_n, v.plan_n], [2, 1, 1, 0, 1])
})

test('wall: a failing check is an exception and an indicator', (t) => {
  const dir = copy(t)
  const p = join(dir, 'R-09.rule.sil')
  writeFileSync(p, readFileSync(p, 'utf8').replace(/^status:(\s+)locked/m, 'status:$1assumed'))
  const feed = wallFeed(load(dir), { at: AT })
  assert.equal(feed.values.checks_failing, 1)
  assert.equal(feed.exceptions[0].type, 'check')
  assert.equal(feed.exceptions[0].id, 'check-3:R-09')
})

test('wall: a closed episode is not open, and a date that is not one is refused', (t) => {
  const dir = copy(t)
  writeFileSync(join(dir, 'ep-009.sil'), episode('ep-009', 'closed'))
  assert.equal(wallFeed(load(dir), { at: AT }).values.changing_n, 0)
  assert.throws(() => wallFeed(load(dir), { at: 'tomorrow' }), /not a date/)
})
