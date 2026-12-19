/**
 * THE ONE RULE FOR A BOARD THAT IS STILL COVERED (Ledger 2026-12-19, 3:25 AM; replaces M5-R2 3b).
 * Before a Pro board opens to Free, no screen shows Free a digit of it: how the match stands (exact order or any order), and nothing else.
 * No digit, no place on the board, no state and no draw: a named draw can be looked up, and its result is the number.
 *
 * Every member screen reads its matches through getMatches() (lib/memberData.ts), and getMatches() passes every answer through here, so no
 * screen, ticker line, label or alert is ever handed a digit to draw. It works on the server's answer before and after the migration
 * 2026_12_19_covered_matches_type_only.sql, which stops sending them at all. Pure: no read, no write, no import at run time.
 */
import type { MatchRow } from '@/lib/memberData';

/** The server marks a match of a covered board by sending it without a place. */
export const isCoveredMatch = (m: Pick<MatchRow, 'rank'>): boolean => m.rank == null;
/** Keeps two matched numbers of one board apart. It is not a digit of either and says nothing of the place. */
const MARK = '#';

/** Each matched number of a covered board once, with its best type and nothing else. Rows of open boards pass through as they are. */
export function coverMatches(rows: readonly MatchRow[]): MatchRow[] {
  const open: MatchRow[] = [], boards = new Map<string, Map<string, MatchRow>>();
  for (const m of rows) {
    if (!isCoveredMatch(m)) { open.push(m); continue; }
    const k = `${m.slate_date}|${m.scope}`, of = boards.get(k) ?? boards.set(k, new Map()).get(k)!, was = of.get(m.posted_order);
    if (!was || m.match_type === 'straight') of.set(m.posted_order, m);
  }
  const covered = [...boards.values()].flatMap(of => [...of.values()].sort((a, b) => Number(b.match_type === 'straight') - Number(a.match_type === 'straight')).map((m, i): MatchRow => ({
    slate_date: m.slate_date, scope: m.scope, rank: null, posted_order: MARK.repeat(i + 1), jurisdiction: '', session: m.scope === 'evening' ? 'evening' : 'midday', result_digits: '', match_type: m.match_type,
  })));
  return [...open, ...covered];
}
