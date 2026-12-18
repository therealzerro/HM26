/**
 * FB-PLAN-1 (Ledger 12/17 1:50 PM ET), public Page only.
 *
 * Every Page post ends with ONE comment prompt, the last line. The day picks it, so two posts of one day can be told apart by
 *    `offset` and the same line does not come back for twelve days.
 *    A prompt asks about the reader: their state, the game's name there, draw times, how they keep records. It never asks which
 *    numbers will draw, and it passes the strictest caption list (tier 1) with no exception.
 */
export const COMMENT_PROMPTS = [
  'Which state do you follow?',
  'What does your state call its three-digit game?',
  'Does your state draw on Sundays?',
  'What time is the last draw of the day in your state?',
  'How do you keep your own record: notebook, phone or memory?',
  'Do you look up results the same night or the next morning?',
  'Does your state draw once a day or twice?',
  'How far back does your own notebook go?',
  'One state or several: how many do you follow?',
  'Where do you look up your state\'s results?',
  'Have you moved states? Which one do you still follow?',
  'What would you add to your own record if it were easy to keep?',
] as const;

/** The prompt for a post day (yyyy-mm-dd). `offset` keeps two posts of one day apart. */
export function commentPrompt(dayISO: string, offset = 0): string {
  const n = Math.floor(Date.parse(dayISO + 'T00:00:00Z') / 86_400_000) + offset * 5;
  return COMMENT_PROMPTS[((n % COMMENT_PROMPTS.length) + COMMENT_PROMPTS.length) % COMMENT_PROMPTS.length];
}
const OURS = new Set<string>(COMMENT_PROMPTS);
export const isCommentPrompt = (line: string): boolean => OURS.has(line.trim());
/** The text with its one prompt as the last line. Safe to call twice. */
export function withCommentPrompt(text: string, dayISO: string, offset = 0): string {
  return [text.split('\n').filter(l => !isCommentPrompt(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim(), commentPrompt(dayISO, offset)].filter(Boolean).join('\n\n');
}

/** CAPTION-FIX-2 (operator, 2026-12-18): the line that said when the free week closes is gone from every caption. Nothing writes it;
 *  this only recognises it, so stripWebApp clears it from captions saved before. The lint blocks it (brandLint no-week-closes). */
export const isWeekCloses = (line: string): boolean => /^The free week closes (?:tonight|[A-Z][a-z]{2} \d{1,2}) at \d{1,2}:\d{2} [AP]M ET\.$/.test(line.trim());
