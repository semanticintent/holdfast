import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { load, check } from '../src/index.js'

const EXAMPLES = new URL('../spec/examples/', import.meta.url).pathname

// Every violation is made in a temporary copy. The real example files are never written.
function withCopy(edit) {
  const dir = mkdtempSync(join(tmpdir(), 'holdfast-test-'))
  try {
    cpSync(EXAMPLES, dir, { recursive: true })
    edit((file, from, to) => {
      const p = join(dir, file)
      const s = readFileSync(p, 'utf8')
      assert.ok(s.includes(from), `test setup: "${from}" not found in ${file}`)
      writeFileSync(p, s.replace(from, to))
    })
    return check(load(dir))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
const failed = (result, n, id) => result.failures.some((f) => f.check === n && f.id === id)

test('the worked example passes all seven checks', () => {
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
