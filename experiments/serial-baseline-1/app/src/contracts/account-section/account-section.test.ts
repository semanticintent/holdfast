import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, formatCents, keyValueList, dataTable, notice, renderSection, unavailableBlock } from './index.ts';
import type { AccountSection } from './index.ts';

test('escapeHtml escapes markup characters', () => {
  assert.equal(escapeHtml(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
});

test('formatCents', () => {
  assert.equal(formatCents(0), '$0.00');
  assert.equal(formatCents(1000), '$10.00');
  assert.equal(formatCents(5405), '$54.05');
  assert.equal(formatCents(-250), '-$2.50');
  assert.throws(() => formatCents(1.5));
});

test('primitives escape their text', () => {
  assert.match(keyValueList([['<b>', '&']]), /<dt>&lt;b&gt;<\/dt><dd>&amp;<\/dd>/);
  assert.match(dataTable(['h'], [['<i>']]), /<td>&lt;i&gt;<\/td>/);
  assert.match(dataTable(['h'], [], 'Nothing <here>'), /Nothing &lt;here&gt;/);
  assert.match(notice('<x>', 'error'), /role="alert">&lt;x&gt;/);
});

test('renderSection wraps a titled block', async () => {
  // TEST DATA ONLY
  const section: AccountSection = async (memberId, billingMonth) => ({
    id: 'test-section',
    title: `Test <${memberId}>`,
    bodyHtml: keyValueList([['Month', billingMonth]]),
  });
  const html = renderSection(await section('TEST-M-001', '2026-12'));
  assert.match(html, /^<section class="account-section" data-section="test-section"><h2>Test &lt;TEST-M-001&gt;<\/h2>/);
  assert.match(html, /2026-12/);
  assert.match(renderSection(unavailableBlock('x', 'X', 'down')), /notice-error/);
});
