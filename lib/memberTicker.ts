/**
 * WEB-2 section 3 — the Home ticker (Ledger 12/16 1:44 PM, operator's word 1:40 PM). Pure: no read, no write.
 *
 * Real rows only, from what Home and its own small read already hold. It never writes a total, a rate, a count of
 * matches, money, a word on the R-B list, or a row that did not happen. Fewer than three real lines = no ticker.
 *
 * Built from the order: (1) straight matches, gold; (2) any-order matches, green, fewer than the straights;
 * (3) the member's own states first, "Your state"; (4) a board posted to Pro that Free has not got yet, on-time boards only;
 * (5) the Triple Board Signal, ember, its number covered for Free; (8) a number drawn in more than one place yesterday,
 * from results alone; (9) the next moment.
 * (6) a sharing member's played number (WEB-2 section 4: only plays logged before their draw's cutoff, server-side), gold or green.
 * Not built (no live source; on the PUBLISH BATCH list): (7) members joined today (needs a server count), (e) the live dot (needs the import time on a member read).
 */
import { FREE_MINUTES, FREE_NEXT_DAY, FREE_TIME, PRO_BY_MINUTES, PRO_TIME } from '@/constants/openTimes';
import { drawOf, isCoveredMatch, onTime } from '@/lib/memberMatch';
import { PLAY_COPY, type TickerPlay } from '@/lib/memberPlays';
import { addDays, easternClock, freeReleased, type BoardRow, type BoardTime, type MatchRow, type ResultRow, type Scope } from '@/lib/memberData';

export type TickerTone = 'straight' | 'box' | 'triple' | 'board' | 'plain';
/** Where a tap goes: a screen, the Pro sheet (with its origin), or nowhere. */
export type TickerDoor = { to: string } | { pro: 'board' | 'triple' } | null;
export interface TickerLine { key: string; tone: TickerTone; lead?: string; text: string; mine?: boolean; door: TickerDoor }

export const TICKER_COPY = {
  straight: 'STRAIGHT MATCH', box: 'ANY-ORDER MATCH', mine: 'Your state', triple: 'TRIPLE BOARD SIGNAL',
  tripleLine: 'posted today', covered: 'number covered',
  board: { allday: 'All-Day', midday: 'Midday', evening: 'Evening' } as Record<Scope, string>,
  boardLine: '{board} board · posted to Pro before the draws · opens to Free {time}',
  drawn: '{number} drawn in {n} states yesterday',
  nextPro: `Tomorrow's boards post by ${PRO_TIME}`, nextProToday: `Today's boards post by ${PRO_TIME}`,
  nextFree: '{board} board opens to Free {time}',
  label: 'Latest from the record',
} as const;

/** The fewest real lines the ticker needs to show at all. */
export const TICKER_MIN = 3;
const MAX_MATCHES = 6;

const releaseText = (scope: Scope) => `${FREE_TIME[scope]}${FREE_NEXT_DAY[scope] ? ' tomorrow' : ''}`;
const shortDate = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });

export interface TickerAsk {
  pro: boolean; today: string; now: number;
  /** today's and yesterday's matches, as Home holds them */
  matches: readonly MatchRow[];
  /** the boards Home holds (today's among them) */
  boards: readonly BoardRow[];
  /** member_board_times; null = not known, so no board line says "before the draws" */
  times: readonly BoardTime[] | null;
  /** the member's own states (lib/myStates.ts), or none */
  states: readonly string[];
  /** yesterday's results */
  results: readonly ResultRow[];
  /** today's numbers on all three boards (digits), Pro only */
  triples: readonly string[];
  /** Free: how many numbers are on all three boards today, as the server says (the digits are not sent to Free) */
  triplesCovered?: number;
  /** ticker_plays for today and yesterday: matched plays of members who chose to share (line 6). */
  plays?: readonly TickerPlay[];
  /** member_access.boards_today: which of today's boards are written (Free is not sent Pro's rows) */
  written?: Partial<Record<Scope, string>>;
}

const keyOf = (m: MatchRow) => (isCoveredMatch(m) ? `${m.slate_date}|${m.match_type}|${m.scope}` : `${m.slate_date}|${m.match_type}|${m.jurisdiction}|${m.session}|${m.result_digits}`);
/** The match lines: exact order first, the member's state first within each, at most six, any-order fewer than exact. */
function matchLines(a: TickerAsk): TickerLine[] {
  const seen = new Set<string>();
  const rows = a.matches.filter(m => m.slate_date === a.today || m.slate_date === addDays(a.today, -1)).filter(m => {
    // one line per number and draw: the same draw on two boards is one fact
    // a board still covered for this member: one line per board and type, never which number or draw (lib/coveredMatch.ts)
    const k = keyOf(m);
    return !seen.has(k) && !!seen.add(k);
  });
  const mine = (m: MatchRow) => a.states.includes(m.jurisdiction);
  const order = (x: MatchRow, y: MatchRow) => Number(mine(y)) - Number(mine(x)) || y.slate_date.localeCompare(x.slate_date) || drawOf(x).localeCompare(drawOf(y));
  const straight = rows.filter(m => m.match_type === 'straight').sort(order);
  // "Fewer than the straights": with no straight match at all, two any-order lines at most (LEDGER CHECK).
  const boxCap = straight.length ? Math.max(0, straight.length - 1) : 2;
  const box = rows.filter(m => m.match_type === 'box').sort(order).slice(0, boxCap);
  return [...straight, ...box].slice(0, MAX_MATCHES).map(m => ({
    key: `m|${keyOf(m)}`,
    tone: m.match_type === 'straight' ? 'straight' : 'box',
    lead: m.match_type === 'straight' ? TICKER_COPY.straight : TICKER_COPY.box,
    text: isCoveredMatch(m) ? `${TICKER_COPY.board[m.scope]} board · ${shortDate(m.slate_date)} · ${TICKER_COPY.covered}` : `${drawOf(m)} · ${shortDate(m.slate_date)} · ${m.match_type === 'straight' ? m.result_digits : m.posted_order}`,
    mine: mine(m),
    // that day's whole graded board; a match from a board still covered for this member opens the Pro sheet
    door: m.rank == null && !a.pro ? { pro: 'board' } : { to: `/results/all?date=${m.slate_date}` },
  }));
}

/** (6) Played numbers that matched, from members who chose to share: at most two, exact order first, one line per number and draw. */
function playLines(a: TickerAsk): TickerLine[] {
  const seen = new Set<string>();
  return [...(a.plays ?? [])].filter(p => (p.draw_date === a.today || p.draw_date === addDays(a.today, -1)) && (p.grade === 'straight' || p.grade === 'any_order') && /^\d{3}$/.test(p.digits) && /^[0-9a-f]{2}$/.test(p.tag))
    .sort((x, y) => Number(y.grade === 'straight') - Number(x.grade === 'straight') || y.draw_date.localeCompare(x.draw_date))
    .filter(p => { const k = `${p.draw_date}|${p.jurisdiction}|${p.session}|${p.digits}`; return !seen.has(k) && !!seen.add(k); })
    .slice(0, 2).map(p => ({
      key: `p|${p.draw_date}|${p.jurisdiction}|${p.session}|${p.digits}|${p.tag}`,
      tone: p.grade === 'straight' ? 'straight' as const : 'box' as const,
      lead: PLAY_COPY.tickerLead,
      text: `${PLAY_COPY.tickerLine(p.tag, drawOf(p), p.digits)} · ${shortDate(p.draw_date)}`,
      door: { to: `/results/all?date=${p.draw_date}` },
    }));
}

/** (4) Today's boards Pro has and Free does not have yet, on time for every draw they cover (ONTIME-1). */
function boardLines(a: TickerAsk): TickerLine[] {
  if (!a.times) return [];
  return (['midday', 'evening'] as const).filter(sc => {
    const has = a.boards.some(b => b.slate_date === a.today && b.scope === sc) || a.written?.[sc] === 'written';
    return has && onTime({ slate_date: a.today, scope: sc }, a.times) === true && !freeReleased(sc, a.today, a.now);
  }).map(sc => ({
    key: `b|${sc}`, tone: 'board' as const,
    text: TICKER_COPY.boardLine.replace('{board}', TICKER_COPY.board[sc]).replace('{time}', releaseText(sc)),
    door: a.pro ? { to: '/slates' } : { pro: 'board' as const },
  }));
}

/** (5) */
function tripleLine(a: TickerAsk): TickerLine[] {
  if (!(a.pro ? a.triples.length : a.triplesCovered)) return [];
  return [{ key: 't', tone: 'triple', lead: TICKER_COPY.triple, text: a.pro ? `${TICKER_COPY.tripleLine} · ${a.triples.join(' · ')}` : `${TICKER_COPY.tripleLine} · ${TICKER_COPY.covered}`, door: a.pro ? { to: '/slates' } : { pro: 'triple' } }];
}

/** (8) The exact number drawn in the most places yesterday, when that is two or more. Ties: lowest number. */
function drawnLine(a: TickerAsk): TickerLine[] {
  const y = addDays(a.today, -1), at = new Map<string, Set<string>>();
  for (const r of a.results) if (r.date_et === y && /^\d{3}$/.test(r.result_digits)) (at.get(r.result_digits) ?? at.set(r.result_digits, new Set()).get(r.result_digits)!).add(r.jurisdiction);
  const top = [...at].filter(([, s]) => s.size >= 2).sort((p, q) => q[1].size - p[1].size || p[0].localeCompare(q[0]))[0];
  return top ? [{ key: `d|${top[0]}`, tone: 'plain', text: TICKER_COPY.drawn.replace('{number}', top[0]).replace('{n}', String(top[1].size)), door: { to: `/results/all?date=${y}` } }] : [];
}

/** (9) Pro: when the next boards post. Free: the next board that opens to Free, when no board line already says it. */
function nextLine(a: TickerAsk, boards: readonly TickerLine[]): TickerLine[] {
  const m = easternClock(a.now).minutes;
  // Pro has a board the moment it is stored: once today's are, the next ones are tomorrow's, whatever the clock says.
  const has = a.boards.some(b => b.slate_date === a.today) || a.written?.allday === 'written';
  if (a.pro) return [{ key: 'n', tone: 'plain', text: m < PRO_BY_MINUTES && !has ? TICKER_COPY.nextProToday : TICKER_COPY.nextPro, door: null }];
  if (boards.length) return [];
  const next: [Scope, number][] = [['allday', FREE_MINUTES.allday], ['midday', FREE_MINUTES.midday]];
  const s = next.find(([, at]) => m < at)?.[0] ?? 'evening';
  return [{ key: 'n', tone: 'plain', text: TICKER_COPY.nextFree.replace('{board}', TICKER_COPY.board[s]).replace('{time}', releaseText(s)), door: null }];
}

/**
 * The lines in the order they run. Free: the match lines mixed with the board and Triple lines (c). Pro: the matches first.
 * Empty when fewer than TICKER_MIN real lines (i).
 */
export function tickerLines(a: TickerAsk): TickerLine[] {
  const matches = [...matchLines(a), ...playLines(a)], boards = boardLines(a), triple = tripleLine(a);
  let lines: TickerLine[];
  if (a.pro) lines = [...matches, ...triple, ...boards];
  else {
    const rest = [...triple, ...boards];
    lines = [];
    for (let i = 0; i < Math.max(matches.length, rest.length); i++) { if (matches[i]) lines.push(matches[i]); if (rest[i]) lines.push(rest[i]); }
  }
  lines.push(...drawnLine(a), ...nextLine(a, boards));
  return lines.length >= TICKER_MIN ? lines : [];
}
