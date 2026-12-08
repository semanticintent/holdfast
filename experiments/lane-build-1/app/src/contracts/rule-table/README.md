# Rule table (C-02)

Import from `src/contracts/rule-table/index.ts`. This contract holds **no rows**; each lane owns its own
rows file (e.g. `data/rule-table/R-04.rows.json`) and passes the parsed rows in.

Row shape (`RuleTableRow`), one row per value under a rule key:

```json
{ "ruleKey": "R-12", "valueName": "<name you choose>", "value": 0, "effectiveFrom": "2026-01-01" }
```

- `value` is a finite number or a string (money in whole cents, durations in the unit you name).
- `effectiveFrom` is an ISO date. A row applies from that day on, until a row with a later
  `effectiveFrom` for the same rule key and value name.

Functions:

- `loadRuleRows(input: unknown): RuleTableRow[]` — validates rows (e.g. from `JSON.parse`) and returns them typed.
  Throws one Error listing every bad row, including duplicates of the same rule key + value name + effective-from.
- `valueInEffect(rows, ruleKey, valueName, onDate): number | string` — the value from the row with the
  latest `effectiveFrom` on or before `onDate`. `onDate` is `YYYY-MM-DD`; a date-time string is accepted and only
  its date part is used. Throws if nothing is in effect on that date (missing key/name or all rows in the future).
- `numberInEffect(rows, ruleKey, valueName, onDate): number` — same, but throws if the value is not a number.
