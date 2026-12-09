import {
  STATUSES, LIKELIHOODS, PLACES, list, ids, parseAnswer, reviewsShowing, pending, buildOrder,
} from './model.js'

const REQUIRED = ['statement', 'spec', 'status', 'owner', 'likely-to-change', 'lives', 'source', 'examples']
const ENUMS = { status: STATUSES, 'likely-to-change': LIKELIHOODS, lives: PLACES }

/**
 * Run the checks from spec/README.md: 1–7 on the spec, 8–12 on a build plan if there is one.
 * Returns { failures: [{ check, id, message }], register: [rule ids still assumed or shown] }.
 */
export function check(model) {
  const failures = []
  const fail = (check, id, message) => failures.push({ check, id, message })
  const { rules, specs, screens, episodes, reviews, latest } = model

  for (const r of Object.values(rules)) {
    const f = r.fields

    // 1. Required fields, allowed values, at least one example.
    for (const k of REQUIRED) {
      if (!f[k] || (Array.isArray(f[k]) && f[k].length === 0)) fail(1, r.id, `missing ${k}`)
    }
    for (const [k, allowed] of Object.entries(ENUMS)) {
      if (f[k] && !allowed.includes(f[k])) fail(1, r.id, `${k} "${f[k]}" is not one of ${allowed.join(', ')}`)
    }

    // 2. The rule's spec exists.
    if (f.spec && !specs[f.spec]) fail(2, r.id, `spec ${f.spec} not found`)

    // 3. No uncertain rule in a contract.
    if (f.lives === 'contract' && !(['confirmed', 'locked'].includes(f.status) && f['likely-to-change'] === 'low')) {
      fail(3, r.id, `lives in a contract but is ${f.status} and likely-to-change ${f['likely-to-change']}`)
    }

    // 4. Confirmed or locked needs an answer from the owner.
    if (['confirmed', 'locked'].includes(f.status)) {
      const options = list(f.options)
      const ok = list(f.answers).map(parseAnswer).some((a) =>
        a.role === f.owner &&
        (a.answer === 'Yes' || a.answer === 'Corrected' || (a.answer === 'Upstream' && a.comment !== '') ||
          options.some((o) => o.startsWith(a.answer)))
      )
      if (!ok) fail(4, r.id, `${f.status} without a Yes, Corrected, Upstream or option answer from ${f.owner}` +
        (list(f.answers).map(parseAnswer).some((a) => a.role === f.owner && a.answer === 'Upstream') ? ' (an Upstream answer must name the decision in its comment)' : ''))
    }

    // 5. Open questions come with options.
    if (list(f.open).length && !list(f.options).length) fail(5, r.id, 'open question without options')

    // 7. Status agrees with the reviews. A rule revised after an answer (revised-in: vN)
    // is a new version: only reviews after vN showed it.
    const revisedIn = f['revised-in']
    const revisedAt = revisedIn ? reviews.findIndex((rv) => rv.id === revisedIn) : -1
    if (revisedIn && revisedAt < 0) fail(2, r.id, `revised-in review ${revisedIn} not found`)
    const shownIn = reviewsShowing(model, r.id).filter((rv) => reviews.indexOf(rv) > revisedAt)
    if (f.status === 'shown' && shownIn.length === 0) fail(7, r.id, revisedIn ? `status is shown but no review after ${revisedIn} lists version ${r.version}` : 'status is shown but no review lists it')
    if (f.status === 'assumed' && shownIn.some((rv) => rv !== latest)) {
      fail(7, r.id, `status is assumed but it was shown in ${shownIn.filter((rv) => rv !== latest).map((rv) => rv.id).join(', ')}`)
    }
  }

  // 2. Every rule a spec, screen or review mentions exists; every episode a review mentions exists.
  for (const s of Object.values(specs)) for (const id of ids(s.fields.rules)) if (!rules[id]) fail(2, s.id, `rule ${id} not found`)
  for (const s of Object.values(screens)) for (const id of ids(s.fields.rules)) if (!rules[id]) fail(2, s.id, `rule ${id} not found`)
  for (const rv of reviews) {
    for (const id of ids(rv.fields.shown)) if (!rules[id]) fail(2, rv.id, `rule ${id} not found`)
    for (const id of ids(rv.fields.changed)) if (!episodes[id]) fail(2, rv.id, `episode ${id} not found`)
    for (const id of ids(rv.fields.asks)) if (!episodes[id]) fail(2, rv.id, `asks: episode ${id} not found`)
  }

  // 6. Once a review build exists, pending rules need a go-live date on the latest review.
  const register = pending(model).map((r) => r.id)
  if (register.length && latest && !latest.fields['go-live']) {
    fail(6, latest.id, `${register.length} rules still assumed or shown, but no go-live date set`)
  }

  checkPlan(model, fail)

  return { failures, register }
}

const norm = (p) => p.trim().replace(/^\.\//, '')
const overlaps = (a, b) => {
  const x = norm(a), y = norm(b)
  const dir = (p) => (p.endsWith('/') ? p : p + '/')
  return x === y || x.startsWith(dir(y)) || y.startsWith(dir(x))
}

/** Checks 8–12, run only when the folder holds a plan. */
function checkPlan(model, fail) {
  const { plans, contracts, lanes, rules, specs } = model
  if (Object.keys(plans).length === 0) return

  // 8. No path owned twice: contracts, lanes and the plan's integration files own disjoint paths.
  const owners = [...Object.values(plans), ...Object.values(contracts), ...Object.values(lanes)]
    .flatMap((c) => ids(c.fields.owns).map((path) => ({ id: c.id, path })))
  for (let i = 0; i < owners.length; i++) {
    for (let j = i + 1; j < owners.length; j++) {
      const a = owners[i], b = owners[j]
      if (a.id !== b.id && overlaps(a.path, b.path)) fail(8, b.id, `owns ${b.path}, which overlaps ${a.path} owned by ${a.id}`)
    }
  }
  for (const l of Object.values(lanes)) {
    if (ids(l.fields.owns).length === 0) fail(8, l.id, 'lane owns no paths')
  }

  for (const plan of Object.values(plans)) {
    // 10. The plan's references exist, and every contract and lane file is in the plan.
    for (const id of ids(plan.fields.specs)) if (!specs[id]) fail(10, plan.id, `spec ${id} not found`)
    const planContracts = ids(plan.fields.contracts)
    const planLanes = ids(plan.fields.lanes)
    for (const id of planContracts) if (!contracts[id]) fail(10, plan.id, `contract ${id} not found`)
    for (const id of planLanes) if (!lanes[id]) fail(10, plan.id, `lane ${id} not found`)
    for (const id of Object.keys(contracts)) if (!planContracts.includes(id)) fail(10, id, `not listed in plan ${plan.id}`)
    for (const id of Object.keys(lanes)) if (!planLanes.includes(id)) fail(10, id, `not listed in plan ${plan.id}`)

    // 9. Every rule of the planned specs is placed exactly once, and only settled rules go in contracts.
    const planned = Object.values(rules).filter((r) => ids(plan.fields.specs).includes(r.fields.spec))
    const placed = {}
    for (const c of Object.values(contracts)) for (const id of ids(c.fields.rules)) (placed[id] ??= []).push(c.id)
    for (const l of Object.values(lanes)) for (const id of ids(l.fields.rules)) (placed[id] ??= []).push(l.id)
    for (const r of planned) {
      const at = placed[r.id] ?? []
      if (at.length === 0) fail(9, r.id, 'not placed in any lane or contract')
      if (at.length > 1) fail(9, r.id, `placed more than once: ${at.join(', ')}`)
      const inContract = at.some((id) => contracts[id])
      if (r.fields.lives === 'contract' && at.length && !inContract) fail(9, r.id, `lives: contract but placed in ${at.join(', ')}`)
      if (inContract && r.fields.lives !== 'contract') fail(9, r.id, `built into a contract but lives: ${r.fields.lives}`)
    }
    for (const id of Object.keys(placed)) if (!rules[id]) fail(9, placed[id][0], `rule ${id} not found`)
  }

  // 10. Lanes use existing contracts and depend on existing lanes; contracts name existing lanes.
  for (const l of Object.values(lanes)) {
    for (const id of ids(l.fields.uses)) if (!contracts[id]) fail(10, l.id, `uses contract ${id}, which does not exist`)
    for (const id of ids(l.fields['depends-on'])) {
      if (!lanes[id]) fail(10, l.id, `depends on lane ${id}, which does not exist` + (id.toLowerCase() === 'none' ? ' (leave depends-on empty when the lane waits for nothing)' : ''))
    }
  }
  for (const c of Object.values(contracts)) {
    for (const id of ids(c.fields['used-by'])) {
      if (!lanes[id]) fail(10, c.id, `used-by lane ${id}, which does not exist`)
      else if (!ids(lanes[id].fields.uses).includes(c.id)) fail(10, c.id, `lists ${id} in used-by, but ${id} does not use it`)
    }
  }

  // 11. Lanes can be ordered: no cycle in depends-on.
  const { cycle } = buildOrder(model)
  if (cycle.length) fail(11, cycle[0], `depends-on cycle among ${cycle.join(', ')}`)

  // 12. Every lane says how it is checked: rules with examples, or its own checks.
  for (const l of Object.values(lanes)) {
    const hasExamples = ids(l.fields.rules).some((id) => list(rules[id]?.fields.examples).length)
    if (!hasExamples && list(l.fields.checks).length === 0) fail(12, l.id, 'no rule examples and no checks')
  }
}
