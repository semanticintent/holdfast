import { escapeHtml } from '../../shell/index.ts';
import type { AccountSection, SectionInput } from '../../contracts/section/index.ts';
import type { ClassFeeProvider, ClassFeesResult } from '../../contracts/class-fees/index.ts';

export function formatCents(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
}

/** "2026-12-03T18:00:00-05:00" -> "2026-12-03 18:00" (as written; no time-zone conversion). */
function showDateTime(iso: string): string {
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

/** C-04 section "classes": this month's late cancellations and their fees. Never throws. */
export function createClassesSection(deps: { provider: ClassFeeProvider }): AccountSection {
  return {
    id: 'classes',
    title: 'Class fees',
    async render(input: SectionInput): Promise<string> {
      let result: ClassFeesResult;
      try {
        result = await deps.provider.classFeesFor(input.memberId, input.billingMonth);
      } catch {
        result = { ok: false, memberId: input.memberId, billingMonth: input.billingMonth, error: 'provider failed' };
      }
      if (!result.ok) {
        return (
          `<p class="class-fees-error">Class fees for ${escapeHtml(input.billingMonth)} could not be read ` +
          `from the Classes system. No class fee has been charged.</p>`
        );
      }
      if (result.fees.length === 0) {
        return `<p>No late class cancellations in ${escapeHtml(input.billingMonth)}.</p>`;
      }
      const rows = result.fees
        .map(
          (f) =>
            `<tr><td>${escapeHtml(f.className)}</td><td>${escapeHtml(showDateTime(f.classStartsAt))}</td>` +
            `<td>${escapeHtml(showDateTime(f.cancelledAt))}</td><td>${escapeHtml(formatCents(f.amountCents))}</td></tr>`,
        )
        .join('');
      const total = result.fees.reduce((s, f) => s + f.amountCents, 0);
      return (
        `<table class="class-fees"><thead><tr><th>Class</th><th>Starts</th><th>Cancelled</th><th>Fee</th></tr></thead>` +
        `<tbody>${rows}</tbody>` +
        `<tfoot><tr><td colspan="3">Total late-cancellation fees</td><td>${escapeHtml(formatCents(total))}</td></tr></tfoot></table>`
      );
    },
  };
}
