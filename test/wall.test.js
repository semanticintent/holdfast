import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, cpSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { load, check } from '../src/index.js'
import { requests } from '../src/feedback.js'
import { wallConfig, wallFeed, wallState, wallFlows, watchWall, WALL_ID } from '../src/wall.js'
import { startEpisodeInDir, stopEpisodeInDir } from '../src/feedback.js'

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
    changing_n: 0, back_n: 0, working_n: 0, working_long: 0, waiting_n: 0, owners_n: 0, integration_n: 0, plan_n: 0,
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
  assert.equal(feed.values.changing_n, 0, 'a blocked episode is waiting, not queued')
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
  assert.deepEqual([v.changing_n, v.back_n, v.waiting_n, v.integration_n, v.plan_n], [1, 1, 1, 0, 1])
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

// ─── watching ────────────────────────────────────────────────────────────────

const st = (rules, episodes, done = {}) => ({ rules, episodes, done })

test('wallFlows: each move along each connector, and totals since the window began', () => {
  const prev = st({ 'R-1': 'assumed', 'R-2': 'shown', 'R-3': 'confirmed' }, { 'ep-1': 'working', 'ep-2': 'waiting', 'ep-3': 'working', 'ep-5': 'queued' })
  const cur = st({ 'R-1': 'shown', 'R-2': 'confirmed', 'R-3': 'confirmed', 'R-4': 'assumed' }, { 'ep-1': 'waiting', 'ep-2': 'queued', 'ep-3': 'closed', 'ep-4': 'queued', 'ep-5': 'working' }, { 'ep-2': true })
  const f = wallFlows(prev, cur, { next: { sinceLastUpdate: 1, sinceShiftStart: 5 } })
  const last = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.sinceLastUpdate]))
  assert.deepEqual(last, { asked: 1, answered: 1, opened: 1, taken: 1, blocked: 1, handled: 1, next: 1 })
  assert.equal(f.next.sinceShiftStart, 6, 'totals carry on from the previous flows')
  assert.equal(f.asked.sinceShiftStart, 1)
})

test('wallFlows: nothing moves between a state and itself; a new rule has not moved; a new blocked episode was opened and blocked', () => {
  const s = st({ 'R-1': 'shown' }, { 'ep-1': 'working' }, { 'ep-1': true })
  assert.ok(Object.values(wallFlows(s, s)).every((v) => v.sinceLastUpdate === 0))
  const f = wallFlows(st({}, {}), st({ 'R-1': 'confirmed' }, { 'ep-1': 'waiting', 'ep-2': 'closed', 'ep-3': 'working' }))
  assert.deepEqual([f.answered.sinceLastUpdate, f.opened.sinceLastUpdate, f.taken.sinceLastUpdate, f.blocked.sinceLastUpdate, f.next.sinceLastUpdate], [0, 2, 1, 1, 0])
})

test('wallFlows: a claim released on a waiting episode is not a new block; a different block is', () => {
  const held = { rules: {}, episodes: { 'ep-1': 'working' }, done: {}, blocks: { 'ep-1': 'integration|tests write $10' } }
  const released = { ...held, episodes: { 'ep-1': 'waiting' } }
  assert.equal(wallFlows(held, released).blocked.sinceLastUpdate, 0, 'same block as before it was taken')
  const reblocked = { ...released, blocks: { 'ep-1': 'plan|contract change' } }
  assert.equal(wallFlows(held, reblocked).blocked.sinceLastUpdate, 1, 'blocked again, for something else')
  const fresh = { ...held, blocks: {} }
  assert.equal(wallFlows(fresh, released).blocked.sinceLastUpdate, 1, 'blocked for the first time')
})

test('wallState: an episode is queued, working, waiting, or closed', (t) => {
  const dir = copy(t)
  writeFileSync(join(dir, 'ep-009.sil'), episode('ep-009', 'open', ['reason:    x', 'to:        owners']))
  writeFileSync(join(dir, 'ep-010.sil'), episode('ep-010', 'open', ['reason:    x', 'to:        integration', 'done:      2026-12-10 done']))
  writeFileSync(join(dir, 'ep-011.sil'), episode('ep-011', 'open'))
  writeFileSync(join(dir, 'ep-012.sil'), episode('ep-012', 'superseded'))
  writeFileSync(join(dir, 'ep-013.sil'), episode('ep-013', 'open', ['reason:    x', 'to:        integration']).replace(/^status:.*$/m, '$&\nstarted:  2026-12-10T09:00:00.000Z · integration agent'))
  const s = wallState(load(dir))
  assert.deepEqual(['ep-009', 'ep-010', 'ep-011', 'ep-012', 'ep-013'].map((e) => s.episodes[e]), ['waiting', 'queued', 'queued', 'closed', 'working'])
  assert.deepEqual([s.done['ep-010'], s.done['ep-011']], [true, false])
  assert.equal(s.rules['R-15'], 'assumed')
})

test('watchWall: rewrites the feed when a .sil file changes, with the move counted, once', async (t) => {
  const dir = copy(t)
  const out = mkdtempSync(join(tmpdir(), 'holdfast-wall-out-'))
  t.after(() => rmSync(out, { recursive: true, force: true }))
  const stop = watchWall(dir, out, { debounceMs: 300, pollMs: 20 })
  t.after(stop)
  const feed = () => JSON.parse(readFileSync(join(out, 'wall.feed.json'), 'utf8'))
  assert.equal(feed().sequence, 1)
  assert.ok(JSON.parse(readFileSync(join(out, 'wall.config.json'), 'utf8')).connectors.every((k) => k.showFlow === true))
  writeFileSync(join(dir, 'ep-009.sil'), episode('ep-009', 'open', ['reason:    x', 'to:        owners']))
  // Wait for the write this change causes; a late event from the copy may cause one before it.
  for (let i = 0; i < 100 && feed().values.owners_n !== 1; i++) await new Promise((r) => setTimeout(r, 50))
  await new Promise((r) => setTimeout(r, 600))
  const f = feed()
  assert.equal(f.sequence, 2, 'one change, one write: the file event and the folder check do not both write it')
  assert.equal(f.values.owners_n, 1)
  assert.deepEqual([f.flows.opened.sinceShiftStart, f.flows.blocked.sinceShiftStart], [1, 1])
})

test('watchWall: a file caught halfway through writing shows as failing checks, and clears when it is whole', async (t) => {
  const dir = copy(t)
  const out = mkdtempSync(join(tmpdir(), 'holdfast-wall-out-'))
  t.after(() => rmSync(out, { recursive: true, force: true }))
  const stop = watchWall(dir, out, { debounceMs: 50, pollMs: 200 })
  t.after(stop)
  const feed = () => JSON.parse(readFileSync(join(out, 'wall.feed.json'), 'utf8'))
  const wait = async (ok) => { for (let i = 0; i < 100 && !ok(feed()); i++) await new Promise((r) => setTimeout(r, 50)) }
  const whole = readFileSync(join(dir, 'R-12.rule.sil'), 'utf8')
  writeFileSync(join(dir, 'R-12.rule.sil'), whole.slice(0, 60))
  await wait((f) => f.values.checks_failing > 0)
  assert.ok(feed().values.checks_failing > 0)
  writeFileSync(join(dir, 'R-12.rule.sil'), whole)
  await wait((f) => f.values.checks_failing === 0 && f.sequence > 2)
  assert.equal(feed().values.checks_failing, 0)
})

test('watchWall: the totals since the window began start again at local midnight', async (t) => {
  const dir = copy(t)
  const out = mkdtempSync(join(tmpdir(), 'holdfast-wall-out-'))
  t.after(() => rmSync(out, { recursive: true, force: true }))
  let clock = new Date(2026, 11, 10, 23, 0)
  const stop = watchWall(dir, out, { debounceMs: 50, pollMs: 200, now: () => clock })
  t.after(stop)
  const feed = () => JSON.parse(readFileSync(join(out, 'wall.feed.json'), 'utf8'))
  const wait = async (ok) => { for (let i = 0; i < 100 && !ok(feed()); i++) await new Promise((r) => setTimeout(r, 50)) }
  writeFileSync(join(dir, 'ep-009.sil'), episode('ep-009', 'open'))
  await wait((f) => f.values.changing_n === 1)
  assert.equal(feed().flows.opened.sinceShiftStart, 1)
  clock = new Date(2026, 11, 11, 0, 30)
  writeFileSync(join(dir, 'ep-010.sil'), episode('ep-010', 'open'))
  await wait((f) => f.values.changing_n === 2)
  assert.equal(feed().flows.opened.sinceShiftStart, 1, 'a new day: only the move after midnight counts')
})

// ─── an agent at work ────────────────────────────────────────────────────────

test('start and stop: an agent takes an open episode and lets it go', (t) => {
  const dir = copy(t)
  writeFileSync(join(dir, 'ep-009.sil'), episode('ep-009', 'open'))
  const res = startEpisodeInDir(dir, 'ep-009', { by: 'feedback agent', at: '2026-12-10T09:00:00Z' })
  assert.equal(res.ok, true)
  const text = readFileSync(join(dir, 'ep-009.sil'), 'utf8')
  assert.match(text, /^status:   open\nstarted:  2026-12-10T09:00:00.000Z · feedback agent$/m)
  assert.deepEqual(check(load(dir)).failures, [], 'a started line keeps every check passing')
  const again = startEpisodeInDir(dir, 'ep-009', { by: 'another agent' })
  assert.equal(again.ok, false, 'a second agent cannot take it')
  assert.match(again.error, /started at 2026-12-10T09:00:00.000Z by feedback agent/)
  assert.equal(stopEpisodeInDir(dir, 'ep-009').ok, true)
  assert.doesNotMatch(readFileSync(join(dir, 'ep-009.sil'), 'utf8'), /^started:/m)
  assert.equal(stopEpisodeInDir(dir, 'ep-009').unchanged, true)
  assert.equal(startEpisodeInDir(dir, 'ep-009').ok, true, 'once stopped, it can be taken again')
})

test('start: refuses a closed episode, one waiting on the owners, and one that does not exist', (t) => {
  const dir = copy(t)
  writeFileSync(join(dir, 'ep-009.sil'), episode('ep-009', 'closed'))
  writeFileSync(join(dir, 'ep-010.sil'), episode('ep-010', 'open', ['reason:    conflict', 'to:        owners']))
  writeFileSync(join(dir, 'ep-011.sil'), episode('ep-011', 'open', ['reason:    conflict', 'to:        owners', 'done:      2026-12-11 owners answered in v9']))
  assert.match(startEpisodeInDir(dir, 'ep-009').error, /closed, not open/)
  assert.match(startEpisodeInDir(dir, 'ep-010').error, /waiting on the owners/)
  assert.equal(startEpisodeInDir(dir, 'ep-011').ok, true, 'once the owners have answered, an agent may take it')
  assert.match(startEpisodeInDir(dir, 'ep-099').error, /no episode ep-099/)
  assert.match(startEpisodeInDir(dir, 'R-12').error, /no episode R-12/)
})

test('wall: an agent at work is neither queued nor waiting, and one working over an hour is flagged', (t) => {
  const dir = copy(t)
  writeFileSync(join(dir, 'ep-009.sil'), episode('ep-009', 'open', ['reason:    old literal', 'to:        integration']))
  writeFileSync(join(dir, 'ep-010.sil'), episode('ep-010', 'open'))
  startEpisodeInDir(dir, 'ep-009', { by: 'integration agent', at: '2026-12-10T09:00:00Z' })
  startEpisodeInDir(dir, 'ep-010', { by: 'feedback agent', at: '2026-12-10T10:20:00Z' })
  const feed = wallFeed(load(dir), { at: '2026-12-10T10:30:00Z' })
  const v = feed.values
  assert.deepEqual([v.changing_n, v.working_n, v.working_long, v.waiting_n, v.integration_n], [0, 2, 1, 0, 0])
  assert.deepEqual(feed.ages.working, { oldestHours: 1.5 })
  assert.deepEqual(feed.exceptions.map((e) => [e.id, e.type, e.step]), [['ep-009:agent', 'agent', 'working']])
  assert.match(feed.exceptions[0].text, /started 2026-12-10T09:00:00.000Z by integration agent and not stopped/)
  const r = requests(load(dir))
  assert.deepEqual(r.map((x) => [x.episode, x.state, x.started.by]), [['ep-009', 'working', 'integration agent']])
})
