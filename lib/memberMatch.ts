/**
 * M5-R2 (Ledger 2026-12-16 12:19 AM) — ONE rule for what a match looks like on every member screen.
 *   STRAIGHT MATCH = exact order = the app's gold, filled, with a star.
 *   BOX MATCH      = any order   = the app's match green, filled, with the target.
 * The tokens are the classic app's own (components/SlatePosterCard.tsx: colors.gold and colors.success).
 * No screen picks a match colour itself: it asks matchLook(). __tests__/memberMatch.test.ts holds that.
 * Pure: no read, no write.
 */
import { STREAMS, drawName, type Stream } from '@/site/streams';
import { FREE_NEXT_DAY, FREE_TIME, opensAt, PRO_BY_MINUTES } from '@/constants/openTimes';
import type { ColorTokens } from '@/lib/theme';
import { isCoveredMatch } from '@/lib/coveredMatch';
import { SCOPES, addDays, easternClock, freeReleased } from '@/lib/memberClock';   // not memberData: the reel tools load this file under Node
import type { BoardRow, BoardTime, BoardToday, MatchRow, ResultRow, Scope } from '@/lib/memberData';

export type MatchType = MatchRow['match_type'];
export const MATCH_WORDS = {
  straight: { stamp: 'STRAIGHT MATCH', under: 'exact order' },
  box: { stamp: 'BOX MATCH', under: 'any order' },
} as const;

export interface MatchLook { fill: string; ink: string; mark: 'star' | 'target'; stamp: string; under: string }
/** The fill, the text that sits on it, the shape and the words. Light theme: the tokens are deep there, so white sits on them. */
export function matchLook(type: MatchType, colors: Pick<ColorTokens, 'gold' | 'success'>, scheme: 'light' | 'dark' = 'dark'): MatchLook {
  const ink = scheme === 'light' ? '#FFFFFF' : '#0A0613';
  return type === 'straight' ? { fill: colors.gold, ink, mark: 'star', ...MATCH_WORDS.straight } : { fill: colors.success, ink, mark: 'target', ...MATCH_WORDS.box };
}

const stateOf = (code: string) => STREAMS.find(s => s.code === code)?.name ?? code;
/** Straight first, then box, then by state, then part of the day and board. */
export const byMatch = (a: MatchRow, b: MatchRow): number =>
  (a.match_type === 'straight' ? 0 : 1) - (b.match_type === 'straight' ? 0 : 1) || stateOf(a.jurisdiction).localeCompare(stateOf(b.jurisdiction))
  || (a.session === b.session ? 0 : a.session === 'midday' ? -1 : 1) || SCOPES.indexOf(a.scope) - SCOPES.indexOf(b.scope) || a.posted_order.localeCompare(b.posted_order);
export const stripOrder = (rows: readonly MatchRow[]): MatchRow[] => [...rows].sort(byMatch);
/** The one that colours a number when more than one board holds it: exact order wins. */
export const bestOf = (rows: readonly MatchRow[]): MatchRow | undefined => stripOrder(rows)[0];

/** "Florida Midday"; nothing for a match whose board is still covered. */
export const drawOf = (m: Pick<MatchRow, 'jurisdiction' | 'session'>): string => {
  if (!m.jurisdiction) return '';
  const s: Stream | undefined = STREAMS.find(x => x.code === m.jurisdiction);
  const part = m.session === 'midday' ? 'Midday' : 'Evening';
  const name = s ? drawName(s, m.session) : part;
  return `${stateOf(m.jurisdiction)} ${name === 'Daily draw' ? 'daily draw' : name}`;
};

export { isCoveredMatch };
/** The matches of one board that is still covered, one per number, exact order first: type only (lib/coveredMatch.ts). */
export function coveredFinds(rows: readonly MatchRow[], scope: Scope, date: string): MatchRow[] {
  const seen = new Set<string>();
  return stripOrder(rows.filter(m => m.scope === scope && m.slate_date === date && isCoveredMatch(m))).filter(m => !seen.has(m.posted_order) && !!seen.add(m.posted_order));
}

// ── "As Pro saw it" (LAUNCH-1 section 4) ──────────────────────────────────────
const clock = (h: number, m: number) => `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
// ── ON TIME (ONTIME-1; the operator, 2026-12-17): a board is on time for a draw when it was visible in the app, to the members
//    entitled to it, before that draw closed. Facebook posting or hand-off time never counts. Pro sees a board the moment it is
//    stored, so the stored time is that moment; Free's All-Day gate (constants/openTimes.ts) is before the earliest cutoff.
//    Every graded board counts in every total; a board that came after a draw it covers shows no set time and no label on any
//    member screen, and "As Pro saw it" is drawn from boards on time for EVERY draw they cover. The server decides
//    (board_after_draw, through member_board_times); these only read its answer. There is no second test. ──
export interface Placed { slate_date: string; scope: Scope }
/** Set before every draw it covers. Null = not known, so nothing is claimed. A board not in the list was stored by 8:30 AM, before every cutoff. */
export function onTime(b: Placed, times: readonly BoardTime[] | null): boolean | null {
  if (!times) return null;
  const t = times.find(x => x.slate_date === b.slate_date && x.scope === b.scope);
  if (!t) return true;
  if (t.after_draw === undefined) return null;   // no answer from the rule: not known
  return !t.after_draw && !t.late_draws?.length;
}
/**
 * OPEN-TIMES-1: from this day a board waits for its opening, so "Posted" is the later of two moments: stored, and opened to Pro. Before it, Pro had a board
 * the moment it was stored, and the line keeps that moment.
 */
const OPENS_ON_THE_CLOCK = '2026-12-20';
export const postedAt = (b: Placed & { board_set_at: string }): number => { const set = Date.parse(b.board_set_at); return b.slate_date < OPENS_ON_THE_CLOCK ? set : Math.max(set, opensAt('pro', b.slate_date, b.scope)); };
/** "8:12 AM" for a board known to be on time, else null: the screen then prints no time. */
export function postedClock(b: Placed & { board_set_at: string }, times: readonly BoardTime[] | null): string | null {
  const at = easternClock(Date.parse(b.board_set_at)), early = at.date < b.slate_date || (at.date === b.slate_date && at.minutes <= PRO_BY_MINUTES);
  const said = easternClock(postedAt(b)).minutes;
  return early || onTime(b, times) ? clock(Math.floor(said / 60), said % 60) : null;
}
/** The line under a Pro board's match. "Pro saw it before the draws." only of a board on time for every draw; the board's name alone otherwise. */
export const proBoardLine = (m: Placed, times: readonly BoardTime[] | null, words: { board: string; onTime: string }): string =>
  onTime(m, times) === true ? words.onTime : words.board;

const SAW_BACK = 30;
/** The newest `count` days up to `last`, not before `floor`, on which every one of these boards was on time (30 days back at most). */
export function sawDays(scopes: readonly Scope[], last: string, floor: string, times: readonly BoardTime[], count = 1): string[] {
  const out: string[] = [];
  for (let n = 0; n < SAW_BACK && out.length < count; n++) { const d = addDays(last, -n); if (d < floor) break; if (scopes.every(scope => onTime({ slate_date: d, scope }, times))) out.push(d); }
  return out;
}

/** WEBAPP-UI-3 item 7: "Posted Fri, Dec 18 · 1:01 AM ET": the moment it was stored (from 12/20: opened to Pro, when that is later), its own day and clock, Eastern. On-time boards only. */
export function postedLine(b: Placed & { board_set_at: string }, times: readonly BoardTime[] | null): string | null {
  const c = postedClock(b, times);
  return c && `Posted ${new Date(`${easternClock(postedAt(b)).date}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })} · ${c} ET`;
}
/** The line under a board, with the board's name (item 8): "Posted to Pro before the draws. The Midday board opened to Free at 5:00 PM ET." On-time boards only, and no clock time for Pro (ONTIME-1). One not open to Free yet reads "opens". */
export function sawLine(scope: Scope, date: string, nowMs: number): string {
  return `Posted to Pro before the draws. The ${BOARD[scope]} board ${freeReleased(scope, date, nowMs) ? 'opened' : 'opens'} to Free at ${FREE_TIME[scope]} ET${FREE_NEXT_DAY[scope] ? ' the next day' : ''}.`;
}

const BOARD: Record<Scope, string> = { allday: 'All-Day', midday: 'Midday', evening: 'Evening' };

/** `digits` null = covered: there is nothing to draw, only the kind of its match when it has one. */
export interface SawTile { digits: string | null; match?: MatchRow }
/**
 * Six tiles, in posted order, each with its best match. A board still covered for this member gives six blank tiles,
 * the matched ones with the type of their match.
 */
export function sawTiles(scope: Scope, date: string, boards: readonly BoardRow[], matches: readonly MatchRow[]): { open: boolean; tiles: SawTile[] } {
  const picks = boards.filter(b => b.scope === scope && b.slate_date === date).sort((a, b) => a.rank - b.rank);
  if (picks.length === 6) return { open: true, tiles: picks.map(p => ({ digits: p.posted_order, match: bestOf(matches.filter(m => m.scope === scope && m.slate_date === date && m.rank === p.rank)) })) };
  const finds = coveredFinds(matches, scope, date).slice(0, 6);
  return { open: false, tiles: Array.from({ length: 6 }, (_, i) => ({ digits: null, ...(finds[i] ? { match: finds[i] } : {}) })) };
}
/**
 * Has this board been graded? The site's own rule (site_public views): every part of the day it covers has results on the ledger.
 * Until then a tile says so; it is never stamped "No match" on results that are not in.
 */
export function gradedOn(scope: Scope, date: string, results: readonly Pick<ResultRow, 'date_et' | 'session'>[]): boolean {
  const has = (p: 'midday' | 'evening') => results.some(r => r.date_et === date && r.session === p);
  return scope === 'allday' ? has('midday') && has('evening') : has(scope);
}
/**
 * Operator, 2026-12-16: the Slates screen keeps the last posted boards after midnight until the day's workflow has run.
 * `held` = the server says today's All-Day board is not written and still can be, and no board of today came back.
 */
export function slateDay(today: string, boards: readonly Pick<BoardRow, 'slate_date'>[], allday: BoardToday | undefined): { date: string; held: boolean } {
  if (allday !== 'open' || boards.some(b => b.slate_date === today)) return { date: today, held: false };
  const last = boards.reduce<string>((m, b) => (b.slate_date < today && b.slate_date > m ? b.slate_date : m), '');
  return last ? { date: last, held: true } : { date: today, held: false };
}
