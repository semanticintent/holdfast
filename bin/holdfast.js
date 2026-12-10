#!/usr/bin/env node
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs'
import { load, check, render, buildOrder } from '../src/index.js'
import { impact, impactLines, applyAnswers, applyAnswersToDir, nextReview, nextReviewToDir, requests, REQUEST_TO, startEpisodeInDir, stopEpisodeInDir } from '../src/feedback.js'
import { ids, list } from '../src/model.js'
import { wallConfig, wallFeed, watchWall } from '../src/wall.js'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const USAGE = `holdfast: Reaction-Driven Delivery tools

  holdfast check <dir>
      Run the spec checks (1–7), and the build plan checks (8–12) if <dir>
      holds a plan, on the .sil files in <dir>.
      Exits 1 if any check fails.

  holdfast review <dir> --data <file.json> [--out <file.html>] [--production]
      Generate the review build page for the screen named in <file.json>.
      --production leaves out every element the screen marks review-only.

  holdfast impact <dir> <rule-id | episode-id>
      What changing a rule touches, read from the build plan: where it
      lives, the lane or contract that holds it, what to rebuild or
      retest, the screens that show it, and the settled rules whose
      examples must stay green.

  holdfast answer <dir> --answers <file.json> [--write]
      Apply a review's answers: record each one on its rule and move the
      rule's status. An owner's No, Corrected or other option opens an
      episode; a new rule version is written only when the answer carries
      a replacement. Shows what would change; --write writes it, and only
      if every check passes on the result.

  holdfast next-review <dir> --id <v8> --date <YYYY-MM-DD> [--data <text>] [--go-live <date>] [--write]
      Write the next review: every pending rule, the closed episodes no
      review has listed (an open one is not in the build yet), and shown
      for rules the last review showed as new. Shows the file; --write
      writes it, and only if every check passes on the result.

  holdfast requests <dir> [--to integration|plan|owners]
      Open episodes a feedback agent left blocked: who must act (the
      to line of the blocked block), the request, and whether it is
      handled (a done line). A handled episode goes back to a feedback
      agent. Exits 1 if any request is still waiting.

  holdfast start <dir> <episode-id> [--by <who>]
  holdfast stop <dir> <episode-id>
      An agent runs start when it takes an open episode and stop when it
      stops, however it ended. start writes a started line (the time and
      who) and refuses an episode another agent has started; stop removes
      the line. requests and wall show the episode as being worked on.

  holdfast wall <dir> [--at <ISO date-time>] [--sequence <n>] [--out <folder>] [--watch [--every <min>]]
      Where the rules stand and who must act, as a feed for a WALL Pattern
      wall (github.com/semanticintent/wall-pattern): rules by status, open
      episodes, blocked ones by who must act, and failing checks. Prints the
      feed; --out writes wall.config.json and wall.feed.json into <folder>.
      --at sets the snapshot time (default now).
      --watch keeps the feed current while agents work: it rewrites it on
      every .sil change and every --every minutes (default 60), and counts
      what moved along each arrow since the last write and since midnight.
`

const [cmd, dir, ...rest] = process.argv.slice(2)
const opt = (name) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : undefined }

if (!cmd || cmd === '--help' || cmd === '-h' || !dir) {
  process.stdout.write(USAGE)
  process.exit(cmd && cmd !== '--help' && cmd !== '-h' ? 2 : 0)
}

if (!existsSync(dir) || !statSync(dir).isDirectory()) {
  process.stderr.write(`${dir} is not a folder: give the spec folder, then the ID (for example: holdfast impact spec ep-009)\n`)
  process.exit(2)
}
const model = load(dir)

if (cmd === 'check') {
  const { failures, register } = check(model)
  const counts = Object.entries(model.all.reduce((m, c) => ((m[c.construct] = (m[c.construct] ?? 0) + 1), m), {}))
  console.log(`${model.all.length} files: ${counts.map(([k, v]) => `${v} ${k}`).join(', ')}`)
  if (failures.length) {
    console.log(`\n${failures.length} check${failures.length > 1 ? 's' : ''} failed:`)
    for (const f of failures) console.log(`  check ${f.check}  ${f.id}: ${f.message}`)
  } else {
    console.log(Object.keys(model.plans).length ? 'All 12 checks pass (7 spec, 5 build plan).' : 'All 7 checks pass.')
  }
  console.log(`\nAssumption register (${register.length}): ${register.join(', ') || 'none'}`)
  if (Object.keys(model.plans).length) {
    const { waves, cycle } = buildOrder(model)
    const steps = [`contract pass (${Object.keys(model.contracts).join(', ') || 'none'})`]
    waves.forEach((w, i) => steps.push(`wave ${i + 1}: ${w.join(', ')}`))
    if (cycle.length) steps.push(`blocked by a cycle: ${cycle.join(', ')}`)
    steps.push('integration')
    console.log(`Build order: ${steps.join(' → ')}`)
  }
  process.exit(failures.length ? 1 : 0)
} else if (cmd === 'review') {
  const dataFile = opt('--data')
  if (!dataFile) { process.stderr.write('review needs --data <file.json>\n'); process.exit(2) }
  const { failures } = check(model)
  if (failures.length) {
    process.stderr.write(`Not generating: ${failures.length} check(s) fail. Run "holdfast check ${dir}".\n`)
    process.exit(1)
  }
  const data = JSON.parse(readFileSync(dataFile, 'utf8'))
  const { html, warnings } = render(model, data, { production: rest.includes('--production') })
  for (const w of warnings) process.stderr.write(`warning: ${w}\n`)
  const out = opt('--out')
  if (out) { writeFileSync(out, html); console.log(`Wrote ${out}`) } else process.stdout.write(html)
} else if (cmd === 'impact') {
  const target = rest[0]
  if (!target) { process.stderr.write('impact needs a rule or episode id\n'); process.exit(2) }
  const ep = model.episodes[target]
  const ruleIds = ep
    ? [...new Set([...ids(ep.fields.change), ...list(ep.fields.affects).flatMap((b) => b.split('\n')).map((l) => l.trim().split(/\s+/)[0])])].filter((id) => model.rules[id])
    : [target]
  if (ep && ruleIds.length === 0) { process.stderr.write(`${target} names no rule\n`); process.exit(1) }
  let bad = false
  for (const id of ruleIds) {
    const im = impact(model, id)
    if (im.error) { process.stderr.write(im.error + '\n'); bad = true; continue }
    console.log(`${id} v${im.version} · ${im.status} · lives: ${im.lives} · tier: ${im.tier}`)
    for (const l of impactLines(im)) console.log(`  ${l}`)
  }
  if (!Object.keys(model.plans).length) console.log('\n(no build plan in this folder: only the rule itself is known)')
  process.exit(bad ? 1 : 0)
} else if (cmd === 'answer') {
  const file = opt('--answers')
  if (!file) { process.stderr.write('answer needs --answers <file.json>\n'); process.exit(2) }
  const input = JSON.parse(readFileSync(file, 'utf8'))
  const write = rest.includes('--write')
  const res = (write ? applyAnswersToDir : applyAnswers)(dir, input)
  for (const e of res.errors) console.log(`error  ${e}`)
  for (const l of res.log) console.log(l)
  for (const k of res.keep ?? []) {
    console.log(`\n${k.episode}: ${k.rule}${k.version ? ` version ${k.version}` : ''} beside the settled rules it must keep green`)
    if (k.examples.length) { console.log(`  ${k.rule}${k.version ? ` v${k.version}` : ''} (new):`); for (const e of k.examples) console.log(`    ${e}`) }
    else console.log(`  ${k.rule}: no new examples yet`)
    for (const r of k.rules) { console.log(`  ${r.id} v${r.version} (${r.status}):`); for (const e of r.examples) console.log(`    ${e}`) }
  }
  if (res.warnings?.length) { console.log(''); for (const w of res.warnings) console.log(`warning  ${w}`) }
  if (res.failures.length) {
    console.log(`\nNot applied: ${res.failures.length} check(s) would fail on the result:`)
    for (const f of res.failures) console.log(`  check ${f.check}  ${f.id}: ${f.message}`)
    if (res.failures.some((f) => f.check === 3)) console.log('  (a rule in a contract can only change to a settled version; otherwise the plan must move it out of the contract first)')
  }
  if (res.todo.length) { console.log('\nStill to do:'); for (const t of res.todo) console.log(`  ${t}`) }
  const names = Object.keys(res.files)
  if (res.ok) console.log(`\n${write ? 'Wrote' : 'Would write'} ${names.length} file${names.length === 1 ? '' : 's'}: ${names.join(', ')}${write ? '' : '  (add --write to apply)'}`)
  process.exit(res.ok ? 0 : 1)
} else if (cmd === 'next-review') {
  const opts = { id: opt('--id'), date: opt('--date'), data: opt('--data'), goLive: opt('--go-live') }
  const write = rest.includes('--write')
  const res = (write ? nextReviewToDir : nextReview)(dir, opts)
  for (const e of res.errors) console.log(`error  ${e}`)
  for (const w of res.warnings) console.log(`warning  ${w}`)
  for (const l of res.log) console.log(l)
  if (res.failures.length) {
    console.log(`\nNot written: ${res.failures.length} check(s) would fail on the result:`)
    for (const f of res.failures) console.log(`  check ${f.check}  ${f.id}: ${f.message}`)
  }
  if (res.ok) {
    const names = Object.keys(res.files)
    console.log(`\n${res.review}`)
    console.log(`${write ? 'Wrote' : 'Would write'} ${names.join(', ')}${write ? '' : '  (add --write to apply)'}`)
  }
  process.exit(res.ok ? 0 : 1)
} else if (cmd === 'requests') {
  const to = opt('--to')
  if (to && !REQUEST_TO.includes(to)) { process.stderr.write(`--to must be one of ${REQUEST_TO.join(', ')}\n`); process.exit(2) }
  const rs = requests(model, { to })
  if (!rs.length) { console.log(to ? `No blocked episodes waiting on ${to}.` : 'No blocked episodes.'); process.exit(0) }
  const first = (s) => s.split('\n')[0]
  for (const r of rs) {
    console.log(`${r.episode}  ${r.rules.join(', ')}  to: ${r.to}${r.unknownTo ? ' (unknown: use ' + REQUEST_TO.join(', ') + ')' : ''}  ${r.state === 'working' ? `WORKING: started ${r.started.at}${r.started.by ? ' by ' + r.started.by : ''}` : r.state === 'handled' ? 'HANDLED: back to a feedback agent' : r.state === 'after' ? `AFTER ${r.after.join(', ')}: back to a feedback agent once ${r.after.length > 1 ? 'they close' : 'it closes'}` : 'waiting'}`)
    console.log(`  reason:  ${first(r.reason)}`)
    if (r.request) console.log(`  request: ${first(r.request)}`)
    if (r.done) console.log(`  done:    ${first(r.done)}`)
  }
  const waiting = rs.filter((r) => r.state === 'waiting').length
  const after = rs.filter((r) => r.state === 'after').length
  const working = rs.filter((r) => r.state === 'working').length
  console.log(`\n${rs.length} blocked, ${waiting} waiting, ${working ? `${working} being worked on, ` : ''}${after ? `${after} after another episode, ` : ''}${rs.length - waiting - after - working} handled`)
  process.exit(waiting ? 1 : 0)
} else if (cmd === 'start' || cmd === 'stop') {
  const id = rest[0]
  if (!id || id.startsWith('--')) { process.stderr.write(`give the episode: holdfast ${cmd} <dir> <episode-id>\n`); process.exit(2) }
  const res = cmd === 'start' ? startEpisodeInDir(dir, id, { by: opt('--by') ?? 'agent' }) : stopEpisodeInDir(dir, id)
  if (!res.ok) { process.stderr.write(`${res.error}\n`); process.exit(1) }
  console.log(cmd === 'start' ? `${id} started: ${res.text.match(/^started:\s+(.*)$/m)[1]}` : res.unchanged ? `${id} had no started line` : `${id} stopped`)
  process.exit(0)
} else if (cmd === 'wall') {
  if (rest.includes('--watch')) {
    const out = opt('--out')
    if (!out) { process.stderr.write('--watch needs --out <folder>\n'); process.exit(2) }
    const every = Number(opt('--every') ?? 60)
    if (!(every > 0)) { process.stderr.write('--every must be a number of minutes above 0\n'); process.exit(2) }
    console.log(`Watching ${dir}: ${join(out, 'wall.feed.json')} is rewritten on every change and every ${every} min. Ctrl-C stops.`)
    console.log(`Open the wall (https://semanticintent.github.io/wall-pattern/) and watch that file, or serve ${out} and point it at the URL.`)
    const stop = watchWall(dir, out, { everyMinutes: every, log: (m) => console.log(`${new Date().toTimeString().slice(0, 8)}  ${m}`) })
    process.on('SIGINT', () => { stop(); process.exit(0) })
  } else {
    let feed
    try {
      const seq = opt('--sequence')
      feed = wallFeed(model, { at: opt('--at') ?? new Date(), sequence: seq === undefined ? undefined : Number(seq) })
    } catch (e) { process.stderr.write(`${e.message}\n`); process.exit(2) }
    const out = opt('--out')
    if (!out) { console.log(JSON.stringify(feed, null, 2)); process.exit(0) }
    mkdirSync(out, { recursive: true })
    writeFileSync(join(out, 'wall.config.json'), JSON.stringify(wallConfig(model), null, 2) + '\n')
    writeFileSync(join(out, 'wall.feed.json'), JSON.stringify(feed, null, 2) + '\n')
    const v = feed.values
    console.log(`Wrote ${join(out, 'wall.config.json')} and ${join(out, 'wall.feed.json')}`)
    console.log(`  rules: ${v.assumed_n} assumed, ${v.shown_n} shown, ${v.settled_n} settled · episodes open: ${v.changing_n} · waiting: ${v.waiting_n} (owners ${v.owners_n}, integration ${v.integration_n}, plan ${v.plan_n}) · checks failing: ${v.checks_failing}`)
    process.exit(0)
  }
} else {
  process.stderr.write(`Unknown command "${cmd}".\n\n${USAGE}`)
  process.exit(2)
}
