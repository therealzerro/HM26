/**
 * M5-R (Ledger 2026-12-15 7:39 PM, part C) — the web app's Results tab, the parts that are plain arithmetic.
 * Describe, never rank: nothing here orders numbers by a count, and nothing here adds digits up.
 * Every function works on rows the screen already holds (T3: no extra read).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STREAMS, allDraws, drawName, type Stream } from '@/site/streams';
import { LADDER } from '@/constants/ladder';
import { maxFor } from '@/lib/resultGuard';
import { stripOrder } from '@/lib/memberMatch';
import type { MatchRow, ResultRow } from '@/lib/memberData';

type Part = 'midday' | 'evening';
const CANADA = new Set(['ON', 'QC', 'W.Canada']);

/** R1e: every covered state by full name, A to Z. A shared draw lists each member and opens the shared stream. */
export interface StateLink { name: string; code: string; slug: string; country: 'us' | 'ca' }
export function stateLinks(): StateLink[] {
  const out: StateLink[] = [];
  for (const s of STREAMS) for (const name of s.covers ?? [s.code === 'DC' ? 'Washington, D.C.' : s.name]) out.push({ name, code: s.code, slug: s.slug, country: CANADA.has(s.code) ? 'ca' : 'us' });
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
export const streamBySlug = (slug: string | undefined): Stream | undefined => STREAMS.find(s => s.slug === slug);
export const stateTitle = (s: Stream) => (s.code === 'DC' ? 'Washington, D.C.' : s.name);

/** The three digits low to high: the key two numbers share when they hold the same digits in any order. */
export const digitsKey = (digits: string): string => digits.split('').sort().join('');
/** T2: as drawn, or sorted low to high. Display only. */
export const shown = (digits: string, sorted: boolean, dashes = false): string => (sorted ? digitsKey(digits) : digits).split('').join(dashes ? '-' : '');
/** T1: is this number the traced one, in any order? */
export const traced = (digits: string, trace: string | null): boolean => !!trace && digitsKey(digits) === digitsKey(trace);
export const traceCount = (rows: readonly Pick<ResultRow, 'result_digits'>[], trace: string): number => rows.filter(r => traced(r.result_digits, trace)).length;

/** R5.4: what a cell's number is, for the highlight chips. */
export type Chip = 'doubles' | 'triples' | 'multi';
export const isDouble = (d: string) => new Set(d.split('')).size === 2;
export const isTriple = (d: string) => new Set(d.split('')).size === 1;
/** Keys drawn in more than one cell (a cell is one stream's column of the day), same digits in any order. */
export function multiKeys(rows: readonly ResultRow[]): Set<string> {
  const cells = new Map<string, Set<string>>();
  for (const r of rows) { const k = digitsKey(r.result_digits); (cells.get(k) ?? cells.set(k, new Set()).get(k)!).add(`${r.jurisdiction}|${r.session}`); }
  return new Set([...cells].filter(([, c]) => c.size > 1).map(([k]) => k));
}
export function chipCounts(rows: readonly ResultRow[]): Record<Chip, number> {
  const multi = multiKeys(rows);
  return { doubles: rows.filter(r => isDouble(r.result_digits)).length, triples: rows.filter(r => isTriple(r.result_digits)).length, multi: rows.filter(r => multi.has(digitsKey(r.result_digits))).length };
}
export const fitsChip = (digits: string, on: readonly Chip[], multi: Set<string>): boolean =>
  (on.includes('doubles') && isDouble(digits)) || (on.includes('triples') && isTriple(digits)) || (on.includes('multi') && multi.has(digitsKey(digits)));

/**
 * The draw names of one part of the day. A stream that holds two draws in a part (TX, GA, DC, TN) gets both names:
 * a stored result does not say which of the two it was, so the names label the group, never one number.
 * Mapping (reported to Ledger): TX midday = Morning, Day; evening = Evening, Night. GA midday = Midday; evening = Evening, Night.
 * DC midday = Day; evening = Evening, Night. TN midday = Morning, Midday; evening = Evening.
 */
export function partNames(s: Stream, part: Part): string[] {
  const all = allDraws(s);
  if (all.length <= 2) return [drawName(s, part)];
  const first = maxFor(s.code, 'midday');
  return part === 'midday' ? all.slice(0, first) : all.slice(first);
}
export const partLabel = (s: Stream, part: Part): string => partNames(s, part).join(' · ');

/** R2: a state's draws of one date, as blocks in the day's order. A part with no row yet is a block with no number. */
export interface DrawBlock { part: Part; label: string; numbers: string[] }
export function drawBlocks(s: Stream, rows: readonly ResultRow[], date: string): DrawBlock[] {
  return s.sessions.map(part => ({ part, label: partLabel(s, part), numbers: rows.filter(r => r.date_et === date && r.session === part).map(r => r.result_digits) }));
}
/** The latest date a stream has a row for, in the rows held. */
export const latestDate = (rows: readonly ResultRow[]): string | null => rows.reduce<string | null>((m, r) => (m && m >= r.date_et ? m : r.date_et), null);

/** R2 "Last 7 days": one line per part of the day, oldest to newest. */
export function lastSeven(s: Stream, rows: readonly ResultRow[], today: string): { part: Part; label: string; days: { date: string; numbers: string[] }[] }[] {
  const days = [6, 5, 4, 3, 2, 1, 0].map(i => new Date(Date.parse(today + 'T00:00:00Z') - i * 86_400_000).toISOString().slice(0, 10));
  return s.sessions.map(part => ({ part, label: partLabel(s, part), days: days.map(date => ({ date, numbers: rows.filter(r => r.date_et === date && r.session === part).map(r => r.result_digits) })) }));
}

/** Every board match of one drawn number, exact order first. (The server decides which matches a member is sent.) */
export const matchesOf = (matches: readonly MatchRow[], code: string, date: string, part: Part, digits: string): MatchRow[] =>
  stripOrder(matches.filter(m => m.jurisdiction === code && m.slate_date === date && m.session === part && m.result_digits === digits));
/** The one that colours the number: an exact-order match is never hidden behind another board's any-order match. */
export const matchOf = (matches: readonly MatchRow[], code: string, date: string, part: Part, digits: string): MatchRow | undefined => matchesOf(matches, code, date, part, digits)[0];
/** M5-R2 4c: the "Matches" chip. How many of the day's drawn numbers hold a match, and the rows left when it is on. */
export const matchedCount = (rows: readonly ResultRow[], matches: readonly MatchRow[]): number => rows.filter(r => matchOf(matches, r.jurisdiction, r.date_et, r.session, r.result_digits)).length;
export const onlyMatched = (table: readonly TableRow[], matches: readonly MatchRow[], date: string): TableRow[] =>
  table.filter(r => (['midday', 'evening'] as const).some(p => r.cells[p].numbers.some(n => matchOf(matches, r.stream.code, date, p, n))));

// ── Months (R3, R4) ───────────────────────────────────────────────────────────
export const monthOf = (date: string) => date.slice(0, 7);
export const monthStart = (ym: string) => `${ym}-01`;
export const monthEnd = (ym: string) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
export const prevMonth = (ym: string) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7); };
export const nextMonth = (ym: string) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7); };
export const monthLabel = (ym: string) => new Date(ym + '-15T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });
export const validMonth = (raw: string | undefined, fallback: string) => (raw && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? raw : fallback);
/** Weekday first: "Monday, December 14, 2026". */
export const longDate = (date: string) => new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
/** R4: the month as weeks, Sunday to Saturday; null = a cell outside the month. */
export function monthWeeks(ym: string): (string | null)[][] {
  const first = new Date(ym + '-01T12:00:00Z'); const last = Number(monthEnd(ym).slice(8));
  const cells: (string | null)[] = Array(first.getUTCDay()).fill(null);
  for (let d = 1; d <= last; d++) cells.push(`${ym}-${String(d).padStart(2, '0')}`);
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}
/** Free opens the last 45 days (today and the 44 before it; constants/ladder.ts, CTA-2 item 2); Pro every day since the record began. */
export const freeFloor = (today: string) => new Date(Date.parse(today + 'T00:00:00Z') - (LADDER.searchDays - 1) * 86_400_000).toISOString().slice(0, 10);
export const openFrom = (pro: boolean, today: string, recordFrom: string) => (pro ? recordFrom : freeFloor(today) > recordFrom ? freeFloor(today) : recordFrom);

// ── R5: the all-states table ──────────────────────────────────────────────────
export interface TableRow { stream: Stream; name: string; mine: boolean; cells: Record<Part, { has: boolean; label: string; numbers: string[] }> }
export function allStatesTable(rows: readonly ResultRow[], o: { us: boolean; canada: boolean; mine: readonly string[] }): TableRow[] {
  const list = STREAMS.filter(s => (CANADA.has(s.code) ? o.canada : o.us)).slice().sort((a, b) => stateTitle(a).localeCompare(stateTitle(b)));
  const row = (s: Stream, mine: boolean): TableRow => ({
    stream: s, name: stateTitle(s), mine,
    cells: { midday: cell(s, 'midday', rows), evening: cell(s, 'evening', rows) },
  });
  const mine = o.mine.map(c => STREAMS.find(s => s.code === c)).filter((s): s is Stream => !!s);   // the member's own states stand first, in their own order
  return [...mine.map(s => row(s, true)), ...list.map(s => row(s, false))];
}
const cell = (s: Stream, part: Part, rows: readonly ResultRow[]) => ({
  has: s.sessions.includes(part), label: allDraws(s).length > 2 || maxFor(s.code, part) > 1 ? partLabel(s, part) : '',
  numbers: rows.filter(r => r.jurisdiction === s.code && r.session === part).map(r => r.result_digits),
});
/** R5.7: how many of the day's draws are in. A stream that holds two draws in a part counts two; Sunday rules are not applied here. */
export function progress(table: readonly TableRow[]): { n: number; m: number } {
  let n = 0, m = 0;
  for (const r of table) { if (r.mine) continue; for (const p of ['midday', 'evening'] as const) if (r.cells[p].has) { m += maxFor(r.stream.code, p); n += Math.min(r.cells[p].numbers.length, maxFor(r.stream.code, p)); } }
  return { n, m };
}

// ── Kept on the device ────────────────────────────────────────────────────────
export interface ResultsPrefs { sorted: boolean; us: boolean; canada: boolean; dashes: boolean; compact: boolean }
export const DEFAULT_PREFS: ResultsPrefs = { sorted: false, us: true, canada: true, dashes: true, compact: false };
const PREFS = 'hm:results-prefs', RECENT = 'hm:results-recent';
export function parsePrefs(raw: string | null): ResultsPrefs {
  try { const v = JSON.parse(raw ?? '{}') as Partial<ResultsPrefs>; return { ...DEFAULT_PREFS, ...Object.fromEntries(Object.entries(v).filter(([k, x]) => k in DEFAULT_PREFS && typeof x === 'boolean')) }; } catch { return DEFAULT_PREFS; }
}
export async function loadPrefs(): Promise<ResultsPrefs> { try { return parsePrefs(await AsyncStorage.getItem(PREFS)); } catch { return DEFAULT_PREFS; } }
export async function savePrefs(p: ResultsPrefs): Promise<void> { try { await AsyncStorage.setItem(PREFS, JSON.stringify(p)); } catch { /* storage closed */ } }
/** R1d: the last three states opened on this device, newest first. */
export const pushRecent = (list: readonly string[], code: string): string[] => [code, ...list.filter(x => x !== code)].slice(0, 3);
export function parseRecent(raw: string | null): string[] { try { const v = JSON.parse(raw ?? '[]'); return Array.isArray(v) ? v.filter(x => STREAMS.some(s => s.code === x)).slice(0, 3) : []; } catch { return []; } }
export async function loadRecent(): Promise<string[]> { try { return parseRecent(await AsyncStorage.getItem(RECENT)); } catch { return []; } }
export async function noteRecent(code: string): Promise<void> { try { await AsyncStorage.setItem(RECENT, JSON.stringify(pushRecent(await loadRecent(), code))); } catch { /* storage closed */ } }
