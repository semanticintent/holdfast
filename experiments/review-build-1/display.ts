// Display-only helpers shared by both exporters. No business logic: these only change how a build's
// answer is written on the page.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2027-01-31" → "31 Jan 2027" (rewrites the string; no date arithmetic). */
export function displayDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${Number(d)} ${MONTHS[Number(m) - 1]} ${y}`;
}

/** What to write when the build throws instead of giving a value. */
export function notAvailable(e: unknown): string {
  return `Not available: ${e instanceof Error ? e.message : String(e)}`;
}
