/**
 * MKT-108 M5 stage 3 — what the member web app reads, through the server's
 * member_* functions only (migration mkt108_m5a_member_read_functions).
 * The server applies the release clock, the 45-day / full-record window and the
 * late-board rule; nothing here can widen what a member is served.
 *
 * The helpers below the fetchers are pure and only describe what came back.
 */
import { coverMatches } from '@/lib/coveredMatch';
import { CLOSED_ADDRESS, clearSession, defaultDeps, markEnded, type Deps, type MemberSession } from './memberAuth';
import { localSource } from './memberSource';
import { opensAt } from '../constants/openTimes';
import { SCOPES, addDays, easternClock, freeReleased } from './memberClock';
import { setProWeek, type ProWeek } from './proWeek';
export { addDays, easternClock, freeReleased };

export type Scope = 'allday' | 'midday' | 'evening';
export { SCOPES };
export interface BoardRow { slate_date: string; scope: Scope; rank: number; posted_order: string; combo_set: string; board_set_at: string;
  /** Stored with the board: the score and the four readings (signal_burst is the draw-gap reading). */
  energy_score?: number | null; signal_box?: number | null; signal_pburst?: number | null; signal_co?: number | null; signal_burst?: number | null }
/**
 * One match. `rank` is null when the board is still covered for this member (M5-R2 3b): the server then sends the matched
 * number, the draw and the board's name, and nothing else of that board, not even the number's place on it.
 */
export interface MatchRow { slate_date: string; scope: Scope; rank: number | null; posted_order: string; jurisdiction: string; session: 'midday' | 'evening'; result_digits: string; match_type: 'straight' | 'box' }
/** What the server says about one of today's boards, whether or not this member may see it yet. */
export type BoardToday = 'written' | 'open' | 'closed';
export interface MemberAccess {
  pro: boolean; history_from: string; signal_checks_left: number | null; today_et: string;
  /** First date with a draw result on record: Results is open in full to every member (rulings item 19). */
  results_from?: string;
  /**
   * Today's boards: 'written' = a board is stored; 'open' = none yet and one can still be posted;
   * 'closed' = none, and a result of that part of today is already stored, so none can be posted.
   * Free is told about the All-Day board only. Absent until migration m5f is applied.
   */
  boards_today?: Partial<Record<Scope, BoardToday>>;
  /** PRO-WEEK-1: { until } while the member's Pro week runs, { ended } after it; null otherwise. Absent until its migration. */
  pro_week?: ProWeek | null;
}

export class MemberDataError extends Error { constructor(public status: number, /** the server's one word, when it sent one */ public why: string = '') { super(`member data ${status}`); } }

async function rpc<T>(s: MemberSession, fn: string, args: Record<string, unknown>, d: Deps): Promise<T> {
  const local = localSource(); if (local) return (await local.answer(fn, args)) as T;   // the phone app
  const res = await d.fetch(`${d.url}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: d.anonKey, Authorization: `Bearer ${s.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
  });
  if (!res.ok) throw new MemberDataError(res.status, String(((await res.json().catch(() => null)) as { message?: unknown } | null)?.message ?? ''));
  return (await res.json()) as T;
}
export const memberRpc = <T>(s: MemberSession, fn: string, args: Record<string, unknown>, d: Deps = defaultDeps()): Promise<T> => rpc<T>(s, fn, args, d);   // lib/ladder.ts, lib/memberTracked.ts
export const getAccess = (s: MemberSession, d: Deps = defaultDeps()) => rpc<MemberAccess | null>(s, 'member_access', {}, d)
  .then(a => { setProWeek(a?.pro_week); return a; }, (e: unknown) => leaveIfEnded(e, d));
/**
 * CONSOLE-2: the operator signed this member out everywhere, or blocked or deleted the account. Only the server's own two words count
 * (member_seen): any other 401 or 403 keeps the session, so a passing fault never costs a member a new email.
 */
async function leaveIfEnded(e: unknown, d: Deps): Promise<never> {
  const why = e instanceof MemberDataError ? e.why : '';
  if (why !== 'signed_out' && why !== 'account_closed') throw e;
  await clearSession(d); if (why === 'signed_out') await markEnded(d);
  if (typeof window === 'undefined' || !window.location) throw e;
  window.location.replace(why === 'account_closed' ? CLOSED_ADDRESS : '/sign-in?mode=signin');
  return new Promise<never>(() => {});   // the page is leaving: nothing more is drawn on this one
}
/**
 * OPS-12 — the operator's Free / Pro preview. The SERVER decides who is an operator (a stored list of
 * account ids) and what that account is served; a member gets { operator: false } and a refused switch.
 * Nothing here unlocks anything: every screen still asks member_access.
 */
export interface OperatorPreview { operator: boolean; pro?: boolean; /** The operator console's address. Only the operator's own answer carries it; null until it is stored. */ console?: string | null }
/** Only an https address is ever opened. */
export const consoleUrl = (o: OperatorPreview | null): string | null => (o?.operator === true && typeof o.console === 'string' && /^https:\/\/[a-z0-9.-]+\/?$/i.test(o.console) ? o.console : null);
export const getOperatorPreview = (s: MemberSession, d: Deps = defaultDeps()) => rpc<OperatorPreview>(s, 'operator_preview_state', {}, d);
export const setOperatorPreview = (s: MemberSession, pro: boolean, d: Deps = defaultDeps()) => rpc<OperatorPreview>(s, 'operator_preview_set', { p_pro: pro }, d);
export const getBoards = (s: MemberSession, from: string, to: string, d: Deps = defaultDeps()) => rpc<BoardRow[]>(s, 'member_boards', { p_from: from, p_to: to }, d);
export interface ResultRow { date_et: string; jurisdiction: string; game: string | null; session: 'midday' | 'evening'; result_digits: string; comboset_sorted: string }
export const getResults = (s: MemberSession, from: string, to: string, stream: string | null = null, d: Deps = defaultDeps()) => rpc<ResultRow[]>(s, 'member_results', { p_from: from, p_to: to, p_stream: stream }, d);
/** Every screen's matches. A board still covered for this member gives the type of each match and nothing else (lib/coveredMatch.ts). */
export const getMatches = (s: MemberSession, from: string, to: string, d: Deps = defaultDeps()) => rpc<MatchRow[]>(s, 'member_matches', { p_from: from, p_to: to }, d).then(coverMatches);

/**
 * Boards stored after 8:30 AM Eastern on their own date, with the time they were and the rule's answer (ONTIME-1). They count like any other board
 * (Ledger 2026-12-16, 10:35 AM). Read only so that no line says "before the draws" of a board that was late for one.
 */
export interface BoardTime { slate_date: string; scope: Scope; board_set_at: string;
  /** Set after every draw it covers. */ after_draw?: boolean;
  /** The draws it came after, as stream|session. */ late_draws?: string[] | null;
  /** Could have read its own result (1c): the server sends none of its matches. */ no_marks?: boolean }
export const getBoardTimes = (s: MemberSession, d: Deps = defaultDeps()) => rpc<BoardTime[]>(s, 'member_board_times', {}, d);

/** Today's Triple Board Signal. Free: { n }, and n is null until the All-Day board is open to Free. Pro also gets the rows. */
export const getTriple = (s: MemberSession, d: Deps = defaultDeps()) => rpc<unknown>(s, 'member_triple', {}, d);
/** OPEN-TIMES-1: the six ZK6 scores of each of today's boards that is still closed to this member, in tile order. The server sends no digit with them. */
export interface CoveredScore { slate_date: string; scope: Scope; rank: number; energy_score: number | null }
export const getCoveredScores = (s: MemberSession, d: Deps = defaultDeps()) => rpc<CoveredScore[]>(s, 'member_covered_scores', {}, d);
/** Days with a triple, of days with three whole boards, through yesterday. The same public count for everyone. */
export const getTripleDays = (s: MemberSession, d: Deps = defaultDeps()) => rpc<unknown>(s, 'triple_board_days', {}, d);

/** LAUNCH-1 4d: counts over every posted board since April 9, 2026, through the last day whose draws are surely in. The same answer for Free and Pro. */
export interface RecordCounts { from: string; through: string; boards: number; straight: number; any_order: number; no_match: number }
/** LAUNCH-1 7b: the one "Where to play" link, only while the operator has it on. Null when off or not set up (the screen then shows the lottery's own link only). */
export const getWherePlay = (s: MemberSession, d: Deps = defaultDeps()) => rpc<unknown>(s, 'member_where_to_play', {}, d);
export const getRecordCounts = (s: MemberSession, d: Deps = defaultDeps()) => rpc<RecordCounts | null>(s, 'member_record_counts', {}, d);

export interface SignalCheck {
  allowed: boolean; left: number | null; refused?: string; score?: number | null;
  readings?: { box: number; pburst: number; co: number; dgc: number } | null; on_boards?: Scope[];
  /** Draws of these three digits, any order, every stream, in the last 30 days (today included). Absent on an older server. */
  drawn_30?: number;
  latest?: { date: string; stream: string; session: 'midday' | 'evening'; digits: string } | null;
  /** Function D (2026-12-15): counts over the full member record. Pro only; null for Free; absent on an older server. */
  long?: {
    from: string; draws: number; drawn: number; since: number | null;
    last: { date: string; stream: string; session: 'midday' | 'evening'; digits: string } | null;
    pairs: { pair: string; drawn: number; last: string | null }[] | null;
  } | null;
}
export const signalCheck = (s: MemberSession, digits: string, d: Deps = defaultDeps()) => rpc<SignalCheck>(s, 'member_signal_check', { p_digits: digits }, d);

export interface Pattern {
  allowed: boolean; from?: string; to?: string; draws?: number; drawn?: number;
  orders?: { digits: string; n: number }[]; streams?: { stream: string; n: number; last: string }[];
  appearances?: { date: string; stream: string; session: 'midday' | 'evening'; digits: string }[];
  board_matches?: { date: string; scope: Scope; posted: string; stream: string; session: 'midday' | 'evening'; digits: string; type: 'straight' | 'box' }[];
}
export type PatternWindow = 30 | 90 | null;
export const getPattern = (s: MemberSession, digits: string, days: PatternWindow, d: Deps = defaultDeps()) => rpc<Pattern>(s, 'member_pattern', { p_digits: digits, p_days: days }, d);

/** Function C (2026-12-15): counts for every set and digit pair in one window. Pro only. Never-drawn patterns are absent. */
export interface FreqCount { k: string; n: number; last: string; gap: number }
export type FreqSession = 'midday' | 'evening' | null;
export type PairMode = 'any' | 'front' | 'split' | 'back';
export interface PatternFrequency {
  allowed: boolean; from?: string; to?: string; session?: FreqSession; draws?: number;
  sets?: FreqCount[]; any?: FreqCount[]; front?: FreqCount[]; split?: FreqCount[]; back?: FreqCount[];
}
export const getPatternFrequency = (s: MemberSession, days: PatternWindow, session: FreqSession, d: Deps = defaultDeps()) =>
  rpc<PatternFrequency>(s, 'member_pattern_frequency', { p_days: days, p_session: session }, d);

// ── pure ────────────────────────────────────────────────────────────────────
export type BoardState =
  | { kind: 'open'; picks: BoardRow[] }
  /** The board has not opened to this member's tier yet (Pro 8:30 AM, Free later: constants/openTimes.ts). No digit of it was served. */
  | { kind: 'covered' }
  /** Nothing to show: not written yet, or set too late to count as posted. */
  | { kind: 'none' };

/**
 * Which line stands in for a board of TODAY that is not on the screen (rulings item 1), so the
 * line is never untrue: 'before' = written and waiting for its Free release time; 'notYet' = not
 * written and still can be; 'noBoard' = none was posted (too late now, or written too late to count).
 * Without the server's word (older server) it falls back to the release clock alone.
 */
export function waitingLine(st: BoardState, today: BoardToday | undefined): 'before' | 'notYet' | 'noBoard' {
  if (st.kind === 'covered') return today === 'open' ? 'notYet' : today === 'closed' ? 'noBoard' : 'before';
  return today === 'open' ? 'notYet' : 'noBoard';
}

/** A device clock a little ahead of the server's, or the seconds the new read takes: for this long after the opening a board that is not in yet is still "opening", never "none". */
export const OPEN_GRACE_MS = 3 * 60_000;
/** What to draw for one of a day's boards, from the rows the server returned for that day. */
export function boardState(scope: Scope, boardDate: string, rows: readonly BoardRow[], pro: boolean, nowMs: number): BoardState {
  const picks = rows.filter(r => r.scope === scope && r.slate_date === boardDate).sort((a, b) => a.rank - b.rank);
  if (picks.length === 6) return { kind: 'open', picks };
  if (nowMs < opensAt(pro ? 'pro' : 'free', boardDate, scope) + OPEN_GRACE_MS) return { kind: 'covered' };
  return { kind: 'none' };
}

/** Matches of one day, newest board order: by board, then rank, then stream. */
export function sortMatches(rows: readonly MatchRow[]): MatchRow[] {
  const o = (s: Scope) => SCOPES.indexOf(s);
  return [...rows].sort((a, b) => o(a.scope) - o(b.scope) || (a.rank ?? 9) - (b.rank ?? 9) || a.jurisdiction.localeCompare(b.jurisdiction) || a.session.localeCompare(b.session));
}

// ── dates and the member's history window (display only: the server applies the window) ──
const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** A date the member may ask for: inside [history_from, today]. Anything else becomes today. */
export function clampDate(raw: string | null | undefined, from: string, today: string): string {
  if (!raw || !ISO.test(raw) || Number.isNaN(Date.parse(raw + 'T00:00:00Z'))) return today;
  return raw < from ? from : raw > today ? today : raw;
}
/** "Dec 14, 2026" for an Eastern calendar date. */
/** P1.8 (Ledger 2026-12-15 4:26 PM): the ONE short date on member screens, "Tue, Dec 15". The long one is fmtDay, "Dec 15, 2026". No 2026-12-15 form is shown. */
export const fmtShort = (date: string): string => new Date(date.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });
export const fmtDay = (date: string): string => new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
/** Rows grouped by their date, newest date first; order inside a date is kept. */
export function byDateDesc<T>(rows: readonly T[], dateOf: (r: T) => string): { date: string; rows: T[] }[] {
  const m = new Map<string, T[]>();
  for (const r of rows) { const d = dateOf(r); (m.get(d) ?? m.set(d, []).get(d)!).push(r); }
  return [...m.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([date, rs]) => ({ date, rows: rs }));
}

/**
 * The one match the home's "Yesterday" line names: the site's proof-line rule
 * (All-Day board only; exact order before any order, then posted place, stream, part of day).
 */
export function proofMatch(rows: readonly MatchRow[], day: string): MatchRow | null {
  const ms = rows.filter(r => r.slate_date === day && r.scope === 'allday').sort((a, b) =>
    (a.match_type === 'straight' ? 0 : 1) - (b.match_type === 'straight' ? 0 : 1) || (a.rank ?? 9) - (b.rank ?? 9) || a.jurisdiction.localeCompare(b.jurisdiction) || a.session.localeCompare(b.session));
  return ms[0] ?? null;
}
/** The newest result of each part of the day, from one stream's rows. */
export function latestByPart(rows: readonly ResultRow[]): Partial<Record<'midday' | 'evening', ResultRow>> {
  const out: Partial<Record<'midday' | 'evening', ResultRow>> = {};
  for (const r of rows) if (!out[r.session] || r.date_et > out[r.session]!.date_et) out[r.session] = r;
  return out;
}

/** Exactly three digits, or null. Anything else is never sent to the server. */
export const threeDigits = (raw: string): string | null => (/^[0-9]{3}$/.test(raw.trim()) ? raw.trim() : null);

export type FreqMult = 'singles' | 'doubles' | 'triples';
export type FreqSort = 'observed' | 'ratio' | 'gap';
export interface FreqRow { key: string; observed: number; expected: number; ratio: number; last: string | null; gap: number; mult?: FreqMult }
/**
 * The Frequency table, as the app builds it (lib/analytics/patternStats.ts), from the server's counts:
 * every set (220) or pair (55 unordered, or 100 ordered by position) gets a row, drawn or not.
 * "expected" is arithmetic on the count of draws: draws × the fixed chance of that shape (6, 3 or 1
 * in 1,000 for a set; 54 or 28 in 1,000 for a pair in any positions; 10 in 1,000 for a positional pair).
 * A pattern not drawn in the window has gap = every draw in the window, as in the app.
 */
export function frequencyRows(f: PatternFrequency, mode: 'sets' | PairMode, mult: 'all' | FreqMult, sort: FreqSort): FreqRow[] {
  const draws = f.draws ?? 0;
  const seen = new Map((f[mode] ?? []).map(r => [r.k, r]));
  const out: FreqRow[] = [];
  const push = (k: string, key: string, p: number, m?: FreqMult) => {
    const r = seen.get(k); const expected = draws * p; const observed = r?.n ?? 0;
    out.push({ key, observed, expected, ratio: expected > 0 ? observed / expected : 0, last: r?.last ?? null, gap: r ? r.gap : draws, mult: m });
  };
  if (mode === 'sets') {
    for (let a = 0; a <= 9; a++) for (let b = a; b <= 9; b++) for (let c = b; c <= 9; c++) {
      const m: FreqMult = a === c ? 'triples' : a === b || b === c ? 'doubles' : 'singles';
      if (mult !== 'all' && m !== mult) continue;
      push(`${a}${b}${c}`, `${a}${b}${c}`, m === 'singles' ? 0.006 : m === 'doubles' ? 0.003 : 0.001, m);
    }
  } else if (mode === 'any') {
    for (let a = 0; a <= 9; a++) for (let b = a; b <= 9; b++) push(`${a}${b}`, `${a}•${b}`, a === b ? 0.028 : 0.054);
  } else {
    for (let i = 0; i < 100; i++) push(`${Math.floor(i / 10)}${i % 10}`, `${Math.floor(i / 10)}•${i % 10}`, 0.01);
  }
  const by: Record<FreqSort, (x: FreqRow, y: FreqRow) => number> = { observed: (x, y) => y.observed - x.observed, ratio: (x, y) => y.ratio - x.ratio, gap: (x, y) => y.gap - x.gap };
  return out.sort((x, y) => by[sort](x, y) || x.key.localeCompare(y.key));
}
/** A stored reading as a whole number out of 100 (readings are stored 0..1). */
export const readingPct = (v: number): number => Math.max(0, Math.min(100, Math.round(v <= 1 ? v * 100 : v)));

/** The address of one board number's detail page. */
export const numberPath = (p: { slate_date: string; scope: Scope; rank: number | null }): string => `/number?date=${p.slate_date}&board=${p.scope}&n=${p.rank}`;
/** Read a detail address back; anything malformed is null (the page then shows its "not found" line). */
export function parseNumberAsk(q: { date?: unknown; board?: unknown; n?: unknown }): { date: string; scope: Scope; rank: number } | null {
  const date = typeof q.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(q.date) ? q.date : null;
  const scope = (SCOPES as readonly string[]).includes(q.board as string) ? (q.board as Scope) : null;
  const rank = typeof q.n === 'string' && /^[1-6]$/.test(q.n) ? Number(q.n) : null;
  return date && scope && rank ? { date, scope, rank } : null;
}
/** The ZK6 score stored with a board number (the server column keeps its old internal name), 0 to 100, or null. */
export const zk6Score = (p: BoardRow): number | null => (p.energy_score == null ? null : Math.min(100, p.energy_score));
