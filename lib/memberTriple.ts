/**
 * TRIPLE BOARD SIGNAL on the member screens (operator, 2026-12-16; Ledger's addition of 9:57 AM the same day).
 * The rule is NOT here: findTripleBoard (lib/tripleRule.ts, MKT-87) is the one rule, and the Pro brief and the reels use
 * the same function. This file only hands it a day's board rows and adds where the number stands on each board.
 * Pure: no read, no write. A fact about what was posted, never about what will be drawn.
 */
import { findTripleBoard } from './tripleRule';
import { addDays } from './memberClock';
import { onTime } from './memberMatch';
import type { BoardRow, BoardTime, Scope } from './memberData';

export type TriplePlaces = Record<Scope, number>;
export interface Triple { digits: string; places: TriplePlaces }
/** What a Free member may be told: how many. It has no field that could hold a number or a place. */
export interface TripleFacts { n: number; /** All six of today's All-Day board are on this member's screen. */ near: boolean; days: TripleDays | null }
/** How often a triple was posted: days with one, of days with three whole boards, through yesterday. */
export interface TripleDays { days: number; of: number; from: string; through: string }

/** A board not in the rows = not served to this member = no triple: Free never gets one of today from here. */
export function triplesOf(date: string, rows: readonly BoardRow[]): Triple[] {
  const on = (s: Scope) => rows.filter(r => r.slate_date === date && r.scope === s).sort((a, b) => a.rank - b.rank);
  const boards = { midday: on('midday'), evening: on('evening'), allday: on('allday') };
  if (Object.values(boards).some(b => b.length !== 6)) return [];
  const asked = Object.fromEntries(Object.entries(boards).map(([s, b]) => [s, b.map(r => ({ comboSet: r.combo_set, bestOrder: r.posted_order }))]));
  return findTripleBoard(asked).map(t => {
    const digits = t.digits.replace(/\D/g, '');
    const place = (s: Scope) => boards[s].find(r => r.posted_order === digits)!.rank;
    return { digits, places: { midday: place('midday'), evening: place('evening'), allday: place('allday') } };
  });
}

/** The finished days that had one (Ledger 2026-12-16, 9:57 AM, 4: after grading, for every member). Today is never in it. */
export function triplePast(today: string, rows: readonly BoardRow[]): Map<string, Triple[]> {
  const out = new Map<string, Triple[]>();
  for (const date of new Set(rows.map(r => r.slate_date))) { const t = date < today ? triplesOf(date, rows) : []; if (t.length) out.set(date, t); }
  return out;
}

/** Yesterday's triple for a Free member: all three boards are open by now, and all three were on time for every draw (ONTIME-1). */
export function tripleYesterday(today: string, rows: readonly BoardRow[], times: readonly BoardTime[] | null): Triple[] {
  const day = addDays(today, -1);
  return (['allday', 'midday', 'evening'] as const).every(scope => onTime({ slate_date: day, scope }, times) === true) ? triplesOf(day, rows) : [];
}

/** The server's word, read with care: anything but a whole number is "not known", and nothing is then shown. */
export const tripleCount = (a: unknown): number => { const n = (a as { n?: unknown } | null)?.n; return typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : 0; };
export function tripleDays(a: unknown): TripleDays | null {
  const x = a as Partial<TripleDays> | null;
  return x && typeof x.days === 'number' && typeof x.of === 'number' && x.days > 0 && x.of >= x.days && typeof x.from === 'string' && typeof x.through === 'string' ? { days: x.days, of: x.of, from: x.from, through: x.through } : null;
}
