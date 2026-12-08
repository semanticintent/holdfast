# C-02 rule-table

Shape of a rule-table row and a loader. Holds no business rows; each lane owns its own rows file
(L-01 `data/rules/R-04.json`, L-03 `data/rules/R-12.json`).

Import from `src/contracts/rule-table/index.ts`.

## Row

```ts
type RuleRow = { ruleKey: string; valueName: string; value: number | string | boolean; effectiveFrom: string };
```

- One row per value under a rule key, e.g. `{ "ruleKey": "R-12", "valueName": "feeCents", "value": ..., "effectiveFrom": "2026-12-18" }`.
  Value names are chosen by the lane that owns the file.
- `effectiveFrom` is an ISO date (`YYYY-MM-DD`), inclusive. Money is whole cents; percents are plain numbers.
- A rows file is a JSON **array** of rows. Two rows with the same ruleKey, valueName and effectiveFrom are an error.

## Functions

- `readRuleRows(path): RuleRow[]` — read and validate a rows file (throws on a malformed row).
- `parseRuleRows(json): RuleRow[]` — same, from already-parsed JSON.
- `valueInForce(rows, ruleKey, valueName, onDate): RuleValue` — the row with the latest `effectiveFrom` on or before `onDate`. Throws if none.
- `numberInForce(...)` — as above, throws unless the value is a number.
- `loadValueInForce(path, ruleKey, valueName, onDate)` — read the file (on every call) and pick the value. Changing a row changes the result with no code change.
- `isIsoDate(s)` — true for a real calendar date in `YYYY-MM-DD` form.
