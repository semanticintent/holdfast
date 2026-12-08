import {
  STATUSES, LIKELIHOODS, PLACES, list, ids, parseAnswer, reviewsShowing, pending,
} from './model.js'

const REQUIRED = ['statement', 'spec', 'status', 'owner', 'likely-to-change', 'lives', 'source', 'examples']
const ENUMS = { status: STATUSES, 'likely-to-change': LIKELIHOODS, lives: PLACES }

/**
 * Run the seven checks from spec/README.md.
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
        (a.answer === 'Yes' || a.answer === 'Corrected' || options.some((o) => o.startsWith(a.answer)))
      )
      if (!ok) fail(4, r.id, `${f.status} without a Yes, Corrected or option answer from ${f.owner}`)
    }

    // 5. Open questions come with options.
    if (list(f.open).length && !list(f.options).length) fail(5, r.id, 'open question without options')

    // 7. Status agrees with the reviews.
    const shownIn = reviewsShowing(model, r.id)
    if (f.status === 'shown' && shownIn.length === 0) fail(7, r.id, 'status is shown but no review lists it')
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
  }

  // 6. Pending rules need a go-live date on the latest review.
  const register = pending(model).map((r) => r.id)
  if (register.length && !latest?.fields['go-live']) {
    fail(6, latest?.id ?? '(no review)', `${register.length} rules still assumed or shown, but no go-live date set`)
  }

  return { failures, register }
}
