# C-02 rule-table

Row shape (`ruleKey`, `valueName`, `value`, `effectiveFrom`) and a loader. Rows files are JSON arrays
of rows and are owned by the lanes that read them (e.g. `data/rules/R-04.json` by L-01). This contract holds no rows.

- `loadRuleRows(file)` reads and validates a rows file.
- `valueInForce(rows, ruleKey, valueName, date)` returns the latest row on or before `date`; throws if none.
- `readRuleNumber(file, ...)` re-reads the file on every call, so editing a row takes effect with no code change.

`fixtures.ts` holds TEST DATA only.
