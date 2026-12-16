/**
 * The phone app's copy of the member read rules (supabase/migrations/…_m5r2_covered_matches_and_record_counts.sql), as plain
 * functions over the rows of adaptive_tracking and histories. Same rules, so the phone app and the web app show one record:
 *  - a board is a date and scope with exactly six places, each with one posted order;
 *  - a match is a result of that date with the same three digits; exact order = straight, else box; worked out from the
 *    result itself, never from a stored flag (BUG-162);
 *  - a late board counts (operator, 2026-12-16) and its set time is told;
 *  - Free meets a board at its release time; before that only its matched numbers, without their place.
 */
import { STREAMS } from '@/site/streams';
import { addDays, easternClock, freeReleased, type BoardRow, type BoardTime, type MatchRow, type ResultRow, type Scope } from './memberData';

export const RECORD_FROM = '2026-04-09';
export const FREE_DAYS = 45;
export interface TrackRow {
  slate_date: string; scope: string; rank: number; posted_order: string | null; combo_set: string; created_at: string;
  energy_score?: number | null; signal_box?: number | null; signal_pburst?: number | null; signal_co?: number | null; signal_burst?: number | null;
}
export interface DrawRow extends ResultRow { created_at: string }

export const historyFrom = (pro: boolean, today: string): string => { const f = addDays(today, -FREE_DAYS); return pro || f < RECORD_FROM ? RECORD_FROM : f; };
const isScope = (s: string): s is Scope => s === 'allday' || s === 'midday' || s === 'evening';
const held = new Set(STREAMS.flatMap(s => s.sessions.map(x => `${s.code}|${x}`)));
export const shownDraw = (r: { jurisdiction: string | null; session: string }): boolean => held.has(`${r.jurisdiction}|${r.session}`);

/** Every whole board in the rows, whoever asks. */
export function wholeBoards(rows: readonly TrackRow[]): BoardRow[] {
  const picks = new Map<string, TrackRow>();
  for (const r of rows) {
    if (!r.posted_order || !isScope(r.scope)) continue;
    const k = `${r.slate_date}|${r.scope}|${r.rank}|${r.posted_order}`, was = picks.get(k);
    if (!was) picks.set(k, { ...r }); else if (Date.parse(r.created_at) < Date.parse(was.created_at)) was.created_at = r.created_at;
  }
  const boards = new Map<string, TrackRow[]>();
  for (const p of picks.values()) { const k = `${p.slate_date}|${p.scope}`; boards.set(k, [...(boards.get(k) ?? []), p]); }
  const out: BoardRow[] = [];
  for (const b of boards.values()) {
    if (b.length !== 6 || [...b].map(p => p.rank).sort().join('') !== '123456') continue;
    const set = b.map(p => p.created_at).sort((x, y) => Date.parse(x) - Date.parse(y))[0];
    for (const p of b) out.push({ slate_date: p.slate_date, scope: p.scope as Scope, rank: p.rank, posted_order: p.posted_order!, combo_set: p.combo_set, board_set_at: set,
      energy_score: p.energy_score, signal_box: p.signal_box, signal_pburst: p.signal_pburst, signal_co: p.signal_co, signal_burst: p.signal_burst });
  }
  return out;
}
const open = (b: { scope: Scope; slate_date: string }, pro: boolean, now: number) => pro || freeReleased(b.scope, b.slate_date, now);
export const openBoards = (rows: readonly TrackRow[], pro: boolean, now: number): BoardRow[] => wholeBoards(rows).filter(b => open(b, pro, now));

const key3 = (d: string) => d.split('').sort().join('');
export function matchesFrom(rows: readonly TrackRow[], draws: readonly DrawRow[], pro: boolean, now: number): MatchRow[] {
  const byDay = new Map<string, DrawRow[]>();
  for (const d of draws) if (shownDraw(d)) { const k = `${d.date_et}|${key3(d.result_digits)}`; byDay.set(k, [...(byDay.get(k) ?? []), d]); }
  const out = new Map<string, MatchRow>();
  for (const b of wholeBoards(rows)) for (const d of byDay.get(`${b.slate_date}|${key3(b.posted_order)}`) ?? []) {
    if (b.scope !== 'allday' && b.scope !== d.session) continue;
    const m: MatchRow = { slate_date: b.slate_date, scope: b.scope, rank: open(b, pro, now) ? b.rank : null, posted_order: b.posted_order, jurisdiction: d.jurisdiction, session: d.session, result_digits: d.result_digits,
      match_type: d.result_digits === b.posted_order ? 'straight' : 'box' };
    out.set(JSON.stringify(m), m);
  }
  return [...out.values()];
}

/** Boards not stored by 8:30 AM Eastern on their date, with the time they were. */
export function boardTimes(rows: readonly TrackRow[], draws: readonly DrawRow[]): BoardTime[] {
  const first = new Map<string, number>();
  for (const d of draws) for (const s of ['allday', d.session]) { const k = `${d.date_et}|${s}`, t = Date.parse(d.created_at); if (t < (first.get(k) ?? Infinity)) first.set(k, t); }
  return wholeBoards(rows).filter(b => b.rank === 1).flatMap(b => {
    const at = easternClock(Date.parse(b.board_set_at));
    if (at.date < b.slate_date || (at.date === b.slate_date && at.minutes <= 8 * 60 + 30)) return [];
    return [{ slate_date: b.slate_date, scope: b.scope, board_set_at: b.board_set_at, after_results: (first.get(`${b.slate_date}|${b.scope}`) ?? Infinity) < Date.parse(b.board_set_at) }];
  });
}
