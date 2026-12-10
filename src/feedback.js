import { readdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { list, ids, load } from './model.js'
import { check } from './check.js'

export const REVIEW_ANSWERS = ['Yes', 'No', 'Corrected', "Don't understand"]
const CURRENT_GUESS = '(current guess)'

// ─── impact ──────────────────────────────────────────────────────────────────

/**
 * What changing one rule touches, read from the plan.
 * tier: 'data' (rule-table or config: values only), 'lane' (one lane's code) or
 * 'contract' (a frozen contract: re-freeze, every lane that uses it).
 */
export function impact(model, ruleId) {
  const rule = model.rules[ruleId]
  if (!rule) return { rule: ruleId, error: `rule ${ruleId} not found` }
  const f = rule.fields
  const placedIn =
    Object.values(model.lanes).find((l) => ids(l.fields.rules).includes(ruleId)) ??
    Object.values(model.contracts).find((c) => ids(c.fields.rules).includes(ruleId))
  const inContract = placedIn && model.contracts[placedIn.id] === placedIn
  const tier = f.lives === 'contract' || inContract ? 'contract' : f.lives === 'lane' ? 'lane' : 'data'

  // Lanes to rebuild or retest.
  let touched = []
  if (placedIn && inContract) touched = ids(placedIn.fields['used-by']).filter((id) => model.lanes[id])
  else if (placedIn) touched = [placedIn.id]
  const dependents = (id) => Object.values(model.lanes).filter((l) => ids(l.fields['depends-on']).includes(id)).map((l) => l.id)
  const retest = new Set()
  const queue = [...touched]
  while (queue.length) for (const d of dependents(queue.shift())) if (!retest.has(d) && !touched.includes(d)) { retest.add(d); queue.push(d) }

  // Settled rules in everything touched: their examples must stay green.
  const holders = [placedIn?.id, ...touched].filter(Boolean)
  const protect = [...new Set(holders.flatMap((id) => ids((model.lanes[id] ?? model.contracts[id]).fields.rules)))]
    .filter((id) => id !== ruleId && ['confirmed', 'locked'].includes(model.rules[id]?.fields.status))

  return {
    rule: ruleId,
    version: rule.version,
    status: f.status,
    lives: f.lives,
    placedIn: placedIn ? { id: placedIn.id, kind: inContract ? 'contract' : 'lane', owns: ids(placedIn.fields.owns) } : null,
    tier,
    rebuild: inContract ? touched : tier === 'lane' ? touched : [],
    retest: [...(tier === 'data' ? touched : []), ...retest],
    screens: Object.values(model.screens).filter((s) => ids(s.fields.rules).includes(ruleId)).map((s) => s.id),
    protect,
    examples: list(f.examples),
  }
}

const TIER_TEXT = {
  data: 'values only: change its rows or config; no lane code should change if the value names stay the same',
  lane: 'one lane’s code changes',
  contract: 'a frozen contract changes: the plan re-freezes it (not a feedback agent), then every lane that uses it is rebuilt',
}

/** Lines for an episode's affects: block, and for the impact command. */
export function impactLines(im, lead) {
  if (im.error) return [im.error]
  const w = Math.max(8, ...[im.rule, im.placedIn?.id ?? '', ...im.rebuild, ...im.retest, ...im.screens].map((s) => s.length))
  const pad = (s) => s.padEnd(w)
  const out = [`${pad(im.rule)} → ${lead ? `${lead}; ` : ''}${TIER_TEXT[im.tier]}`]
  if (im.placedIn) {
    const action = { data: 'retest', lane: 'change its code and retest', contract: 're-freeze' }[im.tier]
    out.push(`${pad(im.placedIn.id)} → holds it (${im.placedIn.kind}, owns ${im.placedIn.owns.join(', ') || 'nothing'}): ${action}`)
  } else out.push(`${pad(im.rule)} → not placed in the plan`)
  for (const id of im.rebuild) if (id !== im.placedIn?.id) out.push(`${pad(id)} → rebuild (uses ${im.placedIn.id})`)
  for (const id of im.retest) if (id !== im.placedIn?.id) out.push(`${pad(id)} → retest (depends on a changed lane)`)
  for (const id of im.screens) out.push(`${pad(id)} → shows it: its review question changes`)
  out.push(`${pad('tests')} → keep green: ${im.protect.length ? `examples of ${im.protect.join(', ')}` : 'none (no other settled rule in what changes); every other test must still pass unchanged'}`)
  out.push(`${pad('tests')} → rewrite from the new examples of ${im.rule}`)
  return out
}

// ─── keep-green examples at answer time ──────────────────────────────────────

/** "6:00 pm Spin cancelled at 6:10 pm → $15 fee" → { case, result }, both normalised for comparing. */
const splitExample = (e) => {
  const i = e.indexOf('→')
  const norm = (s) => s.trim().replace(/\s+/g, ' ').toLowerCase()
  return i < 0 ? null : { case: norm(e.slice(0, i)), result: norm(e.slice(i + 1)), text: e.slice(0, i).trim(), says: e.slice(i + 1).trim() }
}

/**
 * The settled rules a change must keep green, with their examples, and every new
 * example whose case is word for word one of theirs but whose result differs.
 * Only exact case text is compared: a clash written differently is not found.
 */
export function keepGreen(model, im, newExamples = []) {
  const rules = im.protect.map((id) => {
    const r = model.rules[id]
    return { id, version: r.version, status: r.fields.status, statement: r.fields.statement, examples: list(r.fields.examples) }
  })
  const clashes = []
  for (const mine of list(newExamples).map(splitExample).filter(Boolean)) {
    for (const r of rules) {
      for (const theirs of r.examples.map(splitExample).filter(Boolean)) {
        if (theirs.case === mine.case && theirs.result !== mine.result) clashes.push({ case: mine.text, says: mine.says, rule: r.id, theirs: theirs.says })
      }
    }
  }
  return { rules, clashes }
}

/** Lines for an episode's keep-green: block. */
function keepGreenLines(kg, ruleId, version) {
  const out = []
  for (const r of kg.rules) {
    out.push(`${r.id} version ${r.version}, ${r.status}: ${r.statement}`)
    for (const e of r.examples) out.push(`  - ${e}`)
  }
  for (const c of kg.clashes) out.push(`same case, different result: "${c.case}": ${ruleId}${version ? ` version ${version}` : ''} says ${c.says}; ${c.rule} says ${c.theirs}`)
  return out
}

/**
 * Lines for a blocked: block when the answer itself shows a clash: the episode goes
 * to the owners at once, with one question built from the clashing cases.
 */
function clashBlockLines(kg, ruleId, version) {
  const me = `${ruleId}${version ? ` version ${version}` : ''}`
  const rules = [ruleId, ...new Set(kg.clashes.map((c) => c.rule))]
  const found = kg.clashes.map((c) => `"${c.case}": ${me} says ${c.says}; ${c.rule} says ${c.theirs}`).join('; ')
  const ask = kg.clashes.map((c) => `for "${c.case}", is it ${c.says} (${me}) or ${c.theirs} (${c.rule})?`).join(' And ')
  return [
    `reason:    keep-green conflict, found by holdfast answer: ${found}`,
    'to:        owners',
    `rules:     ${rules.join(', ')}`,
    `ask:       ${ask[0].toUpperCase()}${ask.slice(1)}`,
  ]
}

// ─── editing .sil text in place ──────────────────────────────────────────────

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function setHeader(text, key, value) {
  return text.replace(new RegExp(`^(${key}\\s+).*$`, 'm'), `$1${value}`)
}

/** Replace a one-line field, keeping its alignment; insert it after `after` if it is missing. */
export function setField(text, key, value, after) {
  const re = new RegExp(`^(${esc(key)}:\\s+).*$`, 'm')
  if (re.test(text)) return text.replace(re, (_, p) => p + value)
  const anchor = new RegExp(`^(${esc(after)}:(\\s+)).*$`, 'm')
  const m = text.match(anchor)
  if (!m) throw new Error(`cannot place ${key}: no ${after} field`)
  const width = m[1].length
  const line = (`${key}:`.length >= width ? `${key}: ` : `${key}:`.padEnd(width)) + value
  return text.replace(anchor, (all) => `${all}\n${line}`)
}

const blockRe = (key) => new RegExp(`^${esc(key)}:\\n(?:[ \\t]+.*\\n?)*`, 'm')

/** Replace a list block (`key:` then `  - item` lines), or add it at the end. */
export function setList(text, key, items) {
  const block = `${key}:\n${items.map((i) => `  - ${i}`).join('\n')}\n`
  if (blockRe(key).test(text)) return text.replace(blockRe(key), block)
  return text.replace(/\n*$/, '\n') + `\n${block}`
}

export function removeBlock(text, key) {
  return text.replace(new RegExp(`\\n?^${esc(key)}:\\n(?:[ \\t]+.*\\n?)*`, 'm'), '').replace(/\n*$/, '\n')
}

/** Add an indented "sub: value" line at the end of a block such as blocked:. */
export function appendToBlock(text, key, line) {
  return text.replace(blockRe(key), (m) => m.replace(/\n?$/, `\n  ${line}\n`))
}

/** Open episodes blocked to the owners and not yet answered: { ep, rules, ask }. */
export function ownerQuestions(model) {
  const out = []
  for (const ep of Object.values(model.episodes).sort((a, b) => a.id.localeCompare(b.id))) {
    if (ep.fields.status !== 'open' || !ep.fields.blocked) continue
    const b = subfields(ep.fields.blocked)
    if ((b.to ?? '').trim().split(/\s+/)[0] !== 'owners' || b.done) continue
    const own = ids(ep.fields.change)
    const named = String(b.rules ?? '').match(/R-\d+/g) ?? []
    const rules = [...new Set([...own, ...named])].filter((r) => model.rules[r])
    out.push({ ep: ep.id, rules, ask: (b.ask ?? b.questions ?? '').split('\n').map((l) => l.trim()).filter(Boolean).join(' ') })
  }
  return out
}

/**
 * Questions a feedback agent left for the owners in a closed episode's result
 * (result: questions:), for the episodes given: { ep, rules, ask }. "none" is no question.
 */
export function closedQuestions(model, episodes) {
  const out = []
  for (const ep of episodes) {
    const q = String(subfields(ep.fields.result).questions ?? '').split('\n').map((l) => l.trim()).filter(Boolean).join(' ')
    if (!q || /^none\b/i.test(q)) continue
    out.push({ ep: ep.id, rules: ids(ep.fields.change).filter((r) => model.rules[r]), ask: q })
  }
  return out
}

export function appendToList(text, key, item) {
  const m = text.match(blockRe(key))
  if (!m) return setList(text, key, [item])
  const body = m[0].replace(/\n*$/, '\n')
  return text.replace(m[0], `${body}  - ${item}\n`)
}

const answerLine = (review, a) =>
  `${review} · ${a.role} · ${a.answer}` + (a.comment ? ` · "${a.comment.replace(/"/g, "'")}"` : '')

// ─── answers ─────────────────────────────────────────────────────────────────

/** Map construct id → file name for every .sil file in a folder. */
function filesById(dir) {
  const out = {}
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.sil'))) {
    const m = readFileSync(join(dir, name), 'utf8').match(/^ID\s+(\S+)/m)
    if (m) out[m[1]] = name
  }
  return out
}

function nextEpisodeId(model) {
  const n = Object.keys(model.episodes).map((id) => Number(id.match(/^ep-(\d+)$/)?.[1] ?? 0))
  return `ep-${String(Math.max(0, ...n) + 1).padStart(3, '0')}`
}

/**
 * Apply a review's answers to the rule files.
 * input: { review, date?, answers: [{ rule, role, answer, comment?, replacement?: { statement, examples, open?, options? } }] }
 * Returns { ok, errors, failures, files: {name: text}, log: [lines], todo: [lines] }.
 * Nothing is written here; applyAnswersToDir writes only when every check passes.
 */
export function applyAnswers(dir, input) {
  const model = load(dir)
  const errors = []
  const log = []
  const todo = []
  const warnings = []
  const keep = []
  const review = model.reviews.find((r) => r.id === input.review)
  if (!review) return { ok: false, errors: [`review ${input.review} not found`], failures: [], files: {}, log, todo, warnings, keep }
  const date = input.date ?? String(review.fields.date ?? '')
  const shown = ids(review.fields.shown)
  const byId = filesById(dir)
  const files = {}
  const text = (id) => (files[byId[id]] ??= readFileSync(join(dir, byId[id]), 'utf8'))
  const put = (id, t) => { files[byId[id]] = t }
  let epCounter = nextEpisodeId(model)
  const ownerSeen = new Set()
  const bump = (id) => `ep-${String(Number(id.slice(3)) + 1).padStart(3, '0')}`

  for (const a of input.answers ?? []) {
    const rule = model.rules[a.rule]
    const where = `${a.rule} (${a.role}, ${a.answer})`
    if (!rule) { errors.push(`${where}: rule not found`); continue }
    if (!byId[a.rule]) { errors.push(`${where}: no file for the rule`); continue }
    if (!shown.includes(a.rule)) { errors.push(`${where}: review ${review.id} did not show this rule`); continue }
    const f = rule.fields
    const options = list(f.options)
    const option = options.find((o) => o.startsWith(a.answer))
    if (!REVIEW_ANSWERS.includes(a.answer) && !option) {
      errors.push(`${where}: answer must be ${REVIEW_ANSWERS.join(', ')} or one of the rule's options` +
        (a.answer === 'Upstream' ? ' (Upstream records a decision made before the rule file existed, not a review answer)' : ''))
      continue
    }
    if (a.answer === 'Corrected' && !a.comment) { errors.push(`${where}: a Corrected answer states the replacement in its comment`); continue }
    if (a.role === rule.fields.owner) {
      if (ownerSeen.has(a.rule)) { errors.push(`${where}: the owner answered this rule twice in one review; keep one answer`); continue }
      ownerSeen.add(a.rule)
    }

    // Every answer is recorded, and a rule a review showed is at least shown.
    let t = appendToList(text(a.rule), 'answers', answerLine(review.id, a))
    if (f.status === 'assumed') t = setField(t, 'status', 'shown')
    const isOwner = a.role === f.owner

    if (!isOwner) {
      put(a.rule, t)
      log.push(`${a.rule}: recorded ${a.answer} from ${a.role}; not the owner (${f.owner}), so the status does not move`)
      continue
    }
    if (a.answer === "Don't understand") {
      put(a.rule, t)
      log.push(`${a.rule}: recorded Don't understand from the owner; status stays ${f.status === 'assumed' ? 'shown' : f.status}`)
      todo.push(`${a.rule}: rewrite the question shown for it in the next review${a.comment ? ` ("${a.comment}")` : ''}`)
      continue
    }
    const agrees = a.answer === 'Yes' || (option && option.includes(CURRENT_GUESS))
    if (agrees) {
      if (['confirmed', 'locked'].includes(f.status)) {
        log.push(`${a.rule}: recorded ${a.answer}; already ${f.status}`)
      } else {
        t = setField(t, 'status', 'confirmed')
        log.push(`${a.rule}: ${a.answer} from the owner → confirmed`)
      }
      if (option) {
        // open goes; options stay as the record of what was offered (check 4 reads them).
        if (list(f.open).length === 1) { t = removeBlock(t, 'open'); log.push(`${a.rule}: open question settled by the option; open removed, options kept as the record`) }
        else todo.push(`${a.rule}: several open questions; remove the one this option settles by hand`)
      }
      put(a.rule, t)
      continue
    }

    // No, Corrected, or an option other than the current guess: the rule must change.
    const ep = epCounter
    epCounter = bump(epCounter)
    const im = impact(model, a.rule)
    const rep = a.replacement
    const kg = keepGreen(model, im, rep?.examples)
    let affects
    if (rep) {
      if (!rep.statement || !list(rep.examples).length) { errors.push(`${where}: a replacement needs a statement and at least one example`); continue }
      const v = rule.version + 1
      const newStatus = a.answer === 'No' ? 'assumed' : 'confirmed'
      t = setHeader(t, 'VERSION', String(v))
      t = setField(t, 'statement', rep.statement)
      t = setField(t, 'status', newStatus)
      t = setField(t, 'source', `Owner's answer in ${review.id} (${ep}). Version ${rule.version}: ${f.statement}`)
      t = setField(t, 'revised-in', review.id, 'source')
      t = setList(t, 'examples', list(rep.examples))
      // open goes. options go too, unless the owner chose one: then they stay as the record check 4 reads.
      t = removeBlock(t, 'open')
      if (!option) t = removeBlock(t, 'options')
      if (list(rep.open).length) t = setList(setList(t, 'open', list(rep.open)), 'options', [...(option ? options : []), ...list(rep.options)])
      affects = impactLines(im, `version ${v}, ${newStatus}`)
      log.push(`${a.rule}: ${a.answer} from the owner → version ${v}, ${newStatus}, ${ep} opened`)
    } else {
      affects = impactLines(im, 'new version needed (statement and examples)')
      log.push(`${a.rule}: ${a.answer} from the owner → ${ep} opened; the rule keeps version ${rule.version} until a replacement is written`)
      todo.push(`${a.rule}: write version ${rule.version + 1} (statement and examples) from the owner's answer, then apply it as a replacement`)
    }
    put(a.rule, t)
    const version = rep ? rule.version + 1 : null
    for (const c of kg.clashes) {
      warnings.push(`${a.rule}${version ? ` version ${version}` : ''}: "${c.case}" → ${c.says}, but ${model.rules[c.rule].fields.status} ${c.rule} says ${c.theirs}.`)
    }
    const blocked = kg.clashes.length ? clashBlockLines(kg, rule.id, version) : []
    if (blocked.length) log.push(`${ep}: blocked to the owners (same case, different result); it goes in the next review's asks, and no feedback agent runs until they answer`)
    if (kg.rules.length) keep.push({ episode: ep, rule: a.rule, version, examples: list(rep?.examples), ...kg })
    files[`${ep}.sil`] = episodeText({ id: ep, date, review: review.id, rule: rule.id, owner: f.owner, a, rep, affects, keep: keepGreenLines(kg, rule.id, version), blocked })
    byId[ep] = `${ep}.sil`
  }

  if (errors.length) return { ok: false, errors, failures: [], files, log, todo, warnings, keep }

  // Owner questions this review asked: the owner's answers settle or supersede the episode.
  const asked = ids(review.fields.asks)
  for (const q of ownerQuestions(model).filter((q) => asked.includes(q.ep))) {
    const mine = (input.answers ?? []).filter((a) => q.rules.includes(a.rule) && a.role === model.rules[a.rule].fields.owner)
    if (!mine.length) { log.push(`${q.ep}: asked in ${review.id}, no owner answer yet; still waiting on the owners`); continue }
    const opened = Object.keys(files).filter((n) => /^ep-\d+\.sil$/.test(n) && !model.episodes[n.slice(0, -4)])
      .map((n) => ({ id: n.slice(0, -4), rule: ids([files[n].match(/^change:\n\s+(.*)$/m)?.[1] ?? ''])[0] }))
    const summary = mine.map((a) => `${a.rule} ${a.answer}${opened.find((o) => o.rule === a.rule) ? ` → ${opened.find((o) => o.rule === a.rule).id}` : ''}`).join(', ')
    const own = ids(model.episodes[q.ep].fields.change)
    const replacedBy = opened.find((o) => own.includes(o.rule))
    const epFile = byId[q.ep]
    let t = files[epFile] ?? readFileSync(join(dir, epFile), 'utf8')
    t = appendToBlock(t, 'blocked', `done:      ${date} owners answered in ${review.id}: ${summary}`)
    if (replacedBy) {
      t = setField(t, 'status', 'superseded')
      t = setField(t, 'superseded-by', replacedBy.id, 'status')
      log.push(`${q.ep}: superseded by ${replacedBy.id} (the owner gave ${own.join(', ')} a new answer)`)
    } else {
      log.push(`${q.ep}: owners answered (${summary}); back to a feedback agent`)
    }
    files[epFile] = t
  }

  const failures = checkWith(dir, files)
  return { ok: failures.length === 0, errors, failures, files, log, todo, warnings, keep }
}

/** Run every check on the folder as it would be with `files` written, without writing them. */
function checkWith(dir, files) {
  const tmp = mkdtempSync(join(tmpdir(), 'holdfast-'))
  try {
    for (const name of readdirSync(dir).filter((n) => n.endsWith('.sil'))) writeFileSync(join(tmp, name), readFileSync(join(dir, name)))
    for (const [name, t] of Object.entries(files)) writeFileSync(join(tmp, name), t)
    return check(load(tmp)).failures
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

// ─── next review ─────────────────────────────────────────────────────────────

/**
 * Write the next review from what is pending and what has been rebuilt.
 * opts: { id, date, data?, goLive? }
 * Lists closed episodes no review has listed yet (an open one is not in the build yet),
 * shows every pending rule and every rule those episodes changed, and moves a rule the
 * outgoing review showed as new from assumed to shown. Asks the owners the question of
 * each episode blocked to them, and any question a listed episode's result left them.
 * Returns { ok, errors, warnings, failures, files, log, review }.
 */
export function nextReview(dir, opts) {
  const model = load(dir)
  const errors = []
  const warnings = []
  const log = []
  const files = {}
  const latest = model.latest
  const { id, date } = opts
  if (!id || !/^[A-Za-z0-9._-]+$/.test(id)) errors.push('give the new review an id, such as v8')
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.push('give the review date as YYYY-MM-DD')
  if (id && model.reviews.some((r) => r.id === id)) errors.push(`review ${id} already exists`)
  if (latest && date && String(latest.fields.date) > date) errors.push(`date ${date} is before the latest review ${latest.id} (${latest.fields.date})`)
  if (errors.length) return { ok: false, errors, warnings, failures: [], files, log }

  const listed = new Set(model.reviews.flatMap((r) => ids(r.fields.changed)))
  const unlisted = Object.values(model.episodes).filter((e) => !listed.has(e.id)).sort((a, b) => a.id.localeCompare(b.id))
  const ready = unlisted.filter((e) => e.fields.status === 'closed')
  for (const e of unlisted.filter((e) => !['closed', 'superseded'].includes(e.fields.status))) {
    warnings.push(`${e.id} is ${e.fields.status ?? 'not closed'}: its change is not in this build, so ${id} leaves it out. Rebuild, close it, and it goes in the next review.`)
  }
  const firstLine = (v) => String(list(v)[0] ?? '').split('\n')[0].trim()
  const changed = ready.map((e) => `${e.id} → ${firstLine(e.fields.change)}`)
  const changedRules = ready.flatMap((e) => ids(e.fields.change)).filter((r) => model.rules[r])

  // A rule with an open episode waits: its new version is not built, and its owner has already answered.
  const waiting = new Set(unlisted.filter((e) => e.fields.status === 'open').flatMap((e) => ids(e.fields.change)))
  const pendingIds = Object.values(model.rules).filter((r) => ['assumed', 'shown'].includes(r.fields.status)).map((r) => r.id)
  for (const r of pendingIds.filter((r) => waiting.has(r))) log.push(`${r}: waits for its open episode; not shown in ${id}`)
  // Episodes blocked to the owners: their rules are asked again, with the episode's question.
  // A closed episode listed now that left a question for the owners in its result: asked once, here.
  const asks = [...ownerQuestions(model), ...closedQuestions(model, ready)]
  for (const q of asks) log.push(`${q.ep}: asks the owners about ${q.rules.join(', ')}`)
  const shown = [...new Set([...pendingIds.filter((r) => !waiting.has(r)), ...changedRules, ...asks.flatMap((q) => q.rules)])].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))

  const goLive = opts.goLive ?? latest?.fields['go-live']
  if (pendingIds.length && !goLive) errors.push(`${pendingIds.length} rules are still assumed or shown; give a go-live date`)
  if (goLive && String(goLive) < date) warnings.push(`go-live ${goLive} is before the review date ${date}; pending rules would already be live as guesses`)
  const data = opts.data ?? latest?.fields.data
  if (!opts.data) warnings.push(`data line copied from ${latest?.id ?? 'nothing'}: say what ${id} runs on with --data`)
  if (errors.length) return { ok: false, errors, warnings, failures: [], files, log }

  // A rule the outgoing review showed as new is no longer new.
  const byId = filesById(dir)
  for (const r of Object.values(model.rules)) {
    if (r.fields.status !== 'assumed' || !latest) continue
    if (!ids(latest.fields.shown).includes(r.id) || r.fields['revised-in'] === latest.id) continue
    files[byId[r.id]] = setField(readFileSync(join(dir, byId[r.id]), 'utf8'), 'status', 'shown')
    log.push(`${r.id}: shown in ${latest.id} and not answered → shown`)
  }

  const review = `CONSTRUCT  review
ID         ${id}
VERSION    1
─────────────────────────────────────────
date:      ${date}
data:      ${data ?? ''}
${goLive ? `go-live:   ${goLive}\n` : ''}
shown:
${shown.map((r) => `  - ${r}`).join('\n')}
${changed.length ? `\nchanged:\n${changed.map((c) => `  - ${c}`).join('\n')}\n` : ''}${asks.length ? `\nasks:\n${asks.map((q) => `  - ${q.ep} → ${q.ask || 'which of ' + q.rules.join(', ') + ' stands?'}`).join('\n')}\n` : ''}`
  files[`${id}.review.sil`] = review
  log.push(`${id}: shows ${shown.join(', ') || 'no rules'}${changed.length ? `; lists ${ready.map((e) => e.id).join(', ')}` : '; no rebuilt episodes to list'}`)

  const failures = checkWith(dir, files)
  return { ok: failures.length === 0, errors, warnings, failures, files, log, review }
}

export function nextReviewToDir(dir, opts) {
  const res = nextReview(dir, opts)
  if (res.ok) for (const [name, t] of Object.entries(res.files)) writeFileSync(join(dir, name), t)
  return res
}

function episodeText({ id, date, review, rule, owner, a, rep, affects, keep = [], blocked = [] }) {
  const what = a.answer === 'No' ? 'rejected by the owner' : a.answer === 'Corrected' ? 'corrected by the owner' : `owner chose "${a.answer}"`
  const change = rep ? `${rule} ${rep.statement}` : `${rule} ${what}; new version to be written`
  const answered = ['No', 'Corrected'].includes(a.answer) ? `answered ${a.answer}` : `chose the option "${a.answer}"`
  return `CONSTRUCT  episode
ID         ${id}
VERSION    1
─────────────────────────────────────────
date:     ${date}
trigger:  owner answer in review build ${review}
status:   open

change:
  ${change}

reason:
  ${owner[0].toUpperCase() + owner.slice(1)} ${answered}${a.comment ? `: "${a.comment.replace(/"/g, "'")}"` : ''}

affects:
${affects.map((l) => `  ${l}`).join('\n')}
${keep.length ? `
keep-green:
${keep.map((l) => `  ${l}`).join('\n')}
` : ''}${blocked.length ? `
blocked:
${blocked.map((l) => `  ${l}`).join('\n')}
` : ''}`
}

/** Apply and write, only if every check passes on the result. */
export function applyAnswersToDir(dir, input) {
  const res = applyAnswers(dir, input)
  if (res.ok) for (const [name, t] of Object.entries(res.files)) writeFileSync(join(dir, name), t)
  return res
}

// ─── requests ────────────────────────────────────────────────────────────────

/** Who a blocked episode waits for: the integration pass, the plan (a contract re-freeze), or the owners. */
export const REQUEST_TO = ['integration', 'plan', 'owners']

/** A block's "key: value" lines as an object; indented lines continue the key above. */
export function subfields(text) {
  const out = {}
  let key
  for (const line of String(text ?? '').split('\n')) {
    const m = line.match(/^([a-z][a-z-]*):\s*(.*)$/)
    if (m) { key = m[1]; out[key] = m[2] } else if (key && line.trim()) out[key] += '\n' + line.trim()
  }
  return out
}

/**
 * Open episodes that a feedback agent left blocked, with who must act and whether
 * they have. A request with a done line is handled: the episode goes back to a
 * feedback agent. If the done line names an episode that is still open (one the
 * owners' answer opened), the state is "after" until that episode closes. An
 * episode without a to line predates routing and is "unrouted".
 */
export function requests(model, { to } = {}) {
  const out = []
  for (const ep of Object.values(model.episodes).sort((a, b) => a.id.localeCompare(b.id))) {
    if (ep.fields.status !== 'open' || !ep.fields.blocked) continue
    const b = subfields(ep.fields.blocked)
    const raw = (b.to ?? '').trim()
    const word = raw.split(/\s+/)[0]
    const who = !raw ? 'unrouted' : REQUEST_TO.includes(word) ? word : raw
    if (to && who !== to) continue
    // A done line can name episodes the answer opened ("R-13 Corrected → ep-014").
    // While one of them is open, this episode must wait for it to close.
    const after = b.done
      ? [...new Set(b.done.match(/\bep-\d+\b/g) ?? [])].filter((id) => id !== ep.id && model.episodes[id]?.fields.status === 'open')
      : []
    const started = parseStarted(ep.fields.started)
    out.push({
      episode: ep.id,
      rules: ids(ep.fields.change),
      to: who,
      reason: b.reason ?? '',
      request: b.request ?? '',
      done: b.done,
      // An agent that has started on the episode is acting on it: it is not waiting.
      state: started ? 'working' : !b.done ? 'waiting' : after.length ? 'after' : 'handled',
      started,
      after,
      unknownTo: who !== 'unrouted' && !REQUEST_TO.includes(who),
      toText: raw,
    })
  }
  return out
}

// ─── who is working on an episode ───────────────────────────────────────────

/** "2026-12-10T14:05:00.000Z · feedback agent" → { at, by }; undefined if absent. */
export function parseStarted(v) {
  if (!v) return undefined
  const [at, ...by] = String(v).split(' · ')
  return { at: at.trim(), by: by.join(' · ').trim() }
}

/**
 * Mark an open episode as taken by an agent: a started line with the time and who.
 * Refuses an episode another agent has started, so two agents never take the same
 * one. Returns { ok, error?, file?, text? } and writes nothing itself.
 */
export function startEpisode(dir, id, { by = 'agent', at = new Date() } = {}) {
  const file = filesById(dir)[id]
  if (!file || !/^ep-/.test(id)) return { ok: false, error: `no episode ${id} in ${dir}` }
  const text = readFileSync(join(dir, file), 'utf8')
  const status = text.match(/^status:\s+(\S+)/m)?.[1]
  if (status !== 'open') return { ok: false, error: `${id} is ${status ?? 'without a status'}, not open` }
  const blocked = subfields(text.match(/^blocked:\n((?:[ \t]+.*\n?)*)/m)?.[1].replace(/^[ \t]+/gm, ''))
  if ((blocked.to ?? '').trim().split(/\s+/)[0] === 'owners' && !blocked.done) {
    return { ok: false, error: `${id} is waiting on the owners: their answer comes from the review page, not an agent` }
  }
  const cur = parseStarted(text.match(/^started:\s+(.*)$/m)?.[1])
  if (cur) return { ok: false, error: `${id} was started at ${cur.at} by ${cur.by || 'someone'}; if that agent has stopped, run holdfast stop first` }
  return { ok: true, file, text: setField(text, 'started', `${new Date(at).toISOString()} · ${by}`, 'status') }
}

/** Remove an episode's started line: the agent has stopped, however it ended. */
export function stopEpisode(dir, id) {
  const file = filesById(dir)[id]
  if (!file || !/^ep-/.test(id)) return { ok: false, error: `no episode ${id} in ${dir}` }
  const text = readFileSync(join(dir, file), 'utf8')
  if (!/^started:/m.test(text)) return { ok: true, file, text, unchanged: true }
  return { ok: true, file, text: text.replace(/^started:.*\n/m, '') }
}

/** startEpisode or stopEpisode, written to the folder when it succeeds. */
export function startEpisodeInDir(dir, id, opts) { return writeResult(dir, startEpisode(dir, id, opts)) }
export function stopEpisodeInDir(dir, id) { return writeResult(dir, stopEpisode(dir, id)) }
function writeResult(dir, res) {
  if (res.ok && !res.unchanged) writeFileSync(join(dir, res.file), res.text)
  return res
}
