import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { readRuleRows } from '../../contracts/rule-table/index.ts';
import { assertProviderItems } from '../../contracts/charges/conformance.ts';
import { DEFAULT_R12_ROWS_PATH } from './decisions.ts';
import { r12TermsOn, R12_KEY } from './rules.ts';
import { at, booking, cancellation, M1, workspace } from './test-helpers.ts';

test('data/rules/R-12.json holds two rows under R-12 and loads through the C-02 loader', () => {
  const rows = readRuleRows(DEFAULT_R12_ROWS_PATH);
  const r12 = rows.filter((r) => r.ruleKey === R12_KEY);
  assert.equal(rows.length, 2);
  assert.equal(r12.length, 2);
  assert.deepEqual(r12.map((r) => r.valueName).sort(), ['feeCents', 'windowMinutes']);
});

test('fee amount and window are read from the rows file: $10 and 4 hours', () => {
  assert.deepEqual(r12TermsOn(DEFAULT_R12_ROWS_PATH, '2026-12-21'), { feeCents: 1000, windowMinutes: 240 });
});

test('before the rows take effect (go-live 2026-12-18) no R-12 terms are in force', () => {
  assert.equal(r12TermsOn(DEFAULT_R12_ROWS_PATH, '2026-12-17'), undefined);
});

test('changing the rows file changes amount and window with no code change', async () => {
  const ws = workspace(
    [booking('TEST-B-1', at('18:00')), booking('TEST-B-2', at('20:00'))],
    [cancellation('TEST-C-1', 'TEST-B-1', at('15:05')), cancellation('TEST-C-2', 'TEST-B-2', at('15:00'))],
  );
  writeFileSync(ws.rulesPath, JSON.stringify([
    { ruleKey: 'R-12', valueName: 'feeCents', value: 1500, effectiveFrom: '2026-12-18' },
    { ruleKey: 'R-12', valueName: 'windowMinutes', value: 360, effectiveFrom: '2026-12-18' },
  ]));
  const items = await ws.make().provider.chargesFor(M1, '2026-12');
  assertProviderItems(items, M1, '2026-12');
  assert.deepEqual(items.map((i) => [i.reference, i.amountCents]), [['TEST-C-2', 1500], ['TEST-C-1', 1500]]);
});
