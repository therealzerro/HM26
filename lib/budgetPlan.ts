/**
 * MKT-108 M5 — Budget Planner arithmetic (Ledger wording rule B5, 2026-12-14).
 * An equal split by default; every amount is the member's to change by hand.
 * NO weighting of any kind: not by posted place, not by score, not by anything.
 * Nothing here knows what a ticket costs or pays. Whole cents throughout. Pure.
 */
export const MAX_LIMIT_CENTS = 1_000_000; // $10,000 — a typing guard, not advice

/** "$12.5", "12.50", "12" → cents. Anything else, a negative, or over the guard → null. */
export function parseMoney(raw: string): number | null {
  const t = raw.trim().replace(/^\$/, '').replace(/,/g, '');
  if (!/^\d{1,7}(\.\d{0,2})?$/.test(t)) return null;
  const cents = Math.round(parseFloat(t) * 100);
  return cents >= 0 && cents <= MAX_LIMIT_CENTS ? cents : null;
}
export const fmtMoney = (cents: number): string => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The same whole-cent amount for each of n lines; what does not divide evenly is left unplanned, never handed to one line. */
export function equalSplit(limitCents: number, n: number): number[] {
  if (n <= 0 || limitCents <= 0) return Array.from({ length: Math.max(0, n) }, () => 0);
  return Array.from({ length: n }, () => Math.floor(limitCents / n));
}
export interface PlanTotals { planned: number; left: number; over: number }
/** planned = the sum of the lines; left / over are measured against the limit (one of them is always 0). */
export function totals(limitCents: number, lines: readonly number[]): PlanTotals {
  const planned = lines.reduce((a, b) => a + b, 0);
  return { planned, left: Math.max(0, limitCents - planned), over: Math.max(0, planned - limitCents) };
}
