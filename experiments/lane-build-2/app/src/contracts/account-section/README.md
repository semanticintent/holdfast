# C-06 account-section

The section type for the membership.account screen, plus shared layout primitives. Each lane renders its own
section; the integration pass places them. Import from `src/contracts/account-section/index.ts`.

## Types

```ts
type SectionBlock = { id: string; title: string; bodyHtml: string };
type AccountSection = (memberId: string, billingMonth: string) => Promise<SectionBlock>;
```

- A lane exports one `AccountSection`. `billingMonth` is `YYYY-MM`.
- `title` is plain text. `bodyHtml` is HTML built from the primitives below (they escape all text you pass).
  If you write any HTML by hand, pass every piece of text through `escapeHtml`.
- When a lane's data is missing (e.g. an outside system is down), return a block whose body says so, e.g. `notice('missing', ...)`; do not throw.

## Primitives (all return HTML strings; all text arguments are plain text and are escaped)

- `escapeHtml(text)`
- `formatCents(cents)`: `1000` gives `"$10.00"`, `-250` gives `"-$2.50"`; throws on non-integers.
- `keyValueList([[label, value], ...])`: a `<dl>`.
- `table(headers, rows, emptyText = 'None')`: a table; shows `emptyText` as a paragraph when there are no rows.
- `paragraph(text)`
- `notice(tone, text)`: tone `'info' | 'warning' | 'missing'`.
- `join(...htmlFragments)`: concatenates already-built HTML.
- `renderSection(block)`: `<section class="account-section" data-section="{id}"><h2>{title}</h2>{bodyHtml}</section>`; used by the integration pass.
