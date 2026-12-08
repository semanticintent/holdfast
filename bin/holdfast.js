#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs'
import { load, check, render, buildOrder } from '../src/index.js'

const USAGE = `holdfast: Reaction-Driven Delivery tools

  holdfast check <dir>
      Run the spec checks (1–7), and the build plan checks (8–12) if <dir>
      holds a plan, on the .sil files in <dir>.
      Exits 1 if any check fails.

  holdfast review <dir> --data <file.json> [--out <file.html>] [--production]
      Generate the review build page for the screen named in <file.json>.
      --production leaves out every element the screen marks review-only.
`

const [cmd, dir, ...rest] = process.argv.slice(2)
const opt = (name) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : undefined }

if (!cmd || cmd === '--help' || cmd === '-h' || !dir) {
  process.stdout.write(USAGE)
  process.exit(cmd && cmd !== '--help' && cmd !== '-h' ? 2 : 0)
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
} else {
  process.stderr.write(`Unknown command "${cmd}".\n\n${USAGE}`)
  process.exit(2)
}
