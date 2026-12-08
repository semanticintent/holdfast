// Wires Classes, R-12 and the fee record into a C-05 ChargeProvider and a C-06 AccountSection.
import type { ChargeItem, ChargeProvider } from '../../contracts/charges/index.ts';
import { ChargesUnavailableError, isBillingMonth } from '../../contracts/charges/index.ts';
import type { AccountSection, SectionBlock } from '../../contracts/account-section/index.ts';
import { formatCents, join, notice, paragraph, table } from '../../contracts/account-section/index.ts';
import type { ClassCancellation, ClassesSource } from './classes-source.ts';
import { ClassesUnavailableError } from './classes-source.ts';
import type { LateFee, LateFeeStore } from './fee-store.ts';
import { lateCancellationFeeCents } from './late-cancellation.ts';
import { r12TermsOn } from './rules.ts';
import { MISSING_BOOKING_HANDLING, RULE_DATE_IS_CANCELLATION_DATE, SHOW_RECORDED_FEES_WHEN_CLASSES_DOWN } from './decisions.ts';

export type LateFeeServiceDeps = {
  classes: ClassesSource;
  store: LateFeeStore;
  /** Path to the R-12 rows file (data/rules/R-12.json in the app). */
  rulesPath: string;
};

export type Assessment = {
  /** All fees recorded for the member and month, after recording any new ones. */
  fees: LateFee[];
  /** Cancellations Classes reported whose booking it could not find (no fee charged). */
  missingBookings: ClassCancellation[];
};

export const SECTION_ID = 'late-fees';
export const SECTION_TITLE = 'Late class cancellations';

function localTime(iso: string): string {
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

export function createLateFeeService(deps: LateFeeServiceDeps) {
  const { classes, store, rulesPath } = deps;

  /**
   * Reads the member's cancellations for the month from Classes, records a fee for each new late one
   * (never twice for the same cancellation or booking), and returns the month's recorded fees.
   * Throws ClassesUnavailableError when Classes cannot be read; nothing is recorded then.
   */
  async function assess(memberId: string, billingMonth: string): Promise<Assessment> {
    if (!isBillingMonth(billingMonth)) throw new Error(`billingMonth must be YYYY-MM, got ${billingMonth}`);
    const cancellations = (await classes.getCancellations(memberId, billingMonth))
      .filter((c) => c.memberId === memberId && c.cancelledAt.slice(0, 7) === billingMonth);
    const bookings = await classes.getBookings([...new Set(cancellations.map((c) => c.bookingId))]);
    const byId = new Map(bookings.map((b) => [b.bookingId, b]));
    const missingBookings: ClassCancellation[] = [];
    const seen = new Set<string>();
    for (const c of cancellations) {
      if (seen.has(c.cancellationId)) continue;
      seen.add(c.cancellationId);
      const booking = byId.get(c.bookingId);
      if (booking === undefined || booking.memberId !== memberId) {
        // MISSING_BOOKING_HANDLING: no start time is known, so no fee; the section lists it as missing.
        if (MISSING_BOOKING_HANDLING === 'no-fee-list-as-missing') missingBookings.push({ ...c });
        continue;
      }
      if (await store.hasFeeFor(c.cancellationId, c.bookingId)) continue;
      const terms = r12TermsOn(rulesPath, (RULE_DATE_IS_CANCELLATION_DATE ? c.cancelledAt : booking.startsAt).slice(0, 10));
      if (terms === undefined) continue; // R-12 not in force on that date
      const amountCents = lateCancellationFeeCents(booking.startsAt, c.cancelledAt, terms);
      if (amountCents === 0) continue;
      await store.record({
        cancellationId: c.cancellationId, bookingId: c.bookingId, memberId, billingMonth, amountCents,
        className: booking.className, classStartsAt: booking.startsAt, cancelledAt: c.cancelledAt,
      });
    }
    return { fees: await store.feesFor(memberId, billingMonth), missingBookings };
  }

  /** C-05 provider: one 'late-cancellation-fee' item per recorded fee; reference = cancellation id. */
  const provider: ChargeProvider = {
    async chargesFor(memberId, billingMonth) {
      let result: Assessment;
      try {
        result = await assess(memberId, billingMonth);
      } catch (e) {
        if (e instanceof ClassesUnavailableError) throw new ChargesUnavailableError(`late-cancellation fees: ${e.message}`);
        throw e;
      }
      return result.fees.map((f): ChargeItem => ({
        memberId: f.memberId, billingMonth: f.billingMonth, kind: 'late-cancellation-fee',
        amountCents: f.amountCents, reference: f.cancellationId, chargedAt: f.cancelledAt,
      }));
    },
  };

  const feeTable = (fees: readonly LateFee[]) => join(
    table(['Class', 'Class starts', 'Cancelled at', 'Fee'],
      fees.map((f) => [f.className, localTime(f.classStartsAt), localTime(f.cancelledAt), formatCents(f.amountCents)]),
      'No late-cancellation fees this month.'),
    fees.length > 0 ? paragraph(`Total late-cancellation fees: ${formatCents(fees.reduce((s, f) => s + f.amountCents, 0))}`) : '',
  );

  /** C-06 section: late-cancellation fees charged this month. Never throws for Classes being down. */
  const section: AccountSection = async (memberId, billingMonth): Promise<SectionBlock> => {
    const source = classes.kind === 'stand-in' ? notice('info', 'Class data comes from a stand-in for the Classes system, not the real system.') : '';
    try {
      const { fees, missingBookings } = await assess(memberId, billingMonth);
      const missing = missingBookings.length === 0 ? '' : notice('missing',
        `${missingBookings.length} cancellation(s) could not be matched to a booking in Classes (${missingBookings.map((c) => c.cancellationId).join(', ')}); no fee was charged for them.`);
      return { id: SECTION_ID, title: SECTION_TITLE, bodyHtml: join(source, feeTable(fees), missing) };
    } catch (e) {
      if (!(e instanceof ClassesUnavailableError)) throw e;
      const recorded = SHOW_RECORDED_FEES_WHEN_CLASSES_DOWN ? await store.feesFor(memberId, billingMonth) : [];
      const body = join(
        source,
        notice('missing', 'Class bookings and cancellations could not be read from Classes, so late-cancellation fees for this month are missing. No fee has been estimated.'),
        recorded.length > 0 ? join(paragraph('Fees already recorded before Classes became unavailable:'), feeTable(recorded)) : '',
      );
      return { id: SECTION_ID, title: SECTION_TITLE, bodyHtml: body };
    }
  };

  return { assess, provider, section, classesKind: classes.kind };
}

export type LateFeeService = ReturnType<typeof createLateFeeService>;
