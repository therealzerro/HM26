/**
 * HELPLINE-1 (Ledger 12/17 9:55 PM ET, the operator's order) — the national problem-gambling helpline, in ONE place.
 * The National Council on Problem Gambling's number is 1-800-MY-RESET (1-800-697-3738) since 2026-01-29 (ncpgambling.org, the
 * council's own announcement). 1-800-GAMBLER belongs to the New Jersey council and is printed nowhere: HELPLINE_OLD is in the
 * public lints (lib/social/brandLint.ts PUBLIC_ONLY) and scripts/check-brand-voice.ts, so it cannot come back.
 */
export const HELPLINE = '1-800-MY-RESET';
/** The same number in digits: what a phone dials. */
export const HELPLINE_DIGITS = '1-800-697-3738';
/** What a tap on the number opens. */
export const HELPLINE_TEL = 'tel:+18006973738';
export const HELPLINE_OLD = /1[-\s.]?800[-\s.]?GAMBLER|\b426[-\s.]?2537\b/gi;
