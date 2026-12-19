/**
 * CONTENT-LEDGER-1 part C: what a new Facebook Pro pays a month, by the day they joined. The console's price file: accounting, never offer copy.
 * The steps are constants/proOffer.ts's own (a test holds the last one equal to it).
 *
 * THE ROSTER DOES NOT KNOW THE PRICE. Facebook's file carries none, and the stored column fills itself with the old price, the same amount as the
 * flash sale's. So from the sale's first day a stored old price proves nothing: the member is counted, and the money says "price not known".
 * When the sale is over, put its last day in `through` and every day after it is known again.
 */
export const PRICE_STEPS: readonly { from: string; usd: number }[] = [{ from: '2026-04-01', usd: 0.99 }, { from: '2026-05-25', usd: 2.49 }, { from: '2026-12-12', usd: 4.99 }];
export const FLASH: { from: string; through: string | null } = { from: '2026-12-18', through: null };
export interface Joined { day: string; price: number | null; n: number }
export interface Paying { day: string; n: number; usd: number; unknown: number }

/** The price on the day joined; null = not known. */
export function priceOn(day: string, stored: number | null): number | null {
  const listed = PRICE_STEPS.filter(s => s.from <= day).pop()?.usd ?? null;
  if (day < FLASH.from || (FLASH.through !== null && day > FLASH.through)) return listed;
  return stored === listed ? listed : null;
}
export function payingDays(rows: readonly Joined[]): Paying[] {
  const by = new Map<string, Paying>();
  for (const r of rows) {
    const d = by.get(r.day) ?? { day: r.day, n: 0, usd: 0, unknown: 0 }, p = priceOn(r.day, r.price === null ? null : Number(r.price));
    d.n += r.n; if (p === null) d.unknown += r.n; else d.usd = Math.round((d.usd + p * r.n) * 100) / 100; by.set(r.day, d);
  }
  return [...by.values()].sort((a, b) => (a.day < b.day ? -1 : 1));
}
