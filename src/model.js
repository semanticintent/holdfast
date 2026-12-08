import { readDir } from '@semanticintent/ember'

export const STATUSES = ['assumed', 'shown', 'confirmed', 'locked']
export const LIKELIHOODS = ['high', 'medium', 'low']
export const PLACES = ['rule-table', 'config', 'lane', 'contract']
export const REVIEW_ELEMENTS = [
  'review-banner',
  'about-panel',
  'rule-status-tags',
  'questions-panel',
  'what-changed',
  'before-go-live',
]

/** A field as a list, whether EMBER parsed it as one value, a list, or nothing. */
export const list = (v) => (Array.isArray(v) ? v : v ? [v] : [])

/** The leading ID of each list entry: "R-04 loyalty discount" → "R-04". */
export const ids = (v) => list(v).map((x) => x.trim().split(/\s+/)[0])

const byId = (cs) => Object.fromEntries(cs.map((c) => [c.id, c]))

/** Read every .sil file in a folder into one model. */
export function load(dir) {
  const all = readDir(dir)
  const of = (t) => all.filter((c) => c.construct === t)
  const reviews = of('review').sort((a, b) =>
    String(a.fields.date ?? '').localeCompare(String(b.fields.date ?? ''))
  )
  return {
    all,
    rules: byId(of('rule')),
    specs: byId(of('spec')),
    screens: byId(of('screen')),
    episodes: byId(of('episode')),
    reviews,
    latest: reviews.at(-1),
  }
}

/** "v6 · membership manager · Corrected · \"guests only\"" → its parts. */
export function parseAnswer(s) {
  const [version = '', role = '', answer = '', ...rest] = s.split(' · ').map((p) => p.trim())
  return { version, role, answer, comment: rest.join(' · ').replace(/^"|"$/g, '') }
}

/** Reviews (oldest first) that showed a rule. */
export const reviewsShowing = (model, id) =>
  model.reviews.filter((r) => ids(r.fields.shown).includes(id))

/** Rules still waiting for the business: assumed or shown. */
export const pending = (model) =>
  Object.values(model.rules).filter((r) => ['assumed', 'shown'].includes(r.fields.status))
