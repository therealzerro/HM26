/** BEST-BOARD-1 (Ledger 12/19 1:00 AM ET): the words, in the app and in public. Ledger's, but where marked MINE. No count in any public line (R-A). */
export const BEST_COPY = {
  button: "Yesterday's best: {Board}", buttonDay: "{weekday}'s best: {Board}",   // the second MINE: yesterday is not graded in full yet
  board: { allday: 'All-Day', midday: 'Midday', evening: 'Evening' },
  tabs: 'Which board', proTag: 'Pro board',                                       // the first MINE, read aloud only
  youHad: 'You had these six before the draw.', proHad: 'Pro had this board before the draw.',
  opens: 'Opens to Free at {time} · Pro has it now', getPro: 'Get Pro',
  /** a Midday or Evening board is checked against its own part of the day only */
  subOn: 'Scored before the first {part} draw. Checked against every {part} draw we grade.', subLate: 'Scored, then checked against every {part} draw we grade.',   // MINE
  coveredTile: 'Covered',                                                         // MINE, read aloud only
  // public
  label: '{Board} board', labelPro: '{Board} board · a Pro board',
  of3: "Yesterday's best of three boards.", of3Day: "That day's best of three boards.",   // the second MINE
  six: "Get today's six free", seePro: 'See Pro',
} as const;
