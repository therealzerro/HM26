/**
 * Every word of the Triple Board Signal on the member screens. `title`, `pro` and `free` are the ruled lines (MKT-87 and
 * Ledger 2026-12-16, 9:57 AM). The rest was written under the operator's "free reign" of 2026-12-16 and is flagged to Ledger.
 * Rules it keeps: no timer, no "likelier", no count of triples that matched, nothing untrue about what Free can see.
 */
import { FREE_TIME } from './openTimes';

export const TRIPLE_COPY = {
  title: 'TRIPLE BOARD SIGNAL',
  pro: 'One exact order posted on all three boards today.', proMany: '{n} exact orders posted on all three boards today.',
  free: 'One exact order is on all three boards today. Pro sees which.', freeMany: '{n} exact orders are on all three boards today. Pro sees which.',
  near: 'It is one of the six on the All-Day board you can see now.', nearMany: 'They are among the six on the All-Day board you can see now.',
  button: 'See which one with Pro', buttonMany: 'See which ones with Pro', slim: 'See which',
  rare: 'Posted on {d} of the {of} days with three full boards, {from} through yesterday.',
  open: 'Open this number', place: '{place} on the {board} board', covered: 'Covered. Pro opens this.',
  sheet: {
    near: 'You have the six. Pro sees which one is on all three.', nearMany: 'You have the six. Pro sees which {n} are on all three.',
    head: 'Three boards. One number on all of them. Pro sees which.', headMany: 'Three boards. {n} numbers on all of them. Pro sees which.',
    opens: 'What Pro opens today',
    number: 'The number on all three boards, and its place on each', numberMany: 'The {n} numbers on all three boards, and their places on each',
    midday: `The whole Midday board now. Free gets it at ${FREE_TIME.midday} Eastern.`,
    evening: `The whole Evening board now. Free gets it at ${FREE_TIME.evening} tomorrow.`,
    plain: 'A number on all three boards is no likelier to be drawn than any other.',
    also: 'Also in Pro: Pattern Explorer, the Budget Planner and the full record back to April 9, 2026.',
  },
  yesterday: { head: "YESTERDAY'S TRIPLE", headMany: "YESTERDAY'S TRIPLES", line: 'Pro had it before the draws yesterday. Free sees it today.', lineMany: 'Pro had them before the draws yesterday. Free sees them today.', button: 'See Pro' },
  number: 'On all three boards this day',
  // After grading: the mark on the Results day view and calendar. A day either had one or not; never how many matched.
  past: { day: 'Triple Board Signal', legend: 'A Triple Board Signal was posted this day' },
} as const;
/** One line for one, another for more. */
export const nth = (n: number, one: string, many: string): string => (n === 1 ? one : many).replace('{n}', String(n));
