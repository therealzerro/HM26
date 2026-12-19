/**
 * HOME-GRADED-1 (Ledger 12/18 3:20 PM ET): what Home's graded card shows. Pure: no read, no write.
 * The board is the All-Day six unless another is asked for (BEST-BOARD-1, lib/bestBoard.ts). It is shown only once every part of its day has results.
 */
import { GRADED_COPY as G } from '@/constants/homeGradedCopy';
import { BEST_COPY as B } from '@/constants/bestBoardCopy';
import { drawSpanET } from '@/site/drawTimes';
import { STREAMS, drawName } from '@/site/streams';
import { addDays } from '@/lib/memberClock';
import { drawOf, gradedOn, onTime } from '@/lib/memberMatch';
import type { BoardRow, BoardTime, MatchRow, ResultRow, Scope } from '@/lib/memberData';

export interface GradedTile { digits: string; score: number | null; type: MatchRow['match_type'] | null; place: string | null; more: number; /** the draw, short: "MI evening" (the compact row) */ draw: string | null }
export interface GradedCard { date: string; title: string; sub: string; onTime: boolean; tiles: GradedTile[]; spot: string | null }

/** Minutes after midnight Eastern, for the order of draws only. A stream with no time on file sorts as an ordinary midday or evening draw. */
export const drawnAt = (m: MatchRow): number => {
  const span = drawSpanET(m.jurisdiction, new Date(`${m.slate_date}T17:00:00Z`));
  return span ? (m.session === 'midday' ? span.first : span.last) : m.session === 'midday' ? 14 * 60 : 23 * 60;
};
const byDraw = (a: MatchRow, b: MatchRow): number => drawnAt(a) - drawnAt(b) || drawOf(a).localeCompare(drawOf(b));
const exactFirst = (a: MatchRow, b: MatchRow): number => (a.match_type === b.match_type ? byDraw(a, b) : a.match_type === 'straight' ? -1 : 1);

/** "MI evening": the draw in the space of one small tile. */
export const shortDraw = (m: Pick<MatchRow, 'jurisdiction' | 'session'>): string => {
  const s = STREAMS.find(x => x.code === m.jurisdiction);
  return `${s?.abbr ?? s?.name.replace('Western', 'W.') ?? m.jurisdiction} ${s ? drawName(s, m.session).toLowerCase() : m.session}`;
};
/** Six numbers of one board with their best match: exact before any order, then by draw time; "+1" for another place. `at` = that board's own matches. */
export const gradedTiles = (six: readonly Pick<BoardRow, 'rank' | 'posted_order' | 'energy_score'>[], mine: readonly MatchRow[]): GradedTile[] => six.map(p => {
  const at = mine.filter(m => m.rank === p.rank).sort(exactFirst), places = new Set(at.map(drawOf));
  return { digits: p.posted_order, score: p.energy_score == null ? null : Math.min(100, p.energy_score), type: at[0]?.match_type ?? null, place: at[0] ? `${G.kind[at[0].match_type]} · ${drawOf(at[0])}` : null, more: Math.max(0, places.size - 1), draw: at[0] ? shortDraw(at[0]) : null };
});

/** Numbers matched on the card, by their best match: "+1" is still one number, a miss is none. Read by Home's button and by nothing else (R-A). */
export const gradedCounts = (c: Pick<GradedCard, 'tiles'>): { box: number; straight: number } => ({ box: c.tiles.filter(t => t.type === 'box').length, straight: c.tiles.filter(t => t.type === 'straight').length });

export function gradedCard(date: string, today: string, rows: { boards: readonly BoardRow[]; matches: readonly MatchRow[]; results: readonly Pick<ResultRow, 'date_et' | 'session'>[] }, times: readonly BoardTime[] | null, scope: Scope = 'allday'): GradedCard | null {
  const six = rows.boards.filter(b => b.scope === scope && b.slate_date === date).sort((a, b) => a.rank - b.rank);
  if (six.length !== 6 || !gradedOn(scope, date, rows.results)) return null;
  const mine = rows.matches.filter(m => m.scope === scope && m.slate_date === date && m.rank != null);
  const tiles = gradedTiles(six, mine);
  const exact = mine.filter(m => m.match_type === 'straight').sort(byDraw)[0];
  const any = exact ? undefined : [...mine].sort((a, b) => a.rank! - b.rank! || byDraw(a, b))[0];
  const spot = exact ?? any;
  const ok = onTime({ slate_date: date, scope }, times) === true;   // not known = no claim
  return {
    date, onTime: ok, tiles, sub: scope === 'allday' ? (ok ? G.subOn : G.subLate) : (ok ? B.subOn : B.subLate).split('{part}').join(scope),
    title: date === addDays(today, -1) ? G.title : G.titleDay.replace('{weekday}', new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })),
    spot: spot ? (exact ? G.spotExact : G.spotAny).replace('{n}', spot.posted_order).replace('{draw}', drawOf(spot)) : null,
  };
}
