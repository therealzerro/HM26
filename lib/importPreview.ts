/**
 * OPS-15 D1: the results import PREVIEW. Pure: the same parser (lib/parseLedger) and the same typo guard (lib/resultGuard)
 * the app's import uses, over the operator's paste, for one draw (date + Midday or Evening). It writes nothing.
 * Shared by the console's IMPORT tab and `npm run import:proof` (which compares it with what the app's import wrote).
 */
import { parseRawLedgerData, type ParsedLedgerRow } from './parseLedger';
import { guardResults, keyOnly, type HoldReason, type ResultRow } from './resultGuard';
import { missingStates } from './importIncrement';

export interface PreviewDraw { date: string; session: 'midday' | 'evening' }
export interface ImportPreview {
  draw: PreviewDraw;
  /** Rows of the chosen draw that an import would store (new) or finds already stored (repeat). */
  keep: ParsedLedgerRow[];
  byState: { state: string; rows: number; new: number; repeat: number }[];
  newRows: number; repeatRows: number;
  /** Lines the parser dropped, with its reason. */
  dropped: string[];
  /** Parsed rows for another date or part of the day: left out of this import. */
  otherDraw: { date: string; session: string; rows: number }[];
  /** Rows the typo guard would hold (not stored), with its reason. */
  held: { state: string; digits: string; reason: HoldReason; detail: string }[];
  /** Kept rows that look wrong (the parser's warnings). */
  warnings: string[];
  /** Maryland and any other page-only state: never stored in the results the engine reads. */
  pageOnly: { state: string; rows: number }[];
  /** The page-only rows themselves (what an import sends to their own table). */
  pageRows: ParsedLedgerRow[];
  guardOn: boolean;
  /** Streams with a draw in this part of the day (on this weekday) and no row kept for it. */
  missing: string[];
}

const count = <T,>(xs: T[], key: (x: T) => string) => { const m = new Map<string, number>(); for (const x of xs) m.set(key(x), (m.get(key(x)) ?? 0) + 1); return m; };

export function previewImport(text: string, draw: PreviewDraw, stored: ResultRow[], guardOn: boolean, todayET: string): ImportPreview {
  const p = parseRawLedgerData(text);
  const mine = p.rows.filter(r => r.date_et === draw.date && r.session === draw.session);
  const other = p.rows.filter(r => !(r.date_et === draw.date && r.session === draw.session));
  // IMPORT-INC-1: with the typo guard off the key rule still holds (a repeat is already in, a different value is held).
  const g = guardOn ? guardResults(mine, stored, todayET) : keyOnly(mine, stored);
  const keep = [...g.accepted, ...g.repeats];
  const nw = count(g.accepted, r => r.jurisdiction), rp = count(g.repeats, r => r.jurisdiction);
  const states = [...new Set(keep.map(r => r.jurisdiction))].sort();
  return {
    draw, keep,
    byState: states.map(s => ({ state: s, rows: (nw.get(s) ?? 0) + (rp.get(s) ?? 0), new: nw.get(s) ?? 0, repeat: rp.get(s) ?? 0 })),
    newRows: g.accepted.length, repeatRows: g.repeats.length,
    dropped: p.skipped,
    otherDraw: [...count(other, r => `${r.date_et}|${r.session}`)].map(([k, n]) => ({ date: k.split('|')[0], session: k.split('|')[1], rows: n })).sort((a, b) => (a.date + a.session).localeCompare(b.date + b.session)),
    held: g.held.map(h => ({ state: h.row.jurisdiction, digits: h.row.result_digits, reason: h.reason, detail: h.detail })),
    warnings: p.warnings,
    pageOnly: [...count(p.pageOnly.filter(r => r.date_et === draw.date && r.session === draw.session), r => r.jurisdiction)].map(([state, rows]) => ({ state, rows })),
    pageRows: p.pageOnly.filter(r => r.date_et === draw.date && r.session === draw.session),
    guardOn,
    // IMPORT-INC-1: missing after this paste = no row stored before AND none in this paste (was: this paste only).
    missing: missingStates(draw.date, draw.session, [...stored, ...keep]),
  };
}

/** One line per row, sorted: what the proof compares and hashes. Never printed. */
export const rowKey = (r: { jurisdiction: string; game: string; date_et: string; session: string; result_digits: string }) =>
  [r.jurisdiction, r.game, r.date_et, r.session, r.result_digits].join('|');
export async function rowsHash(rows: Parameters<typeof rowKey>[0][]): Promise<string> {
  const body = new TextEncoder().encode(rows.map(rowKey).sort().join('\n'));
  const d = await globalThis.crypto.subtle.digest('SHA-256', body);
  return Array.from(new Uint8Array(d), b => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

/**
 * OPS-15 D3: what correcting one stored result would do to the day's stored grades. The same rule as the app's
 * Results desk (lib/heldResults.previewCorrection; a test holds them equal), as a pure function over rows already read.
 */
export type Grade = 'none' | 'box' | 'straight';
export interface DayRow { id: string; jurisdiction: string; session: string; result_digits: string }
export interface BoardRow { scope: string; rank: number | null; posted_order: string | null; hit_box: boolean | null; hit_straight: boolean | null }
export interface Touch { scope: string; rank: number | null; posted_order: string | null; stored: Grade; after: Grade }
const setOf = (d: string) => `{${d.split('').sort().join(',')}}`;
export function gradeAgainst(posted: string, scope: string, results: { session: string; result_digits: string }[]): Grade {
  const mine = results.filter(r => scope === 'allday' || r.session === scope);
  if (mine.some(r => r.result_digits === posted)) return 'straight';
  return mine.some(r => setOf(r.result_digits) === setOf(posted)) ? 'box' : 'none';
}
export function correctionTouches(row: DayRow, newDigits: string, day: DayRow[], boards: BoardRow[]): { touched: Touch[]; gradeChanges: boolean } {
  const after = day.map(r => (r.id === row.id ? { ...r, result_digits: newDigits } : r));
  const touched: Touch[] = [];
  for (const a of boards) {
    if (!a.posted_order || !(a.scope === 'allday' || a.scope === row.session)) continue;
    const stored: Grade = a.hit_straight ? 'straight' : a.hit_box ? 'box' : 'none';
    const next = gradeAgainst(a.posted_order, a.scope, after);
    const hangsOnRow = setOf(a.posted_order) === setOf(row.result_digits) || setOf(a.posted_order) === setOf(newDigits);
    if (hangsOnRow || stored !== next && gradeAgainst(a.posted_order, a.scope, day) !== next) touched.push({ scope: a.scope, rank: a.rank, posted_order: a.posted_order, stored, after: next });
  }
  return { touched, gradeChanges: touched.some(t => t.stored !== t.after) };
}
