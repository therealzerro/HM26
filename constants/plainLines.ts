/**
 * Ledger 12/16 11:02 PM, Part A4 (Market report): the two plain lines on every Pro offer — Pro sheet, the day-6 card, the site
 * and join offer, the Home Pro card. In small text UNDER the button, never above it. Word for word; the word lists let these
 * exact sentences through and nothing else (site/lint.ts RULED_LINES, join/lint.ts RULED, scripts/check-brand-voice.ts).
 */
import { LADDER } from './ladder';
import { HELPLINE, HELPLINE_TEL } from './helpline';

export const PLAIN_PRO_LINE = 'Pro keeps your records and tracks your numbers. It does not make any number likelier to draw.';
/** The join host may not say "Pro" (join/lint.ts): the same line about the web app. LEDGER CHECK (flagged on the channel). */
export const PLAIN_JOIN_LINE = 'The web app keeps your records and tracks your numbers. It does not make any number likelier to draw.';
/** HELPLINE-1: the words before the number, and the number as the one tappable part. */
export const PLAIN_HELP_BEFORE = '18+. Play responsibly.';
export const PLAIN_HELP_LINK = `Help: ${HELPLINE}`;
export const PLAIN_HELP_LINE = `${PLAIN_HELP_BEFORE} ${PLAIN_HELP_LINK}.`;
/** HELPLINE-1 (Ledger 12/17 9:55 PM): the link dials the National Council on Problem Gambling's helpline. It opened the council's site before. */
export const PLAIN_HELP_URL = HELPLINE_TEL;
/**
 * A5: the Pro week, in the report's words. Shown on Home on the week's first day and on My account while it runs.
 */
export const PRO_WEEK_TIMELINE = ['Today: every Pro tool opens.', `Day ${LADDER.trialDays - 1}: we remind you.`, `Day ${LADDER.trialDays}: Pro ends by itself.`, 'No card, nothing to cancel.'] as const;
