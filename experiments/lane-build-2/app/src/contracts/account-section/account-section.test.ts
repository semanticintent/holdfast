// Values here are TEST DATA ONLY.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, formatCents, join, keyValueList, notice, paragraph, renderSection, table } from './index.ts';
import type { AccountSection } from './index.ts';

test('escapeHtml escapes the five HTML characters', () => {
  assert.equal(escapeHtml(`<a href="x">Tom & 'Jo'</a>`), '&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jo&#39;&lt;/a&gt;');
});

test('formatCents', () => {
  assert.equal(formatCents(1000), '$10.00');
  assert.equal(formatCents(5), '$0.05');
  assert.equal(formatCents(0), '$0.00');
  assert.equal(formatCents(123456789), '$1,234,567.89');
  assert.equal(formatCents(-250), '-$2.50');
  assert.throws(() => formatCents(10.5));
});

test('primitives escape all text', () => {
  assert.equal(keyValueList([['<b>', 'x&y']]), '<dl class="kv"><dt>&lt;b&gt;</dt><dd>x&amp;y</dd></dl>');
  assert.equal(
    table(['A<'], [['<i>1</i>']]),
    '<table><thead><tr><th scope="col">A&lt;</th></tr></thead><tbody><tr><td>&lt;i&gt;1&lt;/i&gt;</td></tr></tbody></table>',
  );
  assert.equal(table(['A'], [], 'TEST none <yet>'), '<p>TEST none &lt;yet&gt;</p>');
  assert.equal(paragraph('a<b'), '<p>a&lt;b</p>');
  assert.equal(notice('missing', 'TEST <down>'), '<p class="notice notice-missing" role="alert">TEST &lt;down&gt;</p>');
  assert.equal(notice('info', 'x'), '<p class="notice notice-info" role="note">x</p>');
  assert.equal(join('<p>a</p>', '<p>b</p>'), '<p>a</p><p>b</p>');
});

test('renderSection wraps a titled block', () => {
  const html = renderSection({ id: 'test-section', title: 'TEST <Title>', bodyHtml: '<p>body</p>' });
  assert.equal(
    html,
    '<section class="account-section" data-section="test-section" aria-labelledby="section-test-section">' +
      '<h2 id="section-test-section">TEST &lt;Title&gt;</h2><p>body</p></section>',
  );
});

test('a section is an async function of (memberId, billingMonth)', async () => {
  const section: AccountSection = async (memberId, billingMonth) => ({
    id: 'test',
    title: 'TEST',
    bodyHtml: keyValueList([['Member', memberId], ['Month', billingMonth]]),
  });
  const block = await section('TEST-M-001', '2026-12');
  assert.match(renderSection(block), /TEST-M-001.*2026-12/);
});
