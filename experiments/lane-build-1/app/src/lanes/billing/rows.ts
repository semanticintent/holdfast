import { readFileSync } from 'node:fs';
import { loadRuleRows } from '../../contracts/rule-table/index.ts';
import type { RuleTableRow } from '../../contracts/rule-table/index.ts';

/** Where L-01's R-04 rows live. Business values (threshold, percent) are only in this file. */
export const R04_ROWS_URL = new URL('../../../data/rule-table/R-04.rows.json', import.meta.url);

/** Read and validate the R-04 rows through the C-02 loader. Throws if the file or a row is bad. */
export function loadR04Rows(url: URL = R04_ROWS_URL): RuleTableRow[] {
  return loadRuleRows(JSON.parse(readFileSync(url, 'utf8')));
}
