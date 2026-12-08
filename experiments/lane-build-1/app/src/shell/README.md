# Shell (C-01)

Import from `src/shell/index.ts`.

- `escapeHtml(text: string): string` — escapes `& < > " '`. Use it on every piece of text you put into HTML.
- `htmlDocument(title: string, bodyHtml: string): string` — wraps a page body in a full HTML document
  (`<!DOCTYPE html>`, `<head>` with charset and the escaped title, `<body>`). The body is inserted as is.

Toolchain (also C-01, do not edit): `package.json` (`npm test` runs `node --test` over `src/**/*.test.ts` and `tests/**/*.test.ts`, no dependencies)
and `tsconfig.json` (editor only, `noEmit`, `erasableSyntaxOnly`). Node strips the types; see STACK.md for the syntax rules.
