/**
 * MKT-108 M5 stage 3 — every word on the member web screens (signed in).
 *
 * MEMBER HOME: FINAL COPY, Ledger 2026-12-14 ("Nothing else on the member home").
 * Do not add or reword a home line without a ruling. Tier names are Free and Pro only.
 * Rank reads "1st … 6th" (posted order), never "top" or "best" (wording rule B4).
 *
 * INNER SCREENS (Results, Boards, Our record): DRAFT, not ruled yet.
 */
export const HOME_COPY = {
  tab: 'Home',
  account: 'Account', // top bar, not part of Ledger's home list: the only way to the account page and sign-out
  // 1. status line
  statusFree: "You're on Free.", statusPro: "You're on Pro.",
  // 2. your state
  stateHeading: '{State} {Game}',
  stateLink: 'All {State} results',
  partLabel: { midday: 'Midday', evening: 'Evening' },
  // 3. today's board
  freeHeading: "Today's All-Day board",
  freeBefore: "Today's All-Day board posts at 8:45 AM Eastern.",
  freeUnder: 'The Midday and Evening boards open to Free after their draws. Pro has all three now.',
  seePro: 'See Pro',
  proHeading: "Today's boards",
  proBefore: "Today's boards post at 8:30 AM Eastern.",
  tabs: { midday: 'Midday', evening: 'Evening', allday: 'All-Day' },
  noBoard: 'No board was posted today.',
  posted: ['1st', '2nd', '3rd', '4th', '5th', '6th'],
  // 4. yesterday (same rule as the site's proof line)
  yesterday: 'Yesterday: {number} drew {how} in {State} {Part}.',
  how: { straight: 'straight', box: 'in any order' },
  yesterdayNone: "Yesterday's board is graded on the record.",
  recordLink: 'Our record',
  // 5. tools (plain names; the old screen names do not show on the web)
  tools: { results: 'Results', boards: 'Boards', numbers: 'My numbers', record: 'Our record', check: 'Check a number', learn: 'How to read a board' },
  checkTag: '1 a day',
  proTools: { patterns: 'Pattern Explorer', budget: 'Budget Planner' },
  proTag: 'Pro',
  // 6. foot of the screen, always
  foot: 'Every combination is equally likely on every draw. A board is what we post, not a prediction.',
  // not in Ledger's list: shown only when the screen cannot load
  loadFailed: 'We could not load your boards. Try again.',
  retry: 'Try again',

  // ── INNER SCREENS — DRAFT ──
  board: { allday: 'All-Day board', midday: 'Midday board', evening: 'Evening board' },
  covered: {
    allday: 'Opens for Free at 8:45 AM Eastern.',
    midday: 'Opens for Free at 4:30 PM Eastern.',
    evening: 'Opens for Free at 8:30 AM Eastern the next day.',
  },
  coveredPro: 'Open now in Pro.',
  none: 'No board was posted this day.',
  straight: 'exact order', box: 'any order',
  session: { midday: 'midday', evening: 'evening' },
  nav: { home: 'Home', results: 'Results', replay: 'Boards', record: 'Our record', account: 'Account' },
  // TRACK RECORD
  recordTitle: 'Our record',
  recordSub: 'Every match on our boards, graded against the draws. A board set after a draw has closed is not counted for that draw.',
  recordNone: 'No match in the period shown.',
  windowFree: 'Free shows the last 45 days. Pro has the full record back to April 9, 2026.',
  windowPro: 'The full record back to April 9, 2026.',
  // RESULTS
  resultsTitle: 'Results',
  resultsNone: 'No result on record for this day yet.',
  part: { midday: 'Midday draws', evening: 'Evening draws' },
  // PAST BOARDS
  replayTitle: 'Boards',
  replayMatches: 'Matches that day',
  replayNoMatch: 'No match that day.',
  earlier: 'Earlier day', later: 'Later day',
  equal: 'Every combination is equally likely on every draw. Rank and order are how we post a board.',
} as const;
