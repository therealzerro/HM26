/**
 * JOIN-PROOF-1 (Ledger 12/18 7:25 PM and 7:40 PM ET, from the operator): the public record's words, and the scoring sheet the record,
 * the join page and Home share. Ledger's lines word for word, except where marked MINE.
 * R-A: no count of matches, no rate and no run of days stands on the record, in either mode (RECORD_COUNT_WORDS, checked at build).
 * WTP-RULE-1: the app's yellow stamp is NOT here. Its words live with the app (constants/recordStamp.ts) and the public lint refuses them.
 */
import { HOME_COPY as C } from './memberHomeCopy';
import { GRADED_COPY as G } from './homeGradedCopy';

export const RECORD_COPY = {
  h1: 'The record', h1State: 'The record in {State}',                                   // h1State MINE
  scope: 'The All-Day board, graded. Midday and Evening, and the full history, are in Pro.',   // Ledger 12/18 9:22 PM
  top: 'Every board, every match, every miss. Checked against every Pick 3 draw in {places} states and provinces.',
  sub: 'The All-Day board, the last 30 days, newest first. A lit number came up. A dim one did not.',   // MINE
  subState: '{span}, newest first. A lit number came up in {State}. Tap a day for its full cards. The record starts {since}.', // MINE
  all: 'All states', mine: 'Your state', choose: 'Choose your state', change: 'Change state',           // the last two MINE
  stamp: 'ZK30 State Mode · coming soon',
  how: "How it's scored",
  onTime: 'Scored before the first draw.',   // MINE, from ONTIME-1's ruled line; only on a board that was
  noBoard: 'No board was posted this day.',
  miss: 'no match',                         // read aloud only: a dim card carries no words on screen
  pages: 'Other days on record',                                                                          // MINE, read aloud only
  door: "Get today's six free",
  link: 'See the full record',
} as const;

/** Words the record may never carry (Ledger's list, 7:25 PM "Done means" 3). Read on the visible text of every record page and the join card. */
export const RECORD_COUNT_WORDS = /\bof 6\b|\bof six\b|\bout of\b|%|\bpercent\b|\bwin rate\b|\bstreaks?\b|\b\d+ (?:straight |box )?match(?:es)?\b/gi;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
/** "How it's scored": Home's sheet as a fold that opens with scripts off. The same names, lines and colours as the app's. */
export const scoredSheet = (): string => `<details class="how"><summary>${esc(G.sheetTitle)}</summary><ul>${([['B', 'box'], ['P', 'pburst'], ['C', 'co'], ['D', 'dgc']] as const)
  .map(([l, k]) => `<li class="m${l}"><i aria-hidden="true">${l}</i><span><b>${esc(C.readings[k])}</b> ${esc(C.readingLines[k])}</span></li>`).join('')}</ul><p>${esc(G.sheetSum)}</p><p>${esc(C.scoreNote)}</p><p><b>${esc(G.notPrediction)}</b></p></details>`;
/** The app's own dark tokens for the four letters (lib/theme/palettes.ts: cyan, rose, purple, gold). */
export const SCORED_CSS = `.how summary{min-height:48px;line-height:48px;cursor:pointer;font-weight:700;text-decoration:underline;list-style:none}.how summary::-webkit-details-marker{display:none}.how ul{list-style:none;margin:0 0 10px;padding:0}.how li{display:flex;gap:12px;margin:0 0 10px;font-size:15px;line-height:21px}.how li b{display:block}.how li i{flex:none;width:30px;height:30px;border:1.5px solid;border-radius:8px;display:flex;align-items:center;justify-content:center;font-style:normal;font-weight:700}.how p{font-size:15px;line-height:21px;margin:0 0 10px}.mB i{color:#2bffcc}.mP i{color:#ff3d9a}.mC i{color:#9b5bff}.mD i{color:#ffd93d}`;
