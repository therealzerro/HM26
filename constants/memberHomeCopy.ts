import { FREE_TIME, PRO_TIME } from './openTimes';

/**
 * MKT-108 M5 stage 3 — every word on the member web screens (signed in).
 *
 * MEMBER HOME: FINAL COPY, Ledger 2026-12-14 ("Nothing else on the member home").
 * Do not add or reword a home line without a ruling. Tier names are Free and Pro only.
 * Rank reads "1st … 6th", never "top" or "best" (wording rule B4).
 *
 * EVERY OTHER LINE HERE IS RULED TOO: Ledger's rulings on the stage 3b report,
 * 2026-12-14 (docs/m5_stage3b_ledger_rulings.md): the draft strings approved as
 * written, except the lines that file changes. Lines still marked DRAFT below were
 * drafted then and are now approved. Do not reword any line without a ruling.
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
  freeBefore: `Today's All-Day board opens at ${FREE_TIME.allday} Eastern.`,
  // OPEN-TIMES-1 (Ledger 12/19 5:25 AM): `pro`, `free` and `both` are Ledger's; the rest is MINE.
  opening: {
    pro: `Today's boards open at ${PRO_TIME} in the app.`, free: `Today's boards open at ${FREE_TIME.allday} in the app.`,
    both: `Pro: ${PRO_TIME} · Free: ${FREE_TIME.allday}`,
    left: 'Opens in {t}', now: 'Opening now', tile: 'ZK6 score', tiles: 'Six covered numbers', scores: 'Six covered numbers. ZK6 scores, in order: {list}',
  },
  freeUnder: 'The Midday and Evening boards open to Free after their draws. Pro has all three now.',
  seePro: 'See Pro',
  proHeading: "Today's boards",
  // Waiting lines (rulings item 1): each is true whenever it shows. Which one shows is decided by
  // lib/memberData.ts waitingLine(), from what the server says about today's boards.
  proNotYet: "Today's boards are not posted yet.",
  freeNotYet: "Today's board is not posted yet.",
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
  proTools: { patterns: 'Pattern Explorer', budget: 'Budget Planner' },
  proTag: 'Pro',
  // 6. foot of the screen, always
  foot: 'Every combination is equally likely on every draw. A board is what we post, not a prediction.',
  // not in Ledger's list: shown only when the screen cannot load
  loadFailed: 'We could not load your boards. Try again.',
  // M5-REVIEW (2026-12-15): Home showed the classic app's loading phrases ("oracle", "conviction", "hits"), never ruled
  // for members. These two are plain and claim nothing. UNRULED: flagged to Ledger.
  loading: ['⚡ Loading today\'s board…', '⚡ Checking today\'s draws…'],
  retry: 'Try again',
  // P5 (Ledger 2026-12-15 4:26 PM), word for word. `sinceOne` is the same line for one board.
  visit: {
    first: "We grade these after tonight's draws.",
    proOn: 'Pro is on, through your Facebook subscription.',   // the line's first words are Ledger's; the rest is MINE
    homeScreen: 'Add HitMaster to your home screen', dismiss: 'Dismiss',
    since: 'Since you were last here: {n} boards graded.', sinceOne: 'Since you were last here: 1 board graded.',
  },

  // LAUNCH-1 section 4 and M5-R2 section 3c, word for word. Lines marked MINE were not given and are flagged.
  saw: {
    title: 'Yesterday, as Pro saw it', titleDay: '{day}, as Pro saw it',
    proSaw: '{board} board. Pro saw it before the draws.',   // only of a board on time for every draw it covers (ONTIME-1); any other is named alone
    noMatch: 'No match', notGraded: 'Not graded yet', covered: 'Covered',          // MINE
    week: 'The last 7 days', recent: 'Seven recent days', none: 'No board was posted this day.', open: 'Open the board',   // MINE
    loading: 'Loading the board', failed: 'This board could not be loaded. Try again.',       // MINE
    record: { head: 'Boards graded: {n}', straight: 'Straight matches', box: 'Any-order matches', none: 'No-match signals',
      // `built`: Ledger's line read "No board is built with..."; three could have been, and they are not counted.
      through: 'Through {date}.', built: "No board counted here was built with its own draw's result.", line: 'Matching numbers come up at about the rate chance gives. Every result is shown either way.' },
  },

  // The last posted boards, kept on Slates until today's are written (operator, 2026-12-16). All MINE, flagged to Ledger.
  held: {
    graded: 'Board of {day}, graded', waiting: 'Board of {day}',
    soonFree: `Today: Pro has all three boards at ${PRO_TIME} Eastern. The All-Day board opens to Free at ${FREE_TIME.allday}.`,
    soonPro: `Today's three boards open at ${PRO_TIME} Eastern.`,
    eveningLine: `Opens to Free at ${FREE_TIME.evening} today`,
    matches: 'Matches, {day}', feed: 'Match feed · every board, {day}', none: 'No match on this day.',
  },

  // ── INNER SCREENS — DRAFT ──
  board: { allday: 'All-Day board', midday: 'Midday board', evening: 'Evening board' },
  covered: {
    allday: `Opens for Free at ${FREE_TIME.allday} Eastern.`,
    midday: `Opens for Free at ${FREE_TIME.midday} Eastern.`,
    evening: `Opens for Free at ${FREE_TIME.evening} Eastern the next day.`,
  },
  coveredPro: 'Open now in Pro.',
  coveredProSoon: `Opens for Pro at ${PRO_TIME} Eastern.`,   // before Pro's own opening
  none: 'No board was posted this day.',
  straight: 'exact order', box: 'any order',
  session: { midday: 'midday', evening: 'evening' },
  // CHECK A NUMBER. Lines marked (Ledger) are ruled wording (rules B1, B2, 2026-12-14); the rest is DRAFT.
  checkTitle: 'Check a number',
  checkLabel: 'Three digits',
  checkButton: 'Check',
  checkBad: 'Enter three digits, 0 to 9.',
  scoreLabel: 'ZK6 score', // (Ledger) B1: never "energy"
  scoreNote: 'A ZK6 score describes how a combination sits in past draws. It does not measure how likely it is to be drawn.', // (Ledger) B1
  onBoard: "On today's {board} board", // (Ledger) B2
  notOnBoards: 'Not on a board open to you today.', // (Ledger) rulings item 4: the same line for a covered board and for none
  boardName: { allday: 'All-Day', midday: 'Midday', evening: 'Evening' },
  // The four readings: names and the one line under each are RULED (rulings item 9). Plain figures only:
  // no colour scale, no adjective, no word for high or low.
  readings: { box: 'Set history', pburst: 'Position pairs', co: 'Pairs together', dgc: 'Draw spacing' },
  readingLines: {
    box: 'How often these three digits were drawn in any order.',
    pburst: 'How often its digit pairs were drawn in the same positions.',
    co: 'How often its digit pairs were drawn in the same draw.',
    dgc: 'How evenly spaced its past draws are.',
  },
  // From draws on record, always shown (phone review, change 1b). Counts only; pastNote goes under them.
  drawn30: 'Drawn {n} times in the last 30 days across every state we track, in any order.',
  latest30: 'Latest: {date}, {State} {Part}, drew {digits}.',
  none30: 'Not drawn in the last 30 days in any state we track.',
  // No limit line: the one-a-day limit was dropped for launch (Ledger 2026-12-14, ruling 3). The check is open to every signed-in member.
  checkFailed: 'We could not check that. Try again.',
  // CHECK A NUMBER in the app's form (restore step 7) — DRAFT labels around the ruled lines above.
  check: {
    title: '🔍 Signal Check', sub: 'Look up the ZK6 signal for any three digits.', placeholder: 'e.g. 472',
    scoreUnit: 'ZK6 score', setKey: 'set: {set}',
    statDrawn: 'drawn in\n30 days', statLatest: 'latest\ndraw', statState: 'where',
    sectionBoards: 'ON THE BOARDS', sectionReadings: 'THE FOUR READINGS', sectionRecord: 'FROM DRAWS ON RECORD',
    // Function D (Pro): counts over the full record. Counts and past draws only.
    sectionLong: 'FULL RECORD · SINCE {date}', statAll: 'drawn on\nrecord', statSince: 'draws on record\nafter it', statLast: 'last seen',
    longLine: 'Drawn {n} times in {draws} draws on record since {date}, in any order.',
    longNone: 'Not drawn since {date} in any state we track.',
    sectionPairs: 'ITS DIGIT PAIRS', pairLine: 'draws holding both digits', pairLast: 'latest {date}', pairNone: 'none on record',
    share: '📤 Share this analysis',
    shareText: 'ZK6 Signal Check · {digits}\n{lines}\n\nEvery combination is equally likely on every draw.\n— HitMaster ZK6',
    shareScore: 'ZK6 score {score}',
    back: 'Close',
  },
  // MY NUMBERS — DRAFT
  numbersTitle: 'Saved numbers',
  numbersSub: 'Keep the numbers you follow. This list is saved on this device.',
  numbersEmpty: 'No numbers yet. Add one above.',
  addLabel: 'Three digits', noteLabel: 'Note (optional)', addButton: 'Add',
  addBoard: "Add today's {board} board",
  addedSome: 'Added {n}.', addedNone: 'Already on your list.',
  remove: 'Remove', removeLabel: 'Remove {number}',
  full: 'Your list is full. Remove one to add another.',
  drewExact: 'Drew straight in {State} {Part}, {date}.',
  drewAny: 'Drew in any order in {State} {Part}, {date}.',
  drewWindow: 'Draws shown are from {State} in the last 7 days.',
  saveFailed: 'We could not save your list on this device.',
  // HOW TO READ A BOARD — DRAFT, except lines marked (ruled), which are copied from text already ruled for the site or the home.
  // P3 3.2: the not-found page. NOT RULED word for word: flagged.
  notFoundTitle: 'That page is not here.', notFoundLine: "Today's board is, though.", notFoundHome: 'Go to Home',
  learnTitle: 'How to read a board',
  learn: [
    { h: 'What a board is', p: [
      'A board is six three-digit numbers we post before the draws.',
      'There are three boards a day: All-Day, Midday and Evening. The All-Day board is graded against every draw that day. The Midday and Evening boards are graded against the draws in their part of the day.',
    ] },
    { h: 'Posted 1st to 6th', p: [
      'The six are listed in the order our engine ranked them, 1st to 6th. The rank is ours. It does not make any combination more likely to draw. Every combination is equally likely on every draw.', // (Ledger) rulings item 8
    ] },
    { h: 'When each board opens', p: [
      `Pro: all three boards at ${PRO_TIME}. Free: the All-Day board at ${FREE_TIME.allday}.`,   // (Ledger) OPEN-TIMES-1 section 7
      `The Midday and Evening boards open to Free after their draws: Midday at ${FREE_TIME.midday} the same day, Evening at ${FREE_TIME.evening} the next day. All times are Eastern.`,
    ] },
    { h: 'How a board is graded', p: [
      'Straight match: our number came up in the exact order drawn.', // (ruled, site)
      'Box match: the same three digits came up in any order.', // (ruled, site)
      'Midday and evening are the two parts of the day a state draws in. Some states draw more than once in each.', // (ruled, site)
      'Matches and misses are both kept and both shown.', // (ruled, site)
    ] },
    { h: 'The ZK6 score', p: [
      'A ZK6 score describes how a combination sits in past draws. It does not measure how likely it is to be drawn.', // (ruled, B1)
    ] },
    { h: 'What a board is not', p: [
      'We do not sell tickets. We are not part of any state or provincial lottery. We do not promise an outcome, and nothing here is financial advice.', // (ruled, site)
      'Counts show what was drawn. They do not show what will be drawn.', // (ruled, site)
    ] },
  ],
  // PATTERN EXPLORER (Pro) — DRAFT, except pastNote (ruled, site). Rule B6: counts and past matches only.
  patternTitle: 'Pattern Explorer',
  patternSub: 'Look up any three digits in the draws on record.',
  patternButton: 'Look up',
  patternWindow: { d30: 'Last 30 days', d90: 'Last 90 days', all: 'Full record' },
  patternSpan: '{from} to {to}',
  patternDrawn: 'Drawn {n} of {total} draws on record, in any order.',
  patternOrders: 'Each order drawn',
  patternStreams: 'Where it was drawn',
  patternLast: 'latest {date}',
  patternAppear: 'Latest draws',
  patternAppearCap: 'Showing the newest {shown} of {n}.',
  patternNone: 'Not drawn in this period.',
  patternBoards: 'On our boards',
  patternBoardLine: '{date}: {posted} on the {board}, {State} {Part} drew {digits} ({how}).',
  patternBoardsNone: 'No match on our boards in this period.',
  patternTimes: '{n} times', patternOnce: '1 time',
  pastNote: 'Counts show what was drawn. They do not show what will be drawn.', // (ruled, site)
  patternFailed: 'We could not look that up. Try again.',
  // PATTERN EXPLORER in the app's form (restore step 8). The app's own strings (app/pattern-explorer.tsx,
  // components/analytics/*), except where a ruled member line takes their place, and "in window" reads
  // "in this period" (the member word rule bans the letters w-i-n at the start of a word). UNRULED as member copy.
  // CTA-2 item 10: the Counts tab of Pattern Explorer. The label over it is Ledger's (lib/countTools.ts COUNT_LABEL). LEDGER CHECK (the rest).
  counts: {
    tab: '🧮 Counts', state: 'State', change: 'Change state', close: 'Close', window: '{n} draws on record, {from} to {to}', none: 'No draw on record yet.',
    after: 'What came after the last result', afterLast: 'Last result: {digits}, {when}.', afterOnce: 'Drawn once before, in any order:', afterTimes: 'Drawn {n} times before, in any order:',
    afterNone: 'Not drawn here before, in any order, since {from}.', then: 'then {when}',
    digits: 'When each digit was last drawn', today: 'today', yesterday: '1 day ago', daysAgo: '{n} days ago', notOnRecord: 'not on record',
    doubles: 'Doubles', triples: 'Triples', drawnOf: '{n} of {all} drawn since {from}, in any order.', notDrawn: 'Not drawn in that time',
    pairs: 'Pairs drawn together, last 30 days', pairsNote: '{n} draws. Each figure is how many draws held both digits. A digit with itself: draws that held it twice or more.',
    thisDate: 'This date in past years', thisDateNone: 'The record here starts {from}. Earlier years appear once it is a year old.',
  },
  patterns: {
    tabFootprint: '🔎 Footprint', tabFrequency: '📊 Frequency',
    inputLabel: '3-digit pattern', placeholder: 'e.g. 146', search: 'Search',
    observed: 'Times drawn', across: 'Across {n} draws in this period · {from} to {to}',
    orders: 'Orders it was drawn in', streams: 'States it was drawn in', last: 'last {date}',
    appearances: 'Each draw, by date', appearNone: 'No appearances in this period.', appearCap: 'Showing newest {shown} of {n}.',
    empty: 'Enter any 3-digit pattern to see its full appearance history across all tracked jurisdictions.',
    loading: 'Loading drawing history…', failed: 'Could not load drawing history. Tap to retry.',
    sets: 'Sets', pairs: 'Pairs', allSessions: 'All sessions', session: { midday: 'midday', evening: 'evening' },
    mult: { all: 'all', singles: 'singles', doubles: 'doubles', triples: 'triples' },
    pairMode: { any: 'Any position', front: 'Front (1st+2nd)', split: 'Split (1st+3rd)', back: 'Back (2nd+3rd)' },
    sort: { observed: 'Most observed', ratio: 'Ratio', gap: 'Longest gap' },
    windowLine: '{n} draws in this period · expected = draws × per-draw probability',
    col: { pattern: 'pattern', obs: 'obs', exp: 'exp', vs: 'vs expected', gap: 'gap (draws)' }, never: 'never',
  },
  // STEP 9 — Learn, Budget Planner and Account in the app's form. Labels only; every sentence shown on those
  // screens is ruled text that already exists (learn, BUDGET_COPY, MEMBER_COPY, ACCOUNT_EXTRA_COPY). UNRULED labels.
  step9: {
    learnHeader: 'Learn Center', allTopics: 'All Topics',
    budgetLabel: '💰 BUDGET PLANNER', budgetBoard: 'BOARD',
    profile: 'Your Profile', id: 'ID: {id}', planFree: 'Free', planPro: '♛ Pro',
    secPlan: 'YOUR PLAN', secState: 'YOUR STATE', secHistory: 'HISTORY', secFollow: 'FOLLOWED STATES', secDisplay: 'DISPLAY', secWords: 'WORDS WE USE', secAccount: 'ACCOUNT',
    clear: 'CLEAR', appearance: 'Appearance', followDevice: 'Follows your device',
    modes: { system: 'System', light: 'Light', dark: 'Dark' },
    rowPrivacy: 'Privacy Policy', rowTerms: 'Terms of Service', rowHelp: 'Contact Support', rowOut: 'Sign Out',
    footer: 'HITMASTER ZK6',
  },
  // NUMBER DETAIL — DRAFT, except scoreLabel / scoreNote (ruled, B1) which it reuses.
  detailPlace: 'Posted {place} on the {board}, {date}.',
  detailMissing: 'That number is not on a board you can see.',
  detailReadings: 'The four readings',
  detailMatches: 'Matches that day',
  detailMatchLine: '{State} {Part} drew {digits} ({how}).',
  detailNoMatch: 'No match that day.',
  detailNotGraded: 'This board is graded after its draws.',
  detailAdd: 'Add to My numbers', detailAdded: 'Added to My numbers.', detailHave: 'Already on your list.',
  detailPattern: 'Look it up in Pattern Explorer',
  detailSite: 'See every draw of {number}',
  // In-app list behind that control (Ledger 2026-12-15 5:48 PM). NOT RULED word for word: flagged.
  draws: { title: 'Every draw of {number}', sub: 'last 30 days · any order · every state we track', none: 'Not drawn in the last 30 days.', one: 'Drawn once in the last 30 days.', many: 'Drawn {n} times in the last 30 days.', noNumber: 'No number to look up',
    // CTA-2 item 2, the server's own search. LEDGER CHECK (wording).
    subIn: '{place} · any order · since {date}', everyState: 'Every state', noneIn: 'Not drawn in that time.', oneIn: 'Drawn once.', manyIn: 'Drawn {n} times.', newest: 'The newest {n} are listed.', needState: 'Any order', chooseState: 'Choose your state to search it', everyTitle: 'Search every state' },
  detailBack: 'Back to the board',
  nav: { home: 'Home', results: 'Results', replay: 'Boards', record: 'Our record', account: 'Account' },
  // TRACK RECORD
  recordTitle: 'Our record',
  recordSub: 'Every match on our boards, graded against the draws.',
  recordNone: 'No match in the period shown.',
  windowFree: 'Free shows the last 45 days. Pro has the full history.',
  windowPro: 'The full history of the record.',
  // RESULTS
  resultsTitle: 'Results',
  resultsNone: 'No result on record for this day yet.',
  part: { midday: 'Midday draws', evening: 'Evening draws' },
  // PAST BOARDS
  replayTitle: 'Boards',
  replayMatches: 'Matches that day',
  replayNoMatch: 'No match that day.', // only for a fully graded day
  replayNotGraded: "Graded after today's draws.", // a day still in progress (phone review, change 4)
  earlier: 'Earlier day', later: 'Later day',
  equal: 'Every combination is equally likely on every draw. Rank and order are how we post a board.',
  // RESULTS, TRACK RECORD, REPLAY (M5 restore step 5) — the app's three screens. NOT RULED LINE BY LINE: written on
  // the operator's 2026-12-15 best-judgement direction. The app's words are kept where they fit the member voice.
  // Left out against the app: the match-rate percent and the day-streak chip on Results (rule 3 / plan 5a).
  ledger: {
    titleA: 'Results ', titleB: 'Ledger',
    draws: '{n} draws', mine: 'your states',
    today: 'Today', yesterday: 'Yesterday', earlier: '◀ Earlier', later: 'Later ▶',
    search: 'Search state or digits…', clusters: 'Clusters',
    section: '{PART} DRAWS', sectionCount: '— {n} results',
    badge: '🎯 ZK6 MATCH · ', replay: 'Replay',
    shareLine: '🎯 ZK6 MATCH · {digits} · {how} · {state} {part} · {date}',
    shareTags: '#HitMasterZK6 #DataIntelligence', copied: 'Copied.',
    empty: 'No draws found',
    noCluster: 'No draws to cluster', orders: 'Orders drawn: ', clusterDraws: '{n} drawn', clusterMatch: '🎯 {n} MATCHED',
    comingUp: '☀️  COMING UP', comingLine: "Today's boards are graded as the draws come in.",
    nothing: '📅  NO MATCH', nothingLine: 'No match on our boards on this date.', last7: 'Matches on {n} of the last 7 days.',
    notInRecord: 'Our boards for this date are outside the record open to you.',
    summaryNone: '🎯 No matches yet', summaryNoneSub: 'Matches appear here as draws come in.', summary: '🎯 MATCHES · {day}',
    statsSession: 'Session breakdown', statsMid: '☀️ Midday', statsEve: '🌙 Evening',
    totals: 'Totals', totalDraws: 'Total draws', zk6Matches: '🎯 ZK6 matches',
    states: 'States shown', record: 'Verified Track Record', replayAll: 'Replay · past boards',
  },
  record: {
    title: 'Verified Track Record', sub: '{period} · verified signal matches, draw-by-draw',
    last: 'last {n} days', full: 'full record', all: 'ALL', allScopes: 'All',
    matches: 'MATCHES', straight: 'STRAIGHT', box: 'ANY ORDER', days: 'DAYS',
    across: 'Across {n} states · {period}',
    none: 'No verified matches {period}', noneFor: ' for {board}', noneSub: 'Matches appear here as our boards match real draws.',
    
    drew: 'Drew {digits} in {state} {part}',
    dayOne: '1 match', dayMany: '{n} matches', noMatch: 'No match',
    foot: 'verified daily · {date}',
    table: ['Date', 'Number', 'Match', 'Board', 'Posted', 'Drew', 'State', 'Draw'], // P6: the head row at 1024 px and wider
    loading: ['🧾 Pulling verified matches…', '🧾 Cross-checking against draws…', '🧾 Sorting the receipts…'],
  },
  replay: {
    title: 'Replay', sub: '{period} · ZK6 signals vs actual draws',
    period: '{from} – {to}', last7: 'Last 7 days',
    one: '1 match', many: '{n} matches', zero: '0 matches',
    drew: 'Drew: ', more: ' · +{n} more', noDraws: 'No draws recorded for this board yet.',
    empty: 'No boards in these 7 days',
    earlier: '◀ Earlier 7 days', later: 'Later 7 days ▶',
    loading: ['⏪ Rewinding the tape…', '⏪ Pulling the boards…', '⏪ Cross-checking draws…', '⏪ Stitching matches to signals…'],
  },
  // NUMBER BOOK (M5 restore step 6) — the app's Number Book. NOT RULED LINE BY LINE (operator's 2026-12-15
  // best-judgement direction). A draw of a saved number reads DRAWN, not MATCH: a match is a board's.
  // Left out against the app: the "what's next" card and its tier line (rule 2).
  book: {
    title: 'My Numbers',
    subLists: '{l} lists · {n} numbers', subOne: '1 list · {n} numbers', subDrawn: ' · {d} drawn (30d)',
    new: 'New',
    sample: 'Try a sample list',
    sampleName: 'Sample list', sampleNote: 'sample',
    myLists: 'MY LISTS', savedSlates: 'SAVED SLATES',
    count: '{n} numbers', countOne: '1 number',
    savedMeta: '{n} signals · saved slate',
    learn: 'Learn Center', learnSub: 'How to read a board',
    back: 'My Numbers', add: 'Add', fromSlate: 'From Slate',
    allStates: 'All states',
    activity: '30-DAY ACTIVITY', activityLine: 'Drawn {n} times across {k} of your numbers', activityOne: 'Drawn once',
    last: ' · latest: {state} {part} {when}',
    today: 'today', yesterday: 'yesterday', ago: '{n}d ago',
    emptyTitle: 'No numbers saved yet', emptySub: 'Add the numbers you want to follow.', emptyAdd: 'Add your first number',
    drawnOne: 'DRAWN', drawnMany: '{n}× DRAWN', history: '  Full history →',
    noNote: 'No note',
    saved: 'Saved {date}', lockNote: 'Saved slate record. These signals are fixed and cannot be changed.',
    createTitle: 'Create New List', namePh: 'List name (e.g. NY Evening)', statesAll: 'States: all (tap to choose)', statesSome: 'States: {list}',
    create: 'Create List', cancel: 'Cancel', save: 'Save',
    statesTitle: 'List States', statesSub: 'Tag this list to the states you follow. Leave empty for all states.',
    addTitle: 'Add Number', digitsPh: '3 digits', notePh: 'Note (optional)', addNumber: 'Add Number',
    deleteTitle: 'Delete list?', deleteSub: 'This cannot be undone.', delete: 'Delete',
    slateNote: 'ZK6 {place}',
    slateNone: 'No {board} board is open to you today.', slateHave: "All of today's signals are already in this list.", slateAdded: 'Added {n}.',
    listsFull: 'Your lists are full. Delete one to add another.',
  },
  // WEBAPP-UI-1 note 2 (Ledger 12/18 1:00 AM): one tab, My Numbers. Names, order and the tracked meter are Ledger's; lines marked MINE are not.
  mine: {
    add: 'Add a number', playing: 'PLAYING', tracking: 'TRACKING', saved: 'SAVED',
    addSub: 'Type three digits, then choose.',                                                      // MINE
    play: 'I played it', playSub: 'Logs it for a draw. The result grades it.',                        // MINE
    track: 'Track it', trackSub: 'You see here when it is drawn.',                                    // MINE
    save: 'Save it', saveSub: 'Keeps it in your list.',                                               // MINE
    savedLine: 'Saved on this phone.', savedLineWide: 'Saved on this device.',                        // "phone" only where it is one
    noPlays: 'No play logged for today.', allPlays: 'All plays',                                      // MINE
    playsFree: (days: number) => `Free shows the last ${days} days. Pro shows every play.`,            // MINE
    trackedFree: (n: number, free: number, pro: number) => `${n} of ${free} tracked. Pro tracks ${pro}.`,
    trackedPro: (n: number, pro: number) => `${n} of ${pro} tracked.`,
    playsFailed: 'Your plays could not be loaded.',                                                 // MINE
    noSaved: 'No saved numbers yet.', newList: 'New list', done: 'Saved.', have: 'Already saved.',      // MINE
    full: 'Your list is full. Remove one first.',                                                     // MINE
  },
  // NUMBER SHEET (M5 restore step 4) — the app's number sheet (INTEL / PAIRS / ACTION). NOT RULED LINE BY LINE:
  // written on the operator's 2026-12-14 best-judgement direction. No heat word, no "best", no pay figure, no
  // commentary on a pair; the pair figures wait for a server function the operator has not approved yet.
  sheet: {
    title: 'POSTED {place}  ·  ZK6',
    posted: '⚡ POSTED {place}',
    anyOrder: 'ANY ORDER',
    postedAt: 'Posted',
    tabs: { intel: 'INTEL', pairs: 'PAIRS', action: 'ACTION' },
    scoreBand: 'ZK6 SCORE',
    readings: 'THE FOUR READINGS',
    drawn: 'DRAWN  ·  LAST 30 DAYS',
    trail: 'MATCHED ON OUR BOARDS  ·  LAST 30 DAYS',
    trailNone: 'No match on our boards in this period.',
    trailMeta: '{n} matches in {k} states', trailMetaOne: '1 match in 1 state', trailExact: '{e} in exact order',
    thatDay: 'MATCHES THAT DAY',
    pairsTitle: 'POSITION PAIRS',
    pairsSub: 'The three digit pairs of this number, by position.',
    pairRole: { front: 'front', back: 'back', split: 'split' },
    board: 'Board',
    straight: 'STRAIGHT', straightNote: 'Exact order only', asPosted: 'AS POSTED',
    box: 'ANY ORDER', boxNote: { singles: 'Three different digits', doubles: 'Two digits the same', triples: 'Three digits the same' },
    save: 'Save to My Numbers', saved: 'Saved to My Numbers ✓', have: 'Already in My Numbers.',
    check: 'Check a number',
    share: 'Share This Signal', copied: 'Copied.',
    shareHead: '━━━━━ HITMASTER ZK6 ━━━━━',
    shareTags: '#HitMasterZK6 #DataIntelligence',
    close: 'Close',
  },
  // SLATES (M5 restore step 3) — the app's Slates screen. NOT RULED LINE BY LINE: written on the operator's
  // 2026-12-14 direction to build on best judgement. The app's own words are kept where they fit the member
  // voice; "energy", "#1" and the regeneration / trial / price lines are replaced or left out (rules 2 and 3).
  slates: {
    tabs: { picks: 'Signals', hits: 'Matches', more: 'More' },
    view: { list: 'List', grid: 'Grid' },
    display: 'Slate display', displayLabel: 'Slate display controls',
    show: 'Show', showOpts: { all: 'All', singles: 'Singles', doubles: 'Doubles' },
    sortBy: 'Sort by', sortOpts: { rank: 'Posted order', score: 'ZK6 score', box: 'Set history' },
    noneShown: 'No number on this board fits that filter.',
    ticker: 'Live draw ticker',
    todays: "Today's matches",
    noneYet: 'No matches yet today', noneYetSub: 'Check back after the next draw.',
    feed: 'Match feed · every board today',
    feedNone: 'No matches on any board yet', feedNoneSub: 'Matches from every board and state we track appear here.',
    checkSub: 'Look up any three digits.',
    thisSlate: 'THIS SLATE',
    save: 'Save current slate', saving: 'Saving…', saved: '✓ Saved', saveSub: "Keep today's six on this device.",
    savedName: 'ZK6 Signals · {board} · {date}',
    saveNothing: 'No board is open to save.',
    past: 'Past boards', pastSub: 'Earlier boards and the draws they matched.',
    patternsSub: "Any three digits' draw history.",
    account: 'ACCOUNT',
  },
} as const;
