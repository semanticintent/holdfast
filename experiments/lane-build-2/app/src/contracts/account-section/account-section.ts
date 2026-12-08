/** A titled block for the membership.account screen. */
export type SectionBlock = {
  /** Stable id, e.g. "membership", "guests", "late-fees", "training". */
  id: string;
  /** Plain text title (escaped when rendered). */
  title: string;
  /** Body HTML, built with the primitives below so all text is escaped. */
  bodyHtml: string;
};

/** A section of the account screen: renders one lane's block for a member and billing month (YYYY-MM). */
export type AccountSection = (memberId: string, billingMonth: string) => Promise<SectionBlock>;

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escapes text for use in HTML content or attribute values. */
export function escapeHtml(text: string): string {
  return String(text).replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);
}

/** Formats whole cents as dollars, e.g. 1000 -> "$10.00", -250 -> "-$2.50". */
export function formatCents(cents: number): string {
  if (!Number.isSafeInteger(cents)) throw new Error(`formatCents: not whole cents: ${cents}`);
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}$${dollars}.${String(abs % 100).padStart(2, '0')}`;
}

/** A label/value list (<dl>). Both label and value are plain text. */
export function keyValueList(rows: ReadonlyArray<readonly [label: string, value: string]>): string {
  const items = rows.map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd>`).join('');
  return `<dl class="kv">${items}</dl>`;
}

/** A paragraph of plain text. */
export function paragraph(text: string): string {
  return `<p>${escapeHtml(text)}</p>`;
}

/** A table with a header row. All cells are plain text. `emptyText` is shown instead when there are no rows. */
export function table(headers: readonly string[], rows: ReadonlyArray<readonly string[]>, emptyText = 'None'): string {
  if (rows.length === 0) return paragraph(emptyText);
  const head = headers.map((h) => `<th scope="col">${escapeHtml(h)}</th>`).join('');
  const body = rows.map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('');
  return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

export type NoticeTone = 'info' | 'warning' | 'missing';

/** A highlighted note, e.g. notice('missing', 'Class data is unavailable'). Text is plain. */
export function notice(tone: NoticeTone, text: string): string {
  return `<p class="notice notice-${tone}" role="${tone === 'info' ? 'note' : 'alert'}">${escapeHtml(text)}</p>`;
}

/** Joins already-built HTML fragments. */
export function join(...fragments: readonly string[]): string {
  return fragments.join('');
}

/** The block as HTML. Used by the integration pass to place sections. */
export function renderSection(block: SectionBlock): string {
  const id = escapeHtml(block.id);
  return `<section class="account-section" data-section="${id}" aria-labelledby="section-${id}">` +
    `<h2 id="section-${id}">${escapeHtml(block.title)}</h2>${block.bodyHtml}</section>`;
}
