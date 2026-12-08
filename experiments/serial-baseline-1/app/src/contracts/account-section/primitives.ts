import type { SectionBlock } from './types.ts';

/** Escapes text for HTML element content and attribute values. */
export function escapeHtml(text: string | number): string {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Whole cents to "$12.34" (negative as "-$12.34"). */
export function formatCents(cents: number): string {
  if (!Number.isInteger(cents)) throw new Error(`not whole cents: ${cents}`);
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** A definition list of label/value pairs (both plain text). */
export function keyValueList(rows: readonly (readonly [label: string, value: string])[]): string {
  const items = rows.map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd>`).join('');
  return `<dl class="kv">${items}</dl>`;
}

/** A table of plain-text cells. `empty` is shown when there are no rows. */
export function dataTable(headers: readonly string[], rows: readonly (readonly string[])[], empty = 'None'): string {
  if (rows.length === 0) return `<p class="empty">${escapeHtml(empty)}</p>`;
  const head = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
  const body = rows.map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('');
  return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

export type NoticeTone = 'info' | 'warning' | 'error';

/** A short plain-text notice. */
export function notice(text: string, tone: NoticeTone = 'info'): string {
  return `<p class="notice notice-${tone}" role="${tone === 'info' ? 'status' : 'alert'}">${escapeHtml(text)}</p>`;
}

/** A small plain-text heading inside a section. */
export function subheading(text: string): string {
  return `<h3>${escapeHtml(text)}</h3>`;
}

/** Renders a block as a <section>. */
export function renderSection(block: SectionBlock): string {
  return `<section class="account-section" data-section="${escapeHtml(block.id)}"><h2>${escapeHtml(block.title)}</h2>${block.bodyHtml}</section>`;
}

/** A block used when a section could not be built at all. */
export function unavailableBlock(id: string, title: string, message: string): SectionBlock {
  return { id, title, bodyHtml: notice(message, 'error') };
}
