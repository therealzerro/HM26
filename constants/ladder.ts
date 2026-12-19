/**
 * CTA-2 item 2 (Ledger 12/16 11:13 PM ET): THE LADDER. What Free has and what Pro adds, in one file. Every screen, the Pro sheet and the
 * site's Pro page read these numbers from here; none is typed anywhere else.
 * The SERVER decides (member_ladder() in supabase/migrations/2026_12_17_cta2_ladder.sql). __tests__/ladder.test.ts fails the moment the
 * two differ: change both in one commit.
 */
import { FREE_TIME, PRO_TIME } from './openTimes';

export const LADDER = {
  /** Free reads back this many days of the Played log, today included. Older plays are kept and return with Pro. */
  logDays: 7,
  /** Free tracks this many numbers, in the member's own state. */
  trackedFree: 3,
  trackedPro: 50,
  /** Free searches the member's own state back this many days, and opens results by day for the same. */
  searchDays: 45,
  /** "Your state(s)" (WEBAPP-UI-3): how many of the member's own states count. Extra ones are kept when Pro ends. */
  statesFree: 2,
  statesPro: 8,
  /** The Pro week. 14 is the other arm of the test Ledger plans after 400 Pro weeks; the switch is this number and the server's. */
  trialDays: 7 as 7 | 14,
} as const;

/** CTA-2 item 1: what Pro is, in the order it is said everywhere: the member's own records first, the boards last. */
export const PRO_LADDER_LINES = [
  `Your log: every play you logged, kept and graded, past the ${LADDER.logDays} days Free shows`,
  `Your tracked numbers: up to ${LADDER.trackedPro}, in any state or every state, with an alert here when one is drawn`,
  'Search: any number, every state, the full history',
  `All three boards at ${PRO_TIME} Eastern, and the Triple Board Signal`,
  'Every board graded: Midday, Evening and All-Day, the full history',   // Ledger 12/18 9:22 PM
  'Pattern Explorer, the Budget Planner, and how to play in every state',
] as const;
/**
 * WTP-RULE-1, LEDGER CHECK 3 (Ledger 12/17 11:05 PM): "where to play" is named in two places only, the Pro sheet and the Profile Pro
 * card, to a signed-in Free member, and only while the where-to-play link is live in the console. Ledger's line, word for word.
 * With the link off the ladder reads as it always does (its last line already says "how to play in every state").
 * LEDGER CHECK: with the link live the ladder's last line gives up its how-to-play half to this line, so it is not said twice.
 */
export const PRO_WHERE_LINE = 'How to play in every state, and where to play online';
export function proSheetLines(whereLive: boolean): readonly string[] {
  return whereLive ? [...PRO_LADDER_LINES.slice(0, -1), 'Pattern Explorer and the Budget Planner', PRO_WHERE_LINE] : PRO_LADDER_LINES;
}
/** The same ladder, Free's side. */
export const FREE_LADDER_LINES = [
  `Your log: the last ${LADDER.logDays} days`,
  `${LADDER.trackedFree} tracked numbers in your own states`,
  `Search in your own state, the last ${LADDER.searchDays} days`,
  `Today's All-Day six at ${FREE_TIME.allday} Eastern`,
  'Every state\'s results, and the graded record',
] as const;
