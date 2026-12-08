# Account-screen section (C-04)

Import types from `src/contracts/section/index.ts`. Types only, no code.

Each lane exports one `AccountSection` for the membership.account screen; the integration page places them.

```ts
type SectionInput   = { memberId: string; billingMonth: string /* YYYY-MM */ };
type AccountSection = {
  id: string;     // unique across lanes, e.g. "billing", "guests", "classes", "training"
  title: string;  // plain-text heading; the page escapes and shows it
  render(input: SectionInput): string | Promise<string>;  // HTML fragment for the section body
};
```

- `render` returns an HTML fragment only (no `<html>`/`<body>`); the page wraps it. Escape every piece of
  text with `escapeHtml` from `src/shell/index.ts`.
- `render` should not throw: if an adapter or data source fails, render a message saying the data could not be read.
- A lane that needs adapters (Payments, Classes, storage) builds its section with its own factory, e.g.
  `createBillingSection(deps): AccountSection`; how the lane injects dependencies is up to the lane,
  but the value it hands to integration is an `AccountSection`.
