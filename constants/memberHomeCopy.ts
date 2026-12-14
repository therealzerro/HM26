/**
 * MKT-108 M5 stage 3 — every word on the member home (web app, signed in).
 * DRAFT, NOT RULED. Written in the app's voice (signals, matches; no likelihood
 * words, no counts as a headline). Ledger rules each line before the web app
 * ships; do not treat any line here as final copy.
 * Tier names are Free and Pro only (Ledger 2026-12-14).
 */
export const HOME_COPY = {
  title: "Today's signals",
  tab: 'Home',
  tierFree: 'Free', tierPro: 'Pro',
  account: 'Account',
  board: { allday: 'All-Day board', midday: 'Midday board', evening: 'Evening board' },
  covered: {
    allday: 'Opens for Free at 8:45 AM Eastern.',
    midday: 'Opens for Free at 4:30 PM Eastern.',
    evening: 'Opens for Free at 8:30 AM Eastern tomorrow.',
  },
  coveredPro: 'Open now in Pro.',
  none: 'No board posted yet.',
  matchesTitle: "Today's matches",
  matchesNone: 'No match yet today.',
  straight: 'exact order', box: 'any order',
  session: { midday: 'midday', evening: 'evening' },
  toolsTitle: 'Tools',
  tools: { results: 'Results', slates: 'Slates', book: 'Number Book', record: 'Track record', check: 'Signal Check', learn: 'Learn' },
  proToolsTitle: 'Pro tools',
  proTools: { patterns: 'Pattern Explorer', budget: 'Budget Planner' },
  proToolsFree: 'Pattern Explorer and Budget Planner open with Pro.',
  seePro: 'See what Pro includes',
  loadFailed: 'We could not load your boards. Try again.',
  retry: 'Try again',
  equal: 'Every combination is equally likely on every draw. Rank and order are how we post a board.',
} as const;
