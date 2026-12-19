/**
 * RECORD-2 Part 1 (Ledger 12/18 10:55 PM): THE compact day row. One component for the app's Track Record (state mode) and the public
 * /record/{state}/ pages: what a row says, which number is lit, which days close up into one line, and every size and colour it is drawn in
 * are decided HERE. The app's drawing (components/member/RecordRows.tsx) and the site's (site/recordSlate.ts) only put it on the screen;
 * __tests__/record2.test.ts fails if either works out a row, a line or a measure of its own.
 * Pure: no read, no write.
 */
import { gradedTiles, type GradedTile } from '@/lib/homeGraded';
import { gradedOn } from '@/lib/memberMatch';
import type { BoardRow, MatchRow, ResultRow, Scope } from '@/lib/memberData';

export const ROW = { height: 56, date: 46, gap: 4, digits: 15, digitsLine: 21, draw: 10, drawLine: 12, radius: 7, /** days a page, or a tap on "Show 30 more" */ load: 30 } as const;
export const ROW_COPY = {
  quiet: '{days} · no {State} match', quietMany: '{days} · no match in your states',   // the second MINE: several states chosen
  noBoard: 'No board was posted this day.', waiting: 'Not graded yet', waitingPart: '{Part} not graded yet.',                  // MINE: the first is the record's own line
  more: 'Show 30 more', open: 'Show the full cards', close: 'Close the full cards',     // the last two MINE, read aloud only
  older: 'Older', newer: 'Newer',
} as const;

export interface RecordRow { date: string; board: Scope; /** null = there is nothing to grade: `note` says why */ tiles: GradedTile[] | null; note?: string }
export type RecordItem = { kind: 'day'; row: RecordRow } | { kind: 'quiet'; from: string; to: string; line: string; rows: RecordRow[] };

const parts = (d: string) => { const x = new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }).split(', '); return { weekday: x[0], day: x[1] }; };
/** "Thu" over "Dec 17". */
export const rowDate = parts;
/** "Dec 15", "Dec 14 – 15", "Nov 30 – Dec 2". */
export function daySpan(from: string, to: string): string {
  const a = parts(from).day, b = parts(to).day;
  return from === to ? a : a.split(' ')[0] === b.split(' ')[0] ? `${a} – ${b.split(' ')[1]}` : `${a} – ${b}`;
}
/** One board of one day. Only a match in the chosen state(s) lights a number; `states` empty = every state. */
export function recordRow(date: string, board: Scope, six: readonly BoardRow[], matches: readonly MatchRow[], states: readonly string[], note?: string): RecordRow {
  const picks = [...six].sort((a, b) => a.rank - b.rank);
  if (picks.length !== 6) return { date, board, tiles: null, note: note ?? ROW_COPY.noBoard };
  const tiles = gradedTiles(picks, matches.filter(m => m.slate_date === date && m.scope === board && m.rank != null && (!states.length || states.includes(m.jurisdiction))));
  return { date, board, tiles, ...(note ? { note } : {}) };
}
/** What a board not graded in full is waiting for; undefined once it is. With one part of the day in, its matches are lit, so the line names the other part (Ledger 12/19 2:35 AM, fix 5). */
export function waitingNote(board: Scope, date: string, results: readonly Pick<ResultRow, 'date_et' | 'session'>[] | null): string | undefined {
  if (results && gradedOn(board, date, results)) return undefined;
  const left = board === 'allday' && results ? (['midday', 'evening'] as const).filter(p => !gradedOn(p, date, results)) : [];
  return left.length === 1 ? ROW_COPY.waitingPart.replace('{Part}', left[0] === 'midday' ? 'Midday' : 'Evening') : ROW_COPY.waiting;
}
/** A graded day on which none of the six came up where we are looking. A day without a board, or one still waiting, is never called that. */
export const isQuiet = (r: RecordRow): boolean => !!r.tiles && !r.note && r.tiles.every(t => !t.type);
/** Newest first in, newest first out. Days next to each other with no match become one line; opened, it shows their rows. */
export function recordItems(rows: readonly RecordRow[], state: string | null): RecordItem[] {
  const out: RecordItem[] = [];
  for (const r of rows) {
    const last = out[out.length - 1];
    if (!isQuiet(r)) { out.push({ kind: 'day', row: r }); continue; }
    if (last?.kind === 'quiet') { last.rows.push(r); last.from = r.date; } else out.push({ kind: 'quiet', from: r.date, to: r.date, line: '', rows: [r] });
  }
  for (const i of out) if (i.kind === 'quiet') i.line = (state ? ROW_COPY.quiet.replace('{State}', state) : ROW_COPY.quietMany).replace('{days}', daySpan(i.from, i.to));
  return out;
}

/** Several boards in view: the day's boards that matched. None did: one row, the first board's, so a day with a match is never also called quiet. */
export const dayRows = (all: readonly RecordRow[]): RecordRow[] => { const lit = all.filter(r => r.tiles?.some(t => t.type)); return lit.length ? lit : all.slice(0, 1); };
