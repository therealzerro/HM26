/**
 * BEST-BOARD-1 (Ledger 12/19 1:00 AM ET): which of a day's three graded boards is "Yesterday's". THE one rule: Home's button and sheet, the
 * site's home card and the join page's card all ask bestBoard(); nobody else chooses. Pure: no read, no write.
 *   1. the most exact-order matches;  2. tied: the most any-order matches;  3. still tied: All-Day.
 * A number counts once per board however many draws it matched. A late board may win (it never says "before the draw").
 * One case the order does not settle: Midday and Evening tied with EACH OTHER, All-Day behind both. "Best: All-Day" would then be untrue, so
 * the earlier of the two is taken (Midday). In the channel as a LEDGER CHECK.
 */
import { gradedCard, gradedCounts, gradedTiles, type GradedCard, type GradedTile } from '@/lib/homeGraded';
import { GRADED_COPY as G } from '@/constants/homeGradedCopy';
import { BEST_COPY as B } from '@/constants/bestBoardCopy';
import { freeReleased } from '@/lib/memberClock';
import { gradedOn, onTime } from '@/lib/memberMatch';
import type { BoardRow, BoardTime, MatchRow, ResultRow, Scope } from '@/lib/memberData';

export const BOARD_ORDER: readonly Scope[] = ['allday', 'midday', 'evening'];
export type Tally = { straight: number; box: number };
export const isProBoard = (s: Scope): boolean => s !== 'allday';

/** The rule. Boards that were not posted are left out of `tallies`. */
export function bestBoard(tallies: Partial<Record<Scope, Tally>>): Scope {
  return BOARD_ORDER.filter(s => tallies[s]).reduce<Scope>((best, s) => {
    const a = tallies[s]!, b = tallies[best];
    return !b || a.straight > b.straight || (a.straight === b.straight && a.box > b.box) ? s : best;   // a tie keeps the one before it: All-Day first
  }, 'allday');
}

/** The rule, asked with the boards themselves. Public code asks this one: it never holds a count (R-A). */
export const bestOfBoards = (boards: Partial<Record<Scope, Pick<GradedCard, 'tiles'>>>): Scope => bestBoard(Object.fromEntries(Object.entries(boards).map(([s, b]) => [s, gradedCounts(b!)])));

/** Tiles of a board that is still covered: how its matches stand, and NO digit, score, posted place, state or draw:
 * a named draw can be looked up, and its result is the number (Ledger 12/19 2:35 AM, fix 4). The place appears once the board opens to Free. Matched ones first. */
export function coveredTiles(rows: readonly MatchRow[]): GradedTile[] {
  const by = new Map<string, MatchRow[]>(); for (const m of rows) by.set(m.posted_order, [...(by.get(m.posted_order) ?? []), m]);
  const six = [...by.values()].slice(0, 6).map((ms, i) => ({ rank: i + 1, ms }));
  const found = gradedTilesOf(six).sort((a, b) => (a.type === b.type ? 0 : a.type === 'straight' ? -1 : 1));
  return [...found, ...Array.from({ length: 6 - found.length }, (): GradedTile => ({ digits: '', score: null, type: null, place: null, more: 0, draw: null }))];
}
const gradedTilesOf = (six: { rank: number; ms: MatchRow[] }[]): GradedTile[] => {
  const card = gradedTiles(six.map(x => ({ rank: x.rank, posted_order: '', energy_score: null })), six.flatMap(x => x.ms.map(m => ({ ...m, rank: x.rank, posted_order: '' }))));
  return card.map(t => ({ digits: '', score: null, type: t.type, place: t.type && G.kind[t.type], more: 0, draw: null }));
};

/** One board of the day on the card. `covered` = not open to this member yet: its tiles hold no digit. */
export interface BoardView extends GradedCard { scope: Scope; pro: boolean; covered: boolean }
export interface BestDay { date: string; best: Scope; /** a match on any of the three */ any: boolean; boards: Partial<Record<Scope, BoardView>> }

/** The day's three boards as this member may see them. Null until the whole day is graded, or when no All-Day board was posted. */
export function bestDay(date: string, today: string, rows: { boards: readonly BoardRow[]; matches: readonly MatchRow[]; results: readonly Pick<ResultRow, 'date_et' | 'session'>[] }, times: readonly BoardTime[] | null, who: { pro: boolean; now: number }): BestDay | null {
  if (!gradedOn('allday', date, rows.results)) return null;
  const boards: BestDay['boards'] = {};
  for (const scope of BOARD_ORDER) {
    const covered = !who.pro && !freeReleased(scope, date, who.now);   // the one release clock. Rows sent early by mistake are still not drawn.
    if (covered) {
      const ok = onTime({ slate_date: date, scope }, times) === true;
      boards[scope] = { scope, pro: isProBoard(scope), covered, date, title: '', sub: '', onTime: ok, spot: null, tiles: coveredTiles(rows.matches.filter(m => m.slate_date === date && m.scope === scope)) };
      continue;
    }
    const c = gradedCard(date, today, rows, times, scope);
    if (c) boards[scope] = { ...c, scope, pro: isProBoard(scope), covered };
  }
  if (!boards.allday) return null;
  return { date, best: bestOfBoards(boards), any: Object.values(boards).some(b => b!.tiles.some(t => t.type)), boards };
}

/** The line that says who had the board first. Only for a Pro board on time. `hadIt` = this member was Pro that day already. */
export const hadLine = (b: Pick<BoardView, 'pro' | 'onTime'>, hadIt: boolean): string | null => (!b.pro || !b.onTime ? null : hadIt ? B.youHad : B.proHad);
