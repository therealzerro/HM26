/**
 * The phone app's copy of the member read rules (supabase/migrations/…_m5r2_covered_matches_and_record_counts.sql), as plain
 * functions over the rows of adaptive_tracking and histories. Same rules, so the phone app and the web app show one record:
 *  - a board is a date and scope with exactly six places, each with one posted order;
 *  - a match is a result of that date with the same three digits; exact order = straight, else box; worked out from the
 *    result itself, never from a stored flag (BUG-162);
 *  - a board set after a draw it covers is told by the server (board_after_draw, the one rule). It counts like any
 *    other; only a `no_marks` board gives no match;
 *  - a board opens to each tier on the one clock (constants/openTimes.ts); before that only its scores and the type of its matches.
 */
import { STREAMS } from '@/site/streams';
import { PRO_BY_MINUTES } from '../constants/openTimes';
import { addDays, easternClock, openToMember } from './memberClock';
import { triplesOf, type Triple } from './memberTriple';
import type { BoardRow, BoardTime, CoveredScore, MatchRow, ResultRow, Scope } from './memberData';

export const RECORD_FROM = '2026-04-09';
export const FREE_DAYS = 45;
export interface TrackRow {
  slate_date: string; scope: string; rank: number; posted_order: string | null; combo_set: string; created_at: string;
  energy_score?: number | null; signal_box?: number | null; signal_pburst?: number | null; signal_co?: number | null; signal_burst?: number | null;
}
/** A row of the server's board_after_draw. */
export interface LateBoard { slate_date: string; scope: string; board_set_at: string; after_draw: boolean; late_draws: string[]; no_marks: boolean }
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
const open = (b: { scope: Scope; slate_date: string }, pro: boolean, now: number) => openToMember(pro, b.scope, b.slate_date, now);
export const openBoards = (rows: readonly TrackRow[], pro: boolean, now: number): BoardRow[] => wholeBoards(rows).filter(b => open(b, pro, now));

/** The server's member_covered_scores: today's closed boards, the six scores and nothing else. */
export const coveredScores = (rows: readonly TrackRow[], pro: boolean, today: string, now: number): CoveredScore[] =>
  wholeBoards(rows).filter(b => b.slate_date === today && !open(b, pro, now)).map(b => ({ slate_date: b.slate_date, scope: b.scope, rank: b.rank, energy_score: b.energy_score ?? null })).sort((x, y) => x.rank - y.rank);

/** The server's member_triple, worked out here: Free gets how many, and only once the All-Day board is open to Free. Never a number or a place. */
export function tripleAnswer(rows: readonly TrackRow[], pro: boolean, today: string, now: number): { n: number | null; rows?: Triple[] } {
  if (!(pro ? (['allday', 'midday', 'evening'] as const) : (['allday'] as const)).every(s => openToMember(pro, s, today, now))) return { n: null };
  const t = triplesOf(today, wholeBoards(rows));
  return pro ? { n: t.length, rows: t } : { n: t.length };
}

const key3 = (d: string) => d.split('').sort().join('');
export function matchesFrom(rows: readonly TrackRow[], draws: readonly DrawRow[], pro: boolean, now: number, late: readonly LateBoard[] = []): MatchRow[] {
  const bare = new Set(late.filter(l => l.no_marks).map(l => `${l.slate_date}|${l.scope}`));
  const byDay = new Map<string, DrawRow[]>();
  for (const d of draws) if (shownDraw(d)) { const k = `${d.date_et}|${key3(d.result_digits)}`; byDay.set(k, [...(byDay.get(k) ?? []), d]); }
  const out = new Map<string, MatchRow>();
  for (const b of wholeBoards(rows)) for (const d of byDay.get(`${b.slate_date}|${key3(b.posted_order)}`) ?? []) {
    if ((b.scope !== 'allday' && b.scope !== d.session) || bare.has(`${b.slate_date}|${b.scope}`)) continue;
    const m: MatchRow = { slate_date: b.slate_date, scope: b.scope, rank: open(b, pro, now) ? b.rank : null, posted_order: b.posted_order, jurisdiction: d.jurisdiction, session: d.session, result_digits: d.result_digits,
      match_type: d.result_digits === b.posted_order ? 'straight' : 'box' };
    out.set(JSON.stringify(m), m);
  }
  return [...out.values()];
}

/** Boards stored after 8:30 AM Eastern on their date, with the time they were and the rule's answer for each. */
export function boardTimes(rows: readonly TrackRow[], late?: readonly LateBoard[]): BoardTime[] {
  // No list = the rule gave no answer: after_draw stays unsaid, and lib/memberMatch.ts then claims nothing of that board.
  const after = new Map((late ?? []).map(l => [`${l.slate_date}|${l.scope}`, l]));
  return wholeBoards(rows).filter(b => b.rank === 1).flatMap(b => {
    const at = easternClock(Date.parse(b.board_set_at));
    if (at.date < b.slate_date || (at.date === b.slate_date && at.minutes <= PRO_BY_MINUTES)) return [];
    return [{ slate_date: b.slate_date, scope: b.scope, board_set_at: b.board_set_at,
      ...(late ? { after_draw: !!after.get(`${b.slate_date}|${b.scope}`)?.after_draw, late_draws: after.get(`${b.slate_date}|${b.scope}`)?.late_draws ?? [], no_marks: !!after.get(`${b.slate_date}|${b.scope}`)?.no_marks } : {}) }];
  });
}
