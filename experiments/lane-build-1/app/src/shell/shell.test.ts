import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, htmlDocument } from './index.ts';

test('escapeHtml escapes HTML special characters', () => {
  assert.equal(escapeHtml(`<a href="x">Tom & Jerry's</a>`), '&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;');
});

test('htmlDocument wraps the body and escapes the title', () => {
  const doc = htmlDocument('A & B', '<main>hi</main>');
  assert.ok(doc.startsWith('<!DOCTYPE html>'));
  assert.ok(doc.includes('<title>A &amp; B</title>'));
  assert.ok(doc.includes('<body>\n<main>hi</main>\n</body>'));
});
