# Stack for this build (applies to every pass)

The plan's paths are placeholders; the stack is fixed here. Paths keep the plan's names, except:
`.tsx` becomes `.ts`, and there is no `vitest.config.ts` (tests use Node's own runner).

- Node 22, TypeScript run directly by Node (type stripping). Use only syntax Node can strip:
  no `enum`, no `namespace`, no parameter properties, no decorators. Use `import type` for types.
- Relative imports with the `.ts` extension, e.g. `import { x } from '../../contracts/member/index.ts'`.
- Tests: `node:test` and `node:assert/strict`, files named `*.test.ts`.
  Run with `node --test <your test paths>`.
- No dependencies. Do not run npm install. No network access.
- A screen section is a function that returns an HTML string. Escape any text you put in HTML.
- Dates are ISO strings (`2026-12-08`); money is in whole cents (integers).
