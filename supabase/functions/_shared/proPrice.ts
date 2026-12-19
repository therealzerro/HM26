/**
 * CONTENT-LEDGER-1 part C: what a new Facebook Pro pays a month, by the day they joined. The console's price file: accounting, never offer copy.
 * The steps are constants/proOffer.ts's own (a test holds the last one equal to it).
 *
 * THE ROSTER DOES NOT KNOW THE PRICE: Facebook's file carries none, and the stored column fills itself with the old price. So it is never read here.
 * THE FLASH SALE (the operator, 12/19): from 12/18 to Sunday 1/17/2027 or 5 members, whichever comes first; those five keep the price while they stay. The first five to join from that day are counted
 * at the sale price, everyone after them, or after the last day, at the listed one. Who took the offer is not in the file, so this is the rule, not a receipt.
 */
export const PRICE_STEPS: readonly { from: string; usd: number }[] = [{ from: '2026-04-01', usd: 0.99 }, { from: '2026-05-25', usd: 2.49 }, { from: '2026-12-12', usd: 4.99 }];
export const FLASH = { from: '2026-12-18', through: '2027-01-17', members: 5, usd: 2.49 } as const;   // 30 days after 12/18 (Ledger, 12/19 12:50 AM ET)
/** How far back the rows must reach, so the five are counted from the sale's first day whatever week is on the screen. The database gives 62 days at most. */
export const PAYING_DAYS = 62;
export interface Joined { day: string; price: number | null; n: number }
/** `sale` = how many of `n` are counted at the flash sale's price. */
export interface Paying { day: string; n: number; usd: number; unknown: number; sale: number }

export const listedOn = (day: string): number | null => PRICE_STEPS.filter(s => s.from <= day).pop()?.usd ?? null;
export function payingDays(rows: readonly Joined[]): Paying[] {
  const by = new Map<string, number>(); for (const r of rows) by.set(r.day, (by.get(r.day) ?? 0) + r.n);
  let left: number = FLASH.members;
  return [...by].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, n]) => {
    const sale = day >= FLASH.from && day <= FLASH.through ? Math.min(n, left) : 0, listed = listedOn(day); left -= sale;
    return { day, n, sale, usd: Math.round((sale * FLASH.usd + (n - sale) * (listed ?? 0)) * 100) / 100, unknown: listed === null ? n : 0 };
  });
}
