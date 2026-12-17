/**
 * Ledger 12/16 11:02 PM, Part A4 (Market report): the two plain lines on every Pro offer — Pro sheet, the day-6 card, the site
 * and join offer, the Home Pro card. In small text UNDER the button, never above it. Word for word; the word lists let these
 * exact sentences through and nothing else (site/lint.ts RULED_LINES, join/lint.ts RULED, scripts/check-brand-voice.ts).
 */
import { LADDER } from './ladder';

export const PLAIN_PRO_LINE = 'Pro keeps your records and tracks your numbers. It does not make any number likelier to draw.';
/** The join host may not say "Pro" (join/lint.ts): the same line about the web app. LEDGER CHECK (flagged on the channel). */
export const PLAIN_JOIN_LINE = 'The web app keeps your records and tracks your numbers. It does not make any number likelier to draw.';
export const PLAIN_HELP_LINE = '18+. Play responsibly. Help: 1-800-GAMBLER.';
/** The National Council on Problem Gambling. */
export const PLAIN_HELP_URL = 'https://www.ncpgambling.org/';
/**
 * A5: the Pro week, in the report's words. Shown on Home on the week's first day and on My account while it runs.
 */
export const PRO_WEEK_TIMELINE = ['Today: every Pro tool opens.', `Day ${LADDER.trialDays - 1}: we remind you.`, `Day ${LADDER.trialDays}: Pro ends by itself.`, 'No card, nothing to cancel.'] as const;
