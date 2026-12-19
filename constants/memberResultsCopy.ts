/**
 * M5-R (Ledger 2026-12-15 7:39 PM, part C) — every word on the web app's Results tab.
 * Ledger's strings are word for word. The few that the order did not give are marked MINE and flagged in the report.
 * Describe, never rank: no "most", no count-ordered wording, no timer, nothing about prizes or odds.
 */
export const RESULTS_COPY = {
  title: 'Pick 3 Results',
  // The same lines in the phone app, which keeps the app's own voice (no game name, no "lottery"). MINE.
  phone: { title: 'Results', allH: 'Results: All States', lottery: 'State', foot: 'Results are entered by hand from published results.' },
  chooseState: 'Choose your state',
  allOf: 'All {State} results',
  quick: { all: 'All states', search: 'Search a number', past: 'Past results', matches: 'Matches' },
  table: ['State', 'Latest', 'Drawn'], find: 'Find a state', recent: 'Recent', us: 'United States', canada: 'Canada',
  noState: 'No state by that name.',                                   // MINE
  crumb: 'Results', byState: 'By state',
  stateH: '{State} {Game} results',
  mine: 'Your state',                                                  // MINE; adding one: constants/myStatesCopy.ts
  notIn: 'Not in yet.',
  next: 'Next drawing: {name}, {time}', nextOne: 'Next drawing: {time}',   // SEO part 3: only where the lottery's own page gave every draw's time
  links: { past: 'Past Results', calendar: 'Calendar', search: 'Search this number' },
  last7: 'Last 7 days',
  foot: 'Results are entered by hand from published results. Check your ticket with your state lottery.',
  trace: '{digits}: drawn {n} times here', traceOne: '{digits}: drawn 1 time here',
  every: 'Every draw of {digits}', replay: 'Replay', close: 'Close',
  asDrawn: 'As drawn', sorted: 'Sorted',
  pastH: '{State} {Game} past results',                                // MINE
  calH: '{State} {Game} calendar',                                     // MINE
  monthBefore: '{Month}',
  openedDay: 'Opened from the calendar',                               // MINE
  noRows: 'No result on record for this month yet.',                   // MINE
  weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  allH: 'Pick 3 Results: All States',
  checks: { us: 'United States', canada: 'Canada', dashes: 'Separate numbers with dashes', compact: 'Compact table' },
  chips: { doubles: 'Doubles', triples: 'Triples', multi: 'Drawn in 2+ states' }, chipMatches: 'Matches',
  // M5-R2 4b, word for word
  legend: { straight: 'Straight match, exact order', box: 'Box match, any order' },
  clustersH: 'Drawn in 2+ states', clustersNone: 'No number was drawn in more than one place this day.',   // second MINE
  board: "Today's board", boardOf: 'Board of {day}',                   // "Board of" MINE
  cols: { lottery: 'Lottery', midday: 'Midday', evening: 'Evening' },
  // WEBAPP-UI-3 item 2 (Ledger 12/18): one compact chip beside "By state".
  live: 'Live · {n} of {m} in', allIn: 'All {m} in', short: '{n} of {m} in',                               // short MINE: a past day with a draw never entered
  graded: 'Graded {day}',
  liveHint: 'Go to the newest draw',                                                                    // MINE, read aloud only
  matchesH: 'Matches', matchesNone: 'No match on this day.',           // M5-R2 3d
  matchesWait: 'No match on the draws graded. More draws today.',   // Ledger 12/16; the day is not over
  tableNote: 'This table shows what was drawn. It does not show what will be drawn.',
  pickDay: 'Choose a day',                                             // MINE
  filter: 'Filter', done: 'Done', clearFilters: 'Clear filters',          // WEB-2 section 1 (Ledger 12/16 1:36 PM: one "Filter" button)
} as const;
