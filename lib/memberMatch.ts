/**
 * M5-R2 (Ledger 2026-12-16 12:19 AM) — ONE rule for what a match looks like on every member screen.
 *   STRAIGHT MATCH = exact order = the app's gold, filled, with a star.
 *   BOX MATCH      = any order   = the app's match green, filled, with the target.
 * The tokens are the classic app's own (components/SlatePosterCard.tsx: colors.gold and colors.success).
 * No screen picks a match colour itself: it asks matchLook(). __tests__/memberMatch.test.ts holds that.
 * Pure: no read, no write.
 */
import { STREAMS, drawName, type Stream } from '@/site/streams';
import { RELEASE } from '@/site/config';
import type { ColorTokens } from '@/lib/theme';
import { SCOPES, addDays, easternClock, freeReleased, type BoardRow, type BoardTime, type BoardToday, type MatchRow, type ResultRow, type Scope } from '@/lib/memberData';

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

/** "Florida Midday" */
export const drawOf = (m: Pick<MatchRow, 'jurisdiction' | 'session'>): string => {
  const s: Stream | undefined = STREAMS.find(x => x.code === m.jurisdiction);
  const part = m.session === 'midday' ? 'Midday' : 'Evening';
  const name = s ? drawName(s, m.session) : part;
  return `${stateOf(m.jurisdiction)} ${name === 'Daily draw' ? 'daily draw' : name}`;
};

/** A match from a board that is still covered for this member: the server sends the number without its place on the board. */
export const isCoveredMatch = (m: Pick<MatchRow, 'rank'>): boolean => m.rank == null;
/** The matched numbers of one board that is still covered, each once, exact order first. No place is known, so none is shown. */
export function coveredFinds(rows: readonly MatchRow[], scope: Scope, date: string): MatchRow[] {
  const seen = new Set<string>();
  return stripOrder(rows.filter(m => m.scope === scope && m.slate_date === date && isCoveredMatch(m))).filter(m => !seen.has(m.posted_order) && !!seen.add(m.posted_order));
}

// ── "As Pro saw it" (LAUNCH-1 section 4) ──────────────────────────────────────
const clock = (h: number, m: number) => `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
export const PRO_OPENS = '8:30 AM';
/**
 * The line under a board: "Posted to Pro 8:30 AM. Opened to Free 4:30 PM." A board written after 8:30 says its own time, so the
 * line is never untrue; a board not open to Free yet reads "Opens to Free".
 */
/** "Dec 9, 1:21 PM", Eastern. */
export const setLabel = (setAt: string) => new Date(setAt).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
/**
 * The line under a Pro board's match. `times` null = not known yet, so no time is claimed. A board that is not in the list was
 * stored by 8:30 AM.
 */
export function proBoardLine(m: Placed, times: readonly BoardTime[] | null, words: { board: string; onTime: string; set: string }): string {
  if (!times) return words.board;
  const t = times.find(x => x.slate_date === m.slate_date && x.scope === m.scope);
  return t ? words.set.replace('{time}', setLabel(t.board_set_at)) : words.onTime;
}
// ── Boards set after a draw (Ledger 2026-12-16, 1b). The server decides (board_after_draw); these only read its answer. ──
/** A server from before after_draw existed says after_results: the same boards, less the few set between a draw and its import. */
const isAfterDraw = (t: BoardTime): boolean => t.after_draw ?? (t.after_results || easternClock(Date.parse(t.board_set_at)).date > t.slate_date);
/** A board, or a match from it when it names its draw. */
export interface Placed { slate_date: string; scope: Scope; jurisdiction?: string; session?: string }
const isLate = (m: Placed, t: BoardTime): boolean => (m.jurisdiction && m.session && t.late_draws ? t.late_draws.includes(`${m.jurisdiction}|${m.session}`) : isAfterDraw(t));
/** Operator, 2026-12-16: no "set after the draw" wording on any member screen. The line says when the board was set, nothing else. */
export const afterLabel = (setAt: string): string => `Board set ${setLabel(setAt)}`;
/** "Board set Dec 9, 1:21 PM" for a board set after every draw it covers, and for a match whose draw the board came
 *  after. Null for everything verified. A board set between draws is split draw by draw. */
export function lateSet(m: Placed, times: readonly BoardTime[] | null): string | null {
  const t = times?.find(x => x.slate_date === m.slate_date && x.scope === m.scope);
  return t && isLate(m, t) ? afterLabel(t.board_set_at) : null;
}
/** The rows a verified total may count. */
export const verifiedRows = <T extends Placed>(rows: readonly T[], times: readonly BoardTime[] | null): T[] => rows.filter(m => !lateSet(m, times));

export function sawLine(scope: Scope, date: string, setAt: string | null, nowMs: number): string {
  const r = RELEASE[scope];
  let pro = PRO_OPENS;
  // Stored on a later day: its own date's 8:30 AM never happened for it.
  if (setAt && easternClock(Date.parse(setAt)).date > date) return `Board set ${setLabel(setAt)}.`;
  if (setAt) { const s = easternClock(Date.parse(setAt)); if (s.date > date || (s.date === date && s.minutes > 8 * 60 + 30)) pro = clock(Math.floor(s.minutes / 60), s.minutes % 60); }
  const free = `${clock(r.hour, r.minute)}${r.dayOffset ? ' the next day' : ''}`;
  return `Posted to Pro ${pro}. ${freeReleased(scope, date, nowMs) ? 'Opened' : 'Opens'} to Free ${free}.`;
}

export interface SawTile { digits: string | null; match?: MatchRow }
/**
 * Six tiles, in posted order, each with its best match. A board still covered for this member gives its matched numbers and
 * blank tiles for the rest.
 */
export function sawTiles(scope: Scope, date: string, boards: readonly BoardRow[], matches: readonly MatchRow[]): { open: boolean; tiles: SawTile[] } {
  const picks = boards.filter(b => b.scope === scope && b.slate_date === date).sort((a, b) => a.rank - b.rank);
  if (picks.length === 6) return { open: true, tiles: picks.map(p => ({ digits: p.posted_order, match: bestOf(matches.filter(m => m.scope === scope && m.slate_date === date && m.rank === p.rank)) })) };
  const finds = coveredFinds(matches, scope, date).slice(0, 6);
  return { open: false, tiles: Array.from({ length: 6 }, (_, i) => (finds[i] ? { digits: finds[i].posted_order, match: finds[i] } : { digits: null })) };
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
/** The last seven finished days, newest first, inside the member's window. */
export const sevenBefore = (today: string, from: string): string[] => [1, 2, 3, 4, 5, 6, 7].map(n => addDays(today, -n)).filter(d => d >= from);
