/**
 * MKT-108 M5 stage 3 — what the member web app reads, through the server's
 * member_* functions only (migration mkt108_m5a_member_read_functions).
 * The server applies the release clock, the 45-day / full-record window and the
 * late-board rule; nothing here can widen what a member is served.
 *
 * The helpers below the fetchers are pure and only describe what came back.
 */
import { defaultDeps, type Deps, type MemberSession } from './memberAuth';
import { RELEASE } from '../site/config';

export type Scope = 'allday' | 'midday' | 'evening';
export const SCOPES: readonly Scope[] = ['allday', 'midday', 'evening'];
export interface BoardRow { slate_date: string; scope: Scope; rank: number; posted_order: string; combo_set: string; board_set_at: string }
export interface MatchRow { slate_date: string; scope: Scope; rank: number; posted_order: string; jurisdiction: string; session: 'midday' | 'evening'; result_digits: string; match_type: 'straight' | 'box' }
export interface MemberAccess { pro: boolean; history_from: string; signal_checks_left: number | null; today_et: string }

export class MemberDataError extends Error { constructor(public status: number) { super(`member data ${status}`); } }

async function rpc<T>(s: MemberSession, fn: string, args: Record<string, unknown>, d: Deps): Promise<T> {
  const res = await d.fetch(`${d.url}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: d.anonKey, Authorization: `Bearer ${s.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
  });
  if (!res.ok) throw new MemberDataError(res.status);
  return (await res.json()) as T;
}
export const getAccess = (s: MemberSession, d: Deps = defaultDeps()) => rpc<MemberAccess | null>(s, 'member_access', {}, d);
export const getBoards = (s: MemberSession, from: string, to: string, d: Deps = defaultDeps()) => rpc<BoardRow[]>(s, 'member_boards', { p_from: from, p_to: to }, d);
export const getMatches = (s: MemberSession, from: string, to: string, d: Deps = defaultDeps()) => rpc<MatchRow[]>(s, 'member_matches', { p_from: from, p_to: to }, d);

// ── pure ────────────────────────────────────────────────────────────────────
/** Eastern wall clock of an instant, as minutes since that Eastern midnight, with the Eastern date. */
export function easternClock(nowMs: number): { date: string; minutes: number } {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(nowMs));
  const g = (t: string) => p.find(x => x.type === t)?.value ?? '00';
  return { date: `${g('year')}-${g('month')}-${g('day')}`, minutes: Number(g('hour')) * 60 + Number(g('minute')) };
}

/** Has the Free release time of `boardDate`'s board passed? Mirrors public.site_board_released (display only). */
export function freeReleased(scope: Scope, boardDate: string, nowMs: number): boolean {
  const r = RELEASE[scope];
  const now = easternClock(nowMs);
  const due = new Date(Date.parse(boardDate + 'T00:00:00Z') + r.dayOffset * 86_400_000).toISOString().slice(0, 10);
  return now.date > due || (now.date === due && now.minutes >= r.hour * 60 + r.minute);
}

export type BoardState =
  | { kind: 'open'; picks: BoardRow[] }
  /** Free only: the board is not released to Free yet. Nothing about it was served. */
  | { kind: 'covered' }
  /** Nothing to show: not written yet, or set too late to count as posted. */
  | { kind: 'none' };

/** What to draw for one of a day's boards, from the rows the server returned for that day. */
export function boardState(scope: Scope, boardDate: string, rows: readonly BoardRow[], pro: boolean, nowMs: number): BoardState {
  const picks = rows.filter(r => r.scope === scope && r.slate_date === boardDate).sort((a, b) => a.rank - b.rank);
  if (picks.length === 6) return { kind: 'open', picks };
  if (!pro && !freeReleased(scope, boardDate, nowMs)) return { kind: 'covered' };
  return { kind: 'none' };
}

/** Matches of one day, newest board order: by board, then rank, then stream. */
export function sortMatches(rows: readonly MatchRow[]): MatchRow[] {
  const o = (s: Scope) => SCOPES.indexOf(s);
  return [...rows].sort((a, b) => o(a.scope) - o(b.scope) || a.rank - b.rank || a.jurisdiction.localeCompare(b.jurisdiction) || a.session.localeCompare(b.session));
}
