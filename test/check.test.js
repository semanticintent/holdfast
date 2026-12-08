import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { load, check, buildOrder } from '../src/index.js'

const EXAMPLES = new URL('../spec/examples/', import.meta.url).pathname

// Every violation is made in a temporary copy. The real example files are never written.
function withCopyModel(edit) {
  const dir = mkdtempSync(join(tmpdir(), 'holdfast-test-'))
  try {
    cpSync(EXAMPLES, dir, { recursive: true })
    edit((file, from, to) => {
      const p = join(dir, file)
      const s = readFileSync(p, 'utf8')
      assert.ok(s.includes(from), `test setup: "${from}" not found in ${file}`)
      writeFileSync(p, s.replace(from, to))
    })
    return load(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
const withCopy = (edit) => check(withCopyModel(edit))
const failed = (result, n, id) => result.failures.some((f) => f.check === n && f.id === id)

test('the worked example passes all twelve checks', () => {
  const { failures, register } = check(load(EXAMPLES))
  assert.deepEqual(failures, [])
  assert.deepEqual(register.sort(), ['R-04', 'R-12', 'R-15'])
})

test('check 1: a rule without an owner fails', () => {
  const r = withCopy((edit) => edit('R-12.rule.sil', 'owner:             studio manager\n', ''))
  assert.ok(failed(r, 1, 'R-12'))
})

test('check 1: a status outside the lifecycle fails', () => {
  const r = withCopy((edit) => edit('R-12.rule.sil', 'status:            shown', 'status:            approved'))
  assert.ok(failed(r, 1, 'R-12'))
})

test('check 2: a screen naming a missing rule fails', () => {
  const r = withCopy((edit) => edit('membership.account.screen.sil', '  - R-15\n', '  - R-15\n  - R-99\n'))
  assert.ok(failed(r, 2, 'membership.account'))
})

test('check 2: a review naming a missing episode fails', () => {
  const r = withCopy((edit) => edit('v7.review.sil', 'ep-008', 'ep-404'))
  assert.ok(failed(r, 2, 'v7'))
})

test('check 3: a guessed rule moved into a contract fails', () => {
  const r = withCopy((edit) => edit('R-15.rule.sil', 'lives:             lane', 'lives:             contract'))
  assert.ok(failed(r, 3, 'R-15'))
})

test('check 3: a confirmed rule that is still likely to change cannot live in a contract', () => {
  const r = withCopy((edit) => edit('R-07.rule.sil', 'lives:             config', 'lives:             contract'))
  assert.ok(failed(r, 3, 'R-07'))
})

test('check 4: confirmed by someone other than the owner fails', () => {
  const r = withCopy((edit) => edit('R-07.rule.sil', 'v6 · membership manager · Corrected', 'v6 · front desk lead · Corrected'))
  assert.ok(failed(r, 4, 'R-07'))
})

test('check 4: an owner answering plain No does not confirm', () => {
  const r = withCopy((edit) => edit('R-07.rule.sil', '· Corrected ·', '· No ·'))
  assert.ok(failed(r, 4, 'R-07'))
})

test('check 4: an owner decision made upstream confirms when it names the decision', () => {
  const r = withCopy((edit) => edit('R-07.rule.sil', '· Corrected ·', '· Upstream ·'))
  assert.ok(!failed(r, 4, 'R-07'))
})

test('check 4: an Upstream answer that does not name the decision fails', () => {
  const r = withCopy((edit) => edit('R-07.rule.sil', 'v6 · membership manager · Corrected · "guests only on weekends"', 'v6 · membership manager · Upstream'))
  assert.ok(failed(r, 4, 'R-07'))
  assert.ok(r.failures.some((f) => f.check === 4 && f.message.includes('must name the decision')))
})

test('check 5: an open question without options fails', () => {
  const r = withCopy((edit) => edit('R-15.rule.sil', 'options:\n  - Expiry stays the same\n  - Expiry moves later by the freeze length\n', ''))
  assert.ok(failed(r, 5, 'R-15'))
})

test('check 6: pending rules without a go-live date fail', () => {
  const r = withCopy((edit) => edit('v7.review.sil', 'go-live:   2026-12-18\n', ''))
  assert.ok(failed(r, 6, 'v7'))
})

test('check 7: an assumed rule already shown in an earlier review fails', () => {
  const r = withCopy((edit) => edit('v6.review.sil', '  - R-12\n', '  - R-12\n  - R-15\n'))
  assert.ok(failed(r, 7, 'R-15'))
})

test('check 7: a shown rule no review lists fails', () => {
  const r = withCopy((edit) => {
    edit('v5.review.sil', '  - R-04\n', '')
    edit('v6.review.sil', '  - R-04\n', '')
    edit('v7.review.sil', '  - R-04\n', '')
  })
  assert.ok(failed(r, 7, 'R-04'))
})

// ── build plan checks (8–12) ──

test('check 8: a lane owning a path inside another lane fails', () => {
  const r = withCopy((edit) => edit('L-03.lane.sil', '  - src/guests/', '  - src/billing/guests/'))
  assert.ok(failed(r, 8, 'L-03'))
})

test('check 8: a lane writing into a contract path fails', () => {
  const r = withCopy((edit) => edit('L-05.lane.sil', '  - src/screens/account/', '  - src/screens/account/\n  - test/fixtures/account.json'))
  assert.ok(failed(r, 8, 'L-05'))
})

test('check 9: a rule placed in two lanes fails', () => {
  const r = withCopy((edit) => edit('L-01.lane.sil', '  - R-04', '  - R-04\n  - R-07'))
  assert.ok(failed(r, 9, 'R-07'))
})

test('check 9: a rule placed nowhere fails', () => {
  const r = withCopy((edit) => edit('L-04.lane.sil', 'rules:\n  - R-15\n\n', ''))
  assert.ok(failed(r, 9, 'R-15'))
})

test('check 9: the planner building an unsettled rule into a contract fails', () => {
  const r = withCopy((edit) => {
    edit('L-02.lane.sil', 'rules:\n  - R-12\n\n', '')
    edit('C-02.contract.sil', 'used-by:', 'rules:\n  - R-12\n\nused-by:')
  })
  assert.ok(failed(r, 9, 'R-12'))
})

test('check 9: a contract rule placed in a lane instead of its contract fails', () => {
  const r = withCopy((edit) => {
    edit('C-01.contract.sil', 'rules:\n  - R-09\n\n', '')
    edit('L-03.lane.sil', 'rules:\n  - R-07', 'rules:\n  - R-07\n  - R-09')
  })
  assert.ok(failed(r, 9, 'R-09'))
})

test('check 10: a lane using a contract that does not exist fails', () => {
  const r = withCopy((edit) => edit('L-02.lane.sil', '  - C-04', '  - C-04\n  - C-09'))
  assert.ok(failed(r, 10, 'L-02'))
})

test('check 10: a lane missing from the plan fails', () => {
  const r = withCopy((edit) => edit('build-plan.plan.sil', '  - L-04 personal training packs\n', ''))
  assert.ok(failed(r, 10, 'L-04'))
})

test('check 10: a contract listing a lane that does not use it fails', () => {
  const r = withCopy((edit) => edit('C-03.contract.sil', '  - L-05', '  - L-05\n  - L-03'))
  assert.ok(failed(r, 10, 'C-03'))
})

test('check 11: lanes waiting on each other fail', () => {
  const r = withCopy((edit) => {
    edit('L-01.lane.sil', 'checks:', 'depends-on:\n  - L-02\n\nchecks:')
    edit('L-02.lane.sil', 'checks:', 'depends-on:\n  - L-01\n\nchecks:')
  })
  assert.ok(r.failures.some((f) => f.check === 11))
})

test('check 12: a lane with no rules and no checks fails', () => {
  const r = withCopy((edit) => edit('L-05.lane.sil',
    'checks:\n  - every value on the screen comes from C-03 or C-01, never computed on the screen\n  - holdfast review generates the review build without warnings\n', ''))
  assert.ok(failed(r, 12, 'L-05'))
})

test('build order: lanes start together after the contract pass', () => {
  assert.deepEqual(buildOrder(load(EXAMPLES)).waves, [['L-01', 'L-02', 'L-03', 'L-04', 'L-05']])
})

test('build order: a depends-on moves a lane to a later wave', () => {
  const model = withCopyModel((edit) => edit('L-05.lane.sil', 'checks:', 'depends-on:\n  - L-01\n\nchecks:'))
  assert.deepEqual(buildOrder(model).waves, [['L-01', 'L-02', 'L-03', 'L-04'], ['L-05']])
  assert.deepEqual(check(model).failures, [])
})

test('check 8: integration files owned by the plan cannot overlap a lane', () => {
  const r = withCopy((edit) => edit('build-plan.plan.sil', '  - src/app/', '  - src/app/\n  - src/billing/wiring.ts'))
  assert.ok(r.failures.some((f) => f.check === 8 && /build-plan/.test(`${f.id} ${f.message}`)))
})

test('check 10: "depends-on: none" fails with a hint to leave the field empty', () => {
  const r = withCopy((edit) => edit('L-03.lane.sil', 'checks:', 'depends-on:  none\n\nchecks:'))
  assert.ok(r.failures.some((f) => f.check === 10 && f.id === 'L-03' && /leave depends-on empty/.test(f.message)))
})

test('check 8: a note after an owned path does not hide an overlap', () => {
  const r = withCopy((edit) => {
    edit('L-01.lane.sil', '  - src/billing/', '  - src/billing/  fee and discount code')
    edit('L-03.lane.sil', '  - src/guests/', '  - src/billing/guests.ts')
  })
  assert.ok(r.failures.some((f) => f.check === 8 && /src\/billing/.test(f.message)))
})

test('check 6: before the first review build, assumed rules need no go-live date', () => {
  const r = withCopy((edit) => {
    for (const v of ['v5', 'v6', 'v7']) edit(`${v}.review.sil`, 'CONSTRUCT  review', 'CONSTRUCT  draft-review')
    edit('R-04.rule.sil', 'status:            shown', 'status:            assumed')
    edit('R-12.rule.sil', 'status:            shown', 'status:            assumed')
  })
  assert.ok(!r.failures.some((f) => f.check === 6))
})
