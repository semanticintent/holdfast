import { watch, writeFileSync, renameSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { check } from './check.js'
import { load } from './model.js'
import { ids, pending } from './model.js'
import { requests, subfields } from './feedback.js'

/*
 * A feed for a WALL Pattern wall (https://github.com/semanticintent/wall-pattern):
 * where the rules stand and where a person must act. The config is the wall's fixed
 * shape; the feed is what is true now. The feed carries no deltas: the wall works out
 * what changed by comparing snapshots.
 */

export const WALL_ID = 'holdfast'
const DAY = 24

/**
 * The wall's shape. Changes only when Holdfast does. With flows, the connectors show
 * how many rules and episodes moved along them (only `--watch` can count moves).
 */
export function wallConfig(model, { flows = false } = {}) {
  const specs = Object.keys(model.specs)
  return {
    schemaVersion: '1.0',
    id: WALL_ID,
    title: specs.length === 1 ? `Holdfast · ${specs[0]}` : 'Holdfast',
    eyebrow: 'HOLDFAST · WHERE THE RULES STAND',
    display: {
      layout: 'row',
      theme: 'dark',
      accent: '#2BA39A',
      refresh: { mode: 'live', staleAfterMinutes: 7 * DAY * 60 },
      delta: { baseline: 'lastUpdate', window: 'day', fadeSeconds: 30 },
      motion: { pulseOnChange: true, flowDots: false, respectReducedMotion: true },
    },
    loops: [
      { id: 'rules', name: 'A rule from guess to settled', color: '#34475C', lineStyle: 'solid' },
      { id: 'loop', name: 'An answer back into the build', color: '#2BA39A', lineStyle: 'dashed' },
    ],
    steps: [
      {
        id: 'assumed', name: 'Assumed', subtitle: 'Guessed, not yet asked', loop: 'rules',
        hero: { id: 'assumed_n', label: 'Rules', goodDirection: 'down' },
      },
      {
        id: 'shown', name: 'Shown', subtitle: 'Asked, no answer yet', loop: 'rules',
        hero: { id: 'shown_n', label: 'Rules', goodDirection: 'down' },
        indicators: [
          { id: 'golive_soon', label: 'Go live as guessed within 7 days', goodDirection: 'down', thresholds: { watch: 1, act: 5 } },
        ],
        age: { label: 'Oldest question', targetHours: 7 * DAY },
      },
      {
        id: 'settled', name: 'Settled', subtitle: 'Confirmed or locked', loop: 'rules',
        hero: { id: 'settled_n', label: 'Rules', goodDirection: 'up' },
        indicators: [
          { id: 'confirmed_n', label: 'Confirmed', goodDirection: 'neutral' },
          { id: 'locked_n', label: 'Locked', goodDirection: 'neutral' },
          { id: 'checks_failing', label: 'Checks failing', goodDirection: 'down', thresholds: { watch: 1, act: 1 } },
        ],
      },
      {
        id: 'changing', name: 'Changing', subtitle: 'Episodes open', loop: 'loop',
        hero: { id: 'changing_n', label: 'Episodes', goodDirection: 'down' },
        indicators: [
          { id: 'back_n', label: 'Back to an agent', goodDirection: 'neutral' },
        ],
        age: { label: 'Oldest open', targetHours: 3 * DAY },
      },
      {
        id: 'waiting', name: 'Waiting on someone', subtitle: 'Blocked episodes', loop: 'loop',
        hero: { id: 'waiting_n', label: 'Waiting', goodDirection: 'down', thresholds: { watch: 1, act: 3 } },
        indicators: [
          { id: 'owners_n', label: 'On the owners', goodDirection: 'down', thresholds: { watch: 1, act: 1 } },
          { id: 'integration_n', label: 'On the integration pass', goodDirection: 'down', thresholds: { watch: 1, act: 3 } },
          { id: 'plan_n', label: 'On the plan', goodDirection: 'down', thresholds: { watch: 1, act: 3 } },
        ],
        age: { label: 'Oldest waiting', targetHours: 2 * DAY },
      },
    ],
    connectors: [
      { id: 'asked', from: 'assumed', to: 'shown', caption: 'asked', loop: 'rules', showFlow: flows },
      { id: 'answered', from: 'shown', to: 'settled', caption: 'Yes', loop: 'rules', showFlow: flows },
      { id: 'corrected', from: 'settled', to: 'changing', caption: 'answer', loop: 'loop', showFlow: flows },
      {
        id: 'blocked', from: 'changing', to: 'waiting', caption: 'blocked', loop: 'loop', showFlow: flows,
        stallWhen: { step: 'waiting', stateAtLeast: 'act' }, stallCaption: 'act',
      },
      { id: 'handled', from: 'waiting', to: 'changing', caption: 'handled', loop: 'loop', route: 'outside', showFlow: flows },
      { id: 'next', from: 'changing', to: 'shown', caption: 'closed → next review', loop: 'loop', route: 'outside', showFlow: flows },
    ],
    exceptions: {
      enabled: true,
      title: 'Who must act',
      placement: 'panel',
      types: [
        { id: 'owners', label: 'The owners', shortLabel: 'Owners' },
        { id: 'integration', label: 'The integration pass', shortLabel: 'Integration' },
        { id: 'plan', label: 'The plan', shortLabel: 'Plan' },
        { id: 'unrouted', label: 'Not routed', shortLabel: 'Unrouted' },
        { id: 'check', label: 'A check fails', shortLabel: 'Check' },
      ],
      thresholds: { watch: 1, act: 3 },
      showOnSteps: true,
    },
    changeLog: { enabled: true, maxItems: 8 },
  }
}

const hoursSince = (at, date) => {
  const t = Date.parse(String(date ?? ''))
  return Number.isNaN(t) ? undefined : Math.max(0, Math.round(((at - t) / 3_600_000) * 10) / 10)
}
const oldest = (at, dates) => {
  const hs = dates.map((d) => hoursSince(at, d)).filter((h) => h !== undefined)
  return hs.length ? { oldestHours: Math.max(...hs) } : undefined
}
const firstLine = (s) => String(s ?? '').split('\n')[0].trim()

/**
 * What is true now, as a WALL feed. `at` is the snapshot time (a Date or ISO string;
 * default now): ages are measured to it, and "within 7 days" of go-live counts from it.
 */
export function wallFeed(model, { at = new Date(), sequence, flows } = {}) {
  const when = new Date(at)
  if (Number.isNaN(when.getTime())) throw new Error(`not a date: ${at}`)
  const now = when.getTime()
  const rules = Object.values(model.rules)
  const status = (s) => rules.filter((r) => r.fields.status === s)
  const waitingOn = pending(model)

  // Go-live: the latest review's date. Rules still pending then go live as guessed.
  const goLive = model.latest?.fields['go-live']
  const daysToGoLive = goLive ? (Date.parse(goLive) - now) / 86_400_000 : undefined
  const goLiveSoon = daysToGoLive !== undefined && daysToGoLive >= -1 && daysToGoLive <= 7 ? waitingOn.length : 0

  const open = Object.values(model.episodes).filter((e) => e.fields.status === 'open')
  const reqs = requests(model)
  const waiting = reqs.filter((r) => r.state === 'waiting')
  const back = reqs.filter((r) => r.state !== 'waiting')
  const failures = check(model).failures

  // When each shown rule was first asked: the date of the first review that showed it.
  const firstShown = (id) => model.reviews.find((r) => ids(r.fields.shown).includes(id))?.fields.date
  const episodeDate = (id) => model.episodes[id]?.fields.date

  const exceptions = [
    ...waiting.map((r) => {
      const b = subfields(model.episodes[r.episode].fields.blocked)
      const type = ['owners', 'integration', 'plan'].includes(r.to) ? r.to : 'unrouted'
      return {
        id: `${r.episode}:${type}`,
        type,
        step: 'waiting',
        ref: r.episode,
        text: `${r.episode} (${(b.rules ? ids(b.rules.split(/,\s*/)) : r.rules).join(', ')}): ${firstLine(b.ask) || firstLine(r.request) || firstLine(r.reason)}`,
        ...(episodeDate(r.episode) ? { openedAt: String(episodeDate(r.episode)) } : {}),
      }
    }),
    ...failures.map((f) => ({
      id: `check-${f.check}:${f.id}`,
      type: 'check',
      step: 'settled',
      ref: f.id,
      text: `check ${f.check} ${f.id}: ${f.message}`,
    })),
  ]

  const ages = {
    shown: oldest(now, status('shown').map((r) => firstShown(r.id))),
    changing: oldest(now, open.map((e) => e.fields.date)),
    waiting: oldest(now, waiting.map((r) => episodeDate(r.episode))),
  }

  return {
    schemaVersion: '1.0',
    wallId: WALL_ID,
    generatedAt: when.toISOString(),
    ...(sequence !== undefined ? { sequence } : {}),
    values: {
      assumed_n: status('assumed').length,
      shown_n: status('shown').length,
      golive_soon: goLiveSoon,
      settled_n: status('confirmed').length + status('locked').length,
      confirmed_n: status('confirmed').length,
      locked_n: status('locked').length,
      checks_failing: failures.length,
      changing_n: open.length,
      back_n: back.length,
      waiting_n: waiting.length,
      owners_n: waiting.filter((r) => r.to === 'owners').length,
      integration_n: waiting.filter((r) => r.to === 'integration').length,
      plan_n: waiting.filter((r) => r.to === 'plan').length,
    },
    ages: Object.fromEntries(Object.entries(ages).filter(([, v]) => v)),
    ...(flows ? { flows } : {}),
    exceptions,
  }
}

// ─── Watching: flows from one snapshot to the next ──────────────────────────

const SETTLED = ['confirmed', 'locked']

/**
 * Where each rule and episode is now, as much as flows need: a rule's status, and an
 * episode's state (open, waiting on someone, back to an agent, or closed).
 */
export function wallState(model) {
  const reqs = Object.fromEntries(requests(model).map((r) => [r.episode, r.state === 'waiting' ? 'waiting' : 'back']))
  return {
    rules: Object.fromEntries(Object.values(model.rules).map((r) => [r.id, r.fields.status])),
    episodes: Object.fromEntries(Object.values(model.episodes).map((e) => [
      e.id,
      e.fields.status === 'open' ? (reqs[e.id] ?? 'open') : 'closed',
    ])),
  }
}

/**
 * How many rules and episodes moved along each connector between two states, and in
 * total since the window began (`before`, the previous flows, carries the totals).
 * A rule or episode seen for the first time has not moved, except an episode that
 * arrives open: an answer opened it.
 */
export function wallFlows(prev, cur, before = {}) {
  const n = { asked: 0, answered: 0, corrected: 0, blocked: 0, handled: 0, next: 0 }
  for (const [id, status] of Object.entries(cur.rules)) {
    const was = prev.rules[id]
    if (was === undefined) continue
    if (was === 'assumed' && status === 'shown') n.asked++
    if (!SETTLED.includes(was) && SETTLED.includes(status)) n.answered++
  }
  for (const [id, state] of Object.entries(cur.episodes)) {
    const was = prev.episodes[id]
    if (was === undefined) { if (state !== 'closed') n.corrected++; if (state === 'waiting') n.blocked++; continue }
    if (was !== 'waiting' && was !== 'closed' && state === 'waiting') n.blocked++
    if (was === 'waiting' && state !== 'waiting') n.handled++
    if (was !== 'closed' && state === 'closed') n.next++
  }
  return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, {
    sinceLastUpdate: v,
    sinceShiftStart: (before[k]?.sinceShiftStart ?? 0) + v,
  }]))
}

/** The .sil files' names, sizes and modification times: changes when any file does. */
const signature = (dir) => {
  try {
    return readdirSync(dir).filter((f) => f.endsWith('.sil')).sort()
      .map((f) => { const st = statSync(join(dir, f)); return `${f}:${st.size}:${st.mtimeMs}` }).join('|')
  } catch { return '' }
}

const writeAtomic = (path, text) => { writeFileSync(path + '.tmp', text); renameSync(path + '.tmp', path) }
const localDay = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`

/**
 * Keep <out>/wall.feed.json current: write it now, again whenever a file in <dir>
 * changes, and every `everyMinutes` so ages stay true on a quiet day. Flows count
 * moves since the previous write and since local midnight; the previous snapshot is
 * held here, in memory, and nowhere else. A spec folder that does not load is skipped
 * until the next change. File events can be missed (macOS drops some under load), so
 * the folder's file list, sizes and times are also compared every `pollMs`. Returns stop().
 */
export function watchWall(dir, out, { everyMinutes = 60, debounceMs = 300, pollMs = 2000, now = () => new Date(), log = () => {} } = {}) {
  mkdirSync(out, { recursive: true })
  let prev, flows = {}, sequence = 0, day, timer, seen
  const write = (why) => {
    seen = signature(dir)
    let model
    try { model = load(dir) } catch (e) { log(`skipped (${why}): ${e.message}`); return }
    const at = now()
    if (localDay(at) !== day) { flows = {}; day = localDay(at) }
    const cur = wallState(model)
    flows = prev ? wallFlows(prev, cur, flows) : wallFlows(cur, cur, flows)
    prev = cur
    sequence++
    const feed = wallFeed(model, { at, sequence, flows })
    if (sequence === 1) writeAtomic(join(out, 'wall.config.json'), JSON.stringify(wallConfig(model, { flows: true }), null, 2) + '\n')
    writeAtomic(join(out, 'wall.feed.json'), JSON.stringify(feed, null, 2) + '\n')
    const moved = Object.entries(flows).filter(([, f]) => f.sinceLastUpdate).map(([k, f]) => `${k} ${f.sinceLastUpdate}`)
    const v = feed.values
    log(`#${sequence} ${why}: waiting ${v.waiting_n} (owners ${v.owners_n}), episodes open ${v.changing_n}, settled ${v.settled_n}${moved.length ? ` · moved: ${moved.join(', ')}` : ''}`)
  }
  write('start')
  const watcher = watch(dir, (_, file) => {
    if (file && !String(file).endsWith('.sil')) return
    clearTimeout(timer)
    timer = setTimeout(() => write(`${file ?? 'change'}`), debounceMs)
  })
  const tick = setInterval(() => write('timer'), everyMinutes * 60_000)
  const poll = setInterval(() => { if (signature(dir) !== seen) { clearTimeout(timer); write('poll') } }, pollMs)
  return () => { watcher.close(); clearInterval(tick); clearInterval(poll); clearTimeout(timer) }
}
