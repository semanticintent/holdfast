import { REVIEW_ELEMENTS, list, ids, parseAnswer, reviewsShowing, pending } from './model.js'

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

/**
 * Render one screen as a review build or a production build.
 *
 * model:      from load()
 * data:       what the running system shows for one record (see spec/examples/data/)
 * production: false → review build, every element present, review-only ones marked
 *             true  → elements listed in the screen's review-only field are left out of the HTML
 *
 * Returns { html, warnings }.
 */
export function render(model, data, { production = false } = {}) {
  const warnings = []
  const screen = model.screens[data.screen]
  if (!screen) throw new Error(`screen ${data.screen} not found`)
  const latest = model.latest
  if (!latest) throw new Error('no review found')

  const reviewOnly = new Set(list(screen.fields['review-only']))
  for (const name of reviewOnly) {
    if (!REVIEW_ELEMENTS.includes(name)) warnings.push(`unknown review-only element "${name}" in ${screen.id}`)
  }
  const screenRules = new Set(ids(screen.fields.rules))

  // An element is rendered unless this is production and the screen marks it review-only.
  const show = (name) => !(production && reviewOnly.has(name))
  const mark = (name) => (reviewOnly.has(name) ? ' review-only' : '')
  const el = (name, tag, cls, inner) =>
    show(name) ? `<${tag} class="${cls}${mark(name)}" data-element="${name}">${inner}</${tag}>` : ''

  const statusTag = (rule) => {
    if (!show('rule-status-tags')) return ''
    const st = rule.fields.status
    const shownIn = reviewsShowing(model, rule.id)
    const label =
      st === 'shown' ? `shown ${shownIn.length}×, no answer`
      : st === 'assumed' && shownIn.includes(latest) ? `assumed · new in ${latest.id}`
      : st === 'confirmed' ? `confirmed · ${rule.fields.owner}`
      : st
    return ` <span class="status ${esc(st)}${mark('rule-status-tags')}" data-element="rule-status-tags">${esc(label)}</span>`
  }

  // ── main column: the screen itself, with "why?" on every value ──
  let n = 0
  const rows = []
  const questionRows = []
  for (const section of data.sections ?? []) {
    let html = `<div class="card"><h2>${esc(section.heading)}</h2>`
    for (const row of section.rows ?? []) {
      const rule = model.rules[row.rule]
      if (!rule) { warnings.push(`row "${row.label}" names unknown rule ${row.rule}`); continue }
      if (!screenRules.has(rule.id)) warnings.push(`rule ${rule.id} is used on ${screen.id} but not listed in its rules`)
      const id = `why-${++n}`
      html += `<div class="row"><span class="label">${esc(row.label)}</span>` +
        `<span class="value">${esc(row.value)} <button class="why" data-for="${id}">why?</button></span></div>` +
        `<div class="explain" id="${id}">Rule <code>${esc(rule.id)}</code> "${esc(rule.fields.statement)}"${statusTag(rule)}<br>` +
        `Inputs: ${esc(row.inputs)}</div>`
      if (['assumed', 'shown'].includes(rule.fields.status)) questionRows.push({ row, rule })
    }
    rows.push(html + '</div>')
  }

  // ── review elements ──
  const banner = el('review-banner', 'div', 'banner',
    `<strong>REVIEW BUILD ${esc(latest.id)}</strong>` +
    `<span>Real data, not production. Nothing you do here takes effect.</span>` +
    `<span class="mock">Data: ${esc(latest.fields.data)}</span>` +
    (show('about-panel') ? `<button class="about-btn" id="about-open">About this page</button>` : ''))

  const about = el('about-panel', 'div', 'about', ABOUT)

  const legend = show('rule-status-tags')
    ? `<div class="legend${mark('rule-status-tags')}" data-element="rule-status-tags">Rule status:
        <span class="status assumed">assumed</span> our guess
        <span class="status shown">shown</span> seen, no answer yet
        <span class="status confirmed">confirmed</span> owner said yes
        <span class="status locked">locked</span> part of the contract</div>`
    : ''

  const questions = el('questions-panel', 'div', 'card',
    `<h2>Questions on this screen</h2>` +
    (questionRows.length === 0 ? '<p>No open questions.</p>' : questionRows.map(({ row, rule }, i) => {
      const shownIn = reviewsShowing(model, rule.id)
      const meta = `Rule ${rule.id} · ${rule.fields.status === 'shown' ? `shown ${shownIn.length}×, no answer` : `new in ${latest.id}`}`
      const open = list(rule.fields.open)
      const options = list(rule.fields.options)
      const text = esc(row.case ?? list(rule.fields.examples)[0])
      const ask = open.length
        ? `<p>${text} ${esc(open[0])}</p><div class="answers" data-q="q${i}">${options.map((o) => `<button>${esc(o)}</button>`).join('')}<button>Don't understand</button></div>`
        : `<p>${text} <strong>Is that right?</strong></p><div class="answers" data-q="q${i}"><button>Yes</button><button>No</button><button>Don't understand</button></div>`
      return `<div class="q"><div class="meta">${esc(meta)}</div>${ask}<textarea placeholder="Optional: what should happen instead?"></textarea></div>`
    }).join('')))

  const changedLines = list(latest.fields.changed)
  const settled = Object.values(model.rules).filter((r) => ['confirmed', 'locked'].includes(r.fields.status))
  const changed = el('what-changed', 'div', 'card',
    `<h2>What changed in ${esc(latest.id)}</h2><ul class="changes">` +
    changedLines.map((line) => {
      const [epId] = ids([line])
      const ep = model.episodes[epId]
      const why = ep ? ` <span class="meta">${esc(String(ep.fields.reason ?? '').replace(/\n/g, ' '))}</span>` : ''
      return `<li>${esc(line.split('→').slice(1).join('→').trim() || line)}.${why}</li>`
    }).join('') +
    `<li>${settled.length} rules confirmed or locked so far.</li></ul>`)

  const goLiveRules = pending(model)
  const goLive = el('before-go-live', 'div', 'card deadline',
    `<h2>Before go-live</h2><p class="small">These assumptions go live as they are unless an owner answers by <strong>${esc(latest.fields['go-live'])}</strong>:</p><table>` +
    goLiveRules.map((r) => {
      const count = reviewsShowing(model, r.id).length
      const seen = r.fields.status === 'assumed' ? 'new' : `shown ${count}×`
      return `<tr><td><code>${esc(r.id)}</code></td><td>${esc(r.fields.statement)}</td><td>${seen}</td><td>${esc(r.fields.owner)}</td></tr>`
    }).join('') + `</table>`)

  const aside = [questions, changed, goLive].join('')
  const anyReviewOnly = !production && reviewOnly.size > 0
  const switcher = anyReviewOnly
    ? `<div class="viewswitch" role="group" aria-label="Page view"><button class="on" data-view="review">Review build</button><button data-view="prod">Production preview</button></div>`
    : ''

  const title = production ? `${data.title}` : `Review build ${latest.id}: ${data.title}`
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>${CSS}</style>
</head>
<body class="${aside ? '' : 'single'}">
${banner}
${about}
<div class="wrap">
<main>
<div class="card"><h1>${esc(data.title)}</h1><p class="sub">${esc(data.subtitle)}</p>${legend}</div>
${rows.join('\n')}
</main>
${aside ? `<aside>${aside}</aside>` : ''}
</div>
<p class="foot">Generated by Holdfast from ${model.all.length} spec files · ${production ? 'production build' : `review build ${esc(latest.id)}`} · ${esc(data.note)}</p>
${switcher}
<script>${JS}</script>
</body>
</html>
`
  return { html, warnings }
}

const ABOUT = `<div class="about-inner">
<button class="about-toggle" id="about-toggle" aria-expanded="false"><span class="chev">▸</span> About this page: what it is, why it exists, how to use it</button>
<div class="about-body">
<section><h3>What</h3><p>This is a <strong>review build</strong> of the system. It runs on a copy of real data, so the people and numbers will look familiar.</p><p>It is not the live system. Nothing you click here changes a real account, charges anyone, or sends anything to anyone.</p></section>
<section><h3>Why</h3><p>We built a working system before every rule was decided. Where a rule was missing, we made our best guess and labelled it, so a guess never passes as a decision.</p><p>It is easier to judge a rule on a real record than in a document. Your answers decide how the system behaves when it goes live.</p></section>
<section><h3>How</h3><ol>
<li>Look at the numbers. Click <strong>why?</strong> to see which rule produced them and what went into it.</li>
<li>Check the colour: <span class="status assumed">assumed</span> is our guess, <span class="status shown">shown</span> has been seen but not answered, <span class="status confirmed">confirmed</span> is agreed, <span class="status locked">locked</span> is settled.</li>
<li>Answer the questions: <strong>Yes</strong>, <strong>No</strong> or <strong>Don't understand</strong>. All three help. Add a note if you can.</li>
<li>"Don't understand" is useful. It tells us we described something the way your business doesn't think about it.</li>
<li>Each rule has an owner. Only the owner's answer confirms it; everyone else's answers are input.</li>
<li>Not answering is fine, but a guess stays a guess. Anything listed under <strong>Before go-live</strong> goes live as it is unless someone answers by the date shown.</li>
<li>The next version lists what changed because of your answers.</li>
</ol></section>
</div></div>`

const CSS = `
:root { --ink:#1d2327; --muted:#5f6b73; --line:#dde3e7; --bg:#f6f8f9; --card:#fff;
  --assumed:#b0306a; --assumed-bg:#fbe9f1; --shown:#2a6fb0; --shown-bg:#e8f1fa;
  --confirmed:#2e7d4f; --confirmed-bg:#e7f4ec; --locked:#4a4f55; --locked-bg:#eceef0;
  --brand:#0f6e72; --brand-soft:#e3f3f2; }
* { box-sizing:border-box; }
body { margin:0; font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif; color:var(--ink); background:var(--bg); }
.banner { background:var(--brand); color:#fff; padding:10px 24px; display:flex; gap:16px; flex-wrap:wrap; align-items:center; font-size:14px; }
.banner strong { background:#fff; color:var(--brand); padding:2px 8px; border-radius:3px; letter-spacing:.04em; }
.banner .mock { margin-left:auto; opacity:.85; }
.about-btn { font:inherit; font-size:14px; background:transparent; color:#fff; border:1px solid rgba(255,255,255,.6); border-radius:14px; padding:2px 12px; cursor:pointer; }
.about { background:var(--brand-soft); border-bottom:1px solid #c4e3e1; }
.about-inner { max-width:1180px; margin:0 auto; padding:0 24px; }
.about-toggle { width:100%; text-align:left; font:inherit; font-weight:600; color:var(--brand); background:none; border:0; padding:10px 0; cursor:pointer; }
.about-toggle .chev { display:inline-block; transition:transform .15s; }
.about.open .about-toggle .chev { transform:rotate(90deg); }
.about-body { display:none; grid-template-columns:repeat(3,1fr); gap:20px; padding:4px 0 20px; }
.about.open .about-body { display:grid; }
.about-body section { background:#fff; border:1px solid #c4e3e1; border-radius:8px; padding:14px 16px; font-size:14px; }
.about-body h3 { margin:0 0 6px; font-size:13px; text-transform:uppercase; letter-spacing:.06em; color:var(--brand); }
.about-body p { margin:0 0 8px; } .about-body ol { margin:0; padding-left:18px; } .about-body li { margin-bottom:6px; }
.wrap { max-width:1180px; margin:0 auto; padding:24px; display:grid; grid-template-columns:1fr 380px; gap:24px; }
body.single .wrap, body.prod .wrap { grid-template-columns:1fr; max-width:820px; }
@media (max-width:960px) { .wrap { grid-template-columns:1fr; } .about-body { grid-template-columns:1fr; } }
h1 { font-size:22px; margin:0 0 4px; }
h2 { font-size:15px; text-transform:uppercase; letter-spacing:.06em; color:var(--muted); margin:0 0 12px; }
.card { background:var(--card); border:1px solid var(--line); border-radius:8px; padding:18px 20px; margin-bottom:20px; }
.sub { color:var(--muted); margin:0 0 16px; } .small { font-size:14px; margin:0 0 8px; }
.row { display:flex; justify-content:space-between; align-items:baseline; padding:10px 0; border-top:1px solid var(--line); gap:12px; }
.card h2 + .row { border-top:0; }
.label { color:var(--muted); } .value { font-weight:600; text-align:right; }
.why { font:inherit; font-size:12px; border:1px solid var(--line); background:#fff; border-radius:12px; padding:1px 9px; margin-left:8px; cursor:pointer; color:var(--shown); }
.explain { display:none; margin:4px 0 10px; padding:10px 12px; background:var(--bg); border-left:3px solid var(--shown); font-size:14px; border-radius:0 4px 4px 0; }
.explain.open { display:block; }
.status { font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:.05em; padding:1px 7px; border-radius:3px; white-space:nowrap; }
.assumed { color:var(--assumed); background:var(--assumed-bg); } .shown { color:var(--shown); background:var(--shown-bg); }
.confirmed { color:var(--confirmed); background:var(--confirmed-bg); } .locked { color:var(--locked); background:var(--locked-bg); }
.legend { display:flex; gap:6px; flex-wrap:wrap; font-size:12px; color:var(--muted); align-items:center; }
.q { border-top:1px solid var(--line); padding:14px 0; } .q:first-of-type { border-top:0; padding-top:0; }
.q p { margin:6px 0 10px; } .meta { font-size:12px; color:var(--muted); }
.answers { display:flex; gap:8px; flex-wrap:wrap; }
.answers button { font:inherit; font-size:14px; padding:5px 14px; border-radius:5px; border:1px solid var(--line); background:#fff; cursor:pointer; }
.answers button:hover { border-color:var(--brand); }
.answers button.picked { background:var(--brand); color:#fff; border-color:var(--brand); }
textarea { width:100%; margin-top:8px; font:inherit; font-size:14px; padding:6px 8px; border:1px solid var(--line); border-radius:5px; display:none; }
textarea.open { display:block; }
ul.changes { margin:0; padding-left:18px; font-size:14px; } ul.changes li { margin-bottom:8px; }
.deadline { border:1px solid var(--assumed); background:var(--assumed-bg); }
table { width:100%; border-collapse:collapse; font-size:14px; } td { padding:6px 4px; border-top:1px solid var(--line); vertical-align:top; }
.foot { max-width:1180px; margin:0 auto; padding:0 24px 32px; color:var(--muted); font-size:13px; }
.viewswitch { position:fixed; right:18px; bottom:18px; z-index:10; display:flex; background:#fff; border:1px solid var(--line); border-radius:22px; padding:3px; box-shadow:0 2px 10px rgba(0,0,0,.12); font-size:13px; }
.viewswitch button { font:inherit; border:0; background:none; padding:6px 14px; border-radius:18px; cursor:pointer; color:var(--muted); }
.viewswitch button.on { background:var(--brand); color:#fff; }
body.prod .review-only { display:none !important; }
`

const JS = `
document.querySelectorAll('.why').forEach(b => b.addEventListener('click', () => document.getElementById(b.dataset.for).classList.toggle('open')));
document.querySelectorAll('.answers').forEach(g => { const note = g.nextElementSibling;
  g.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    g.querySelectorAll('button').forEach(x => x.classList.remove('picked')); b.classList.add('picked'); if (note) note.classList.add('open'); })); });
const about = document.querySelector('.about'), toggle = document.getElementById('about-toggle'), opener = document.getElementById('about-open');
const setAbout = o => { about.classList.toggle('open', o); toggle.setAttribute('aria-expanded', o); };
if (about && toggle) toggle.addEventListener('click', () => setAbout(!about.classList.contains('open')));
if (about && opener) opener.addEventListener('click', () => { setAbout(true); about.scrollIntoView({ behavior: 'smooth' }); });
document.querySelectorAll('.viewswitch button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.viewswitch button').forEach(x => x.classList.toggle('on', x === b));
  document.body.classList.toggle('prod', b.dataset.view === 'prod'); }));
`
