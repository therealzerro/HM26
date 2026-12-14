/**
 * MKT-108 M5 — the member build's additions to the Account page. DRAFT, except
 * the word-list lines marked (ruled), copied from text already ruled.
 */
export const ACCOUNT_EXTRA_COPY = {
  followTitle: 'States you follow',
  followSub: 'Results opens on these states. This list is saved on this device.',
  followNone: 'You follow no states. Results lists every state.',
  followCount: 'Following {n}.',
  followEdit: 'Choose states', followDone: 'Done', followClear: 'Clear all',
  resultsMine: 'Your states', resultsAll: 'All states',
  resultsMineNone: 'No result on record for your states this day yet.',
  wordsTitle: 'Words we use',
  words: [
    { t: 'Board', d: 'Six three-digit numbers we post before the draws.' },
    { t: 'All-Day, Midday, Evening', d: 'The three boards we post each day. Midday and evening are the two parts of the day a state draws in.' },
    { t: 'Posted 1st to 6th', d: 'The order our engine ranked the six. It does not make any combination more likely to draw.' }, // (Ledger) rulings item 8
    { t: 'Straight match', d: 'Our number came up in the exact order drawn.' }, // (ruled, site)
    { t: 'Box match', d: 'The same three digits came up in any order.' }, // (ruled, site)
    { t: 'ZK6 score', d: 'A ZK6 score describes how a combination sits in past draws. It does not measure how likely it is to be drawn.' }, // (ruled, B1)
    { t: 'Our record', d: 'Every match on our boards, graded against the draws. Matches and misses are both kept and both shown.' },
  ],
} as const;
