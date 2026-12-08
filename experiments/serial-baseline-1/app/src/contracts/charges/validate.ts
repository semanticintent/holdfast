import type { ChargeItem } from './types.ts';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_OR_DATETIME = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;

/** Problems with a charge item (empty when valid). */
export function validateChargeItem(item: unknown): string[] {
  if (typeof item !== 'object' || item === null) return ['item is not an object'];
  const c = item as Record<string, unknown>;
  const p: string[] = [];
  if (typeof c.memberId !== 'string' || c.memberId === '') p.push('memberId must be a non-empty string');
  if (typeof c.billingMonth !== 'string' || !MONTH.test(c.billingMonth)) p.push('billingMonth must be YYYY-MM');
  if (typeof c.kind !== 'string' || c.kind === '') p.push('kind must be a non-empty string');
  if (typeof c.amountCents !== 'number' || !Number.isInteger(c.amountCents) || c.amountCents <= 0) p.push('amountCents must be a positive whole number of cents');
  if (typeof c.reference !== 'string' || c.reference === '') p.push('reference must be a non-empty string');
  if (typeof c.chargedAt !== 'string' || !DATE_OR_DATETIME.test(c.chargedAt)) p.push('chargedAt must be an ISO date or date-time');
  return p;
}

/** Problems with a provider's answer for (memberId, billingMonth). */
export function validateProviderAnswer(items: readonly ChargeItem[], memberId: string, billingMonth: string): string[] {
  const p: string[] = [];
  const refs = new Set<string>();
  items.forEach((item, i) => {
    for (const e of validateChargeItem(item)) p.push(`item ${i}: ${e}`);
    if (item.memberId !== memberId) p.push(`item ${i}: belongs to another member`);
    if (item.billingMonth !== billingMonth) p.push(`item ${i}: belongs to another billing month`);
    if (refs.has(item.reference)) p.push(`item ${i}: duplicate reference ${item.reference}`);
    refs.add(item.reference);
  });
  return p;
}

export function sumCents(items: readonly ChargeItem[]): number {
  return items.reduce((s, i) => s + i.amountCents, 0);
}
