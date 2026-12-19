/**
 * HOME-GRADED-1 (Ledger 12/18 3:20 PM ET): the words of Home's graded card. The lines are Ledger's, word for word, except where marked MINE.
 * No count of matches on this card, in any form (R-A). "Pick 3" stands here by that order, as the name of the draws checked against.
 */
export const GRADED_COPY = {
  title: "Yesterday's six, put to the test",
  titleDay: "{weekday}'s six, put to the test",   // MINE: yesterday is not fully graded yet, so the day before stands in under its own name
  subOn: 'Scored before the first draw. Checked against every Pick 3 draw in 42 states and provinces.',
  subLate: 'Scored, then checked against every Pick 3 draw in 42 states and provinces.',
  kind: { straight: 'Straight', box: 'Box' },
  spotExact: '{n} came in exact order in {draw}.',
  spotAny: '{n} came in any order in {draw}.',
  line: 'Every number is weighed on four measures before it makes the board.',
  how: "See how it's scored",
  offer: 'Pro sees Midday and Evening before the draws. 7 days free, no card.',
  // The sheet. The four names and their lines are the app's ruled ones (HOME_COPY.readings, readingLines, scoreNote).
  /** WEBAPP-UI-3 item 6, word for word: under the title, in the sheet the button opens. */
  notRandom: 'Not random. Each of the six is a HitMaster ZK6 pick: scored on four measures across the Pick 3 draws of 42 states and provinces, then ranked.',
  full: 'See the full record',
  /** RUN-ALL-1: Home's slim button. The two counts are the ONE in-app exception to R-A (the operator, 12/18 10:53 PM): never public, never in mail or a caption. */
  button: { title: "Yesterday's results", titleDay: "{weekday}'s results", box: '{n} box', straight: '{n} straight', none: 'graded' },   // titleDay MINE; since BEST-BOARD-1 the two titles stand only on a day with no match on any board
  // The sheet. The four names and their lines are the app's ruled ones.
  sheetTitle: "How it's scored",                                              // MINE
  sheetSum: 'Each measure is read from 0 to 100. Together the four make one ZK6 score.',   // MINE
  notPrediction: 'Analysis, not a prediction.', close: 'Close',
} as const;
