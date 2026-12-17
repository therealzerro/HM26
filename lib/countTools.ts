/**
 * CTA-2 item 10 (Ledger 12/16 11:13 PM): counts of past draws, for one state. One set of rules for the state page (short form) and the
 * app's Pattern Explorer (full). Pure: rows in, counts out; nothing is fetched, scored or ranked here.
 *
 *   - The record starts April 9, 2026. "This year" is therefore "since {the state's first day on record}", and no past year exists yet.
 *   - "Drawn" is in any order: 1-1-2, 1-2-1 and 2-1-1 are one double.
 *   - Digits stay in the order 0 to 9 and sets in number order. Nothing is sorted by count or by date.
 *   - "What came after": some states hold two draws in one part of the day and we do not hold which came first. So the unit is the part of
 *     the day: after a part of the day in which the number was drawn, the results of the next part of the day on record.
 */
import { pairCounts, type Draw } from '@/site/stats';

export const COUNT_LABEL = 'Counts of past draws. Not a forecast.';
export interface Part { date: string; session: 'midday' | 'evening'; digits: string[] }
export interface CountTools {
  from: string | null; to: string | null; draws: number;
  /** The last 30 days, ending on the newest day on record: pair[a][b], a <= b. */
  pairDraws: number; pairs: number[][];
  doubles: { drawn: number; not: string[] }; triples: { drawn: number; not: string[] };
  /** For each number of the newest part of the day: the earlier times it came, newest first, and what came next. */
  last: Part | null; after: { digits: string; times: { at: Part; next: Part }[] }[];
  /** The newest day each digit was drawn, 0 to 9; null = not on record. */
  digitLast: (string | null)[];
  /** The same month and day in earlier years. Empty until the record is a year old. */
  thisDate: Part[];
}
const sorted = (d: string) => d.split('').sort().join('');
const DIGITS = '0123456789'.split('');
export const ALL_TRIPLES = DIGITS.map(d => d + d + d);
export const ALL_DOUBLES = DIGITS.flatMap(a => DIGITS.filter(b => b !== a).map(b => sorted(a + a + b))).sort();
const minus = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
/** Whole days between two days; 0 = the same day. */
export const daysApart = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** @param today the Eastern day the page is for (its month and day pick the earlier years' rows). */
export function countTools(raw: Draw[], today: string): CountTools {
  const rows = raw.filter(r => /^\d{3}$/.test(r.result_digits) && r.date_et <= today);
  const by = new Map<string, Part>();
  for (const r of rows) {
    const k = `${r.date_et}${r.session === 'midday' ? 0 : 1}`;
    const p = by.get(k) ?? { date: r.date_et, session: r.session, digits: [] };
    p.digits.push(r.result_digits); by.set(k, p);
  }
  const parts = [...by.keys()].sort().map(k => { const p = by.get(k)!; return { ...p, digits: [...p.digits].sort() }; });
  const last = parts[parts.length - 1] ?? null, from = parts[0]?.date ?? null, to = last?.date ?? null;
  const seen = new Set(rows.map(r => sorted(r.result_digits)));
  const month = to ? rows.filter(r => r.date_et > minus(to, 30)) : [];
  const not = (all: string[]) => { const n = all.filter(x => !seen.has(x)); return { drawn: all.length - n.length, not: n }; };
  const digitLast = DIGITS.map(d => { for (let i = parts.length - 1; i >= 0; i--) if (parts[i].digits.some(x => x.includes(d))) return parts[i].date; return null; });
  const after = [...new Map((last?.digits ?? []).map(d => [sorted(d), d])).values()].map(digits => ({
    digits,
    times: parts.slice(0, -1).map((at, i) => ({ at, next: parts[i + 1] })).filter(x => x.at.digits.some(d => sorted(d) === sorted(digits))).reverse(),
  }));
  return { from, to, draws: rows.length, pairDraws: month.length, pairs: pairCounts(month), doubles: not(ALL_DOUBLES), triples: not(ALL_TRIPLES), last, after, digitLast,
    thisDate: parts.filter(p => p.date.slice(5) === today.slice(5) && p.date < today).reverse() };
}
