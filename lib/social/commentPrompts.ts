/**
 * FB-PLAN-1 (Ledger 12/17 1:50 PM ET), public Page only.
 *
 * 1. Every Page post ends with ONE comment prompt, the last line. The day picks it, so two posts of one day can be told apart by
 *    `offset` and the same line does not come back for twelve days.
 *    A prompt asks about the reader: their state, the game's name there, draw times, how they keep records. It never asks which
 *    numbers will draw, and it passes the strictest caption list (tier 1) with no exception.
 * 2. While the launch offer window is open, the Page and Free texts say when it closes. Read from the window itself, never typed.
 *    The Pro room never carries it.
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

const et = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', ...o }).format(d);
/** "The free week closes Dec 24 at 11:59 PM ET." while the window is open; "tonight" on its last day; '' when closed or unknown. `on` = when the post is read. */
export function weekCloses(w: { open?: boolean; ends_at?: string | null } | null | undefined, on: Date = new Date()): string {
  const end = w?.open === true && w.ends_at ? new Date(w.ends_at) : null;
  if (!end || Number.isNaN(end.getTime()) || on >= end) return '';
  const last = new Date(end.getTime() - 1);   // a window that ends exactly at midnight closes the day before
  const day = (d: Date) => et(d, { year: 'numeric', month: '2-digit', day: '2-digit' });
  const at = et(end.getSeconds() === 0 && et(end, { hour: 'numeric', minute: '2-digit' }) === '12:00 AM' ? new Date(end.getTime() - 60_000) : end, { hour: 'numeric', minute: '2-digit' });
  return day(last) === day(on) ? `The free week closes tonight at ${at} ET.` : `The free week closes ${et(last, { month: 'short', day: 'numeric' })} at ${at} ET.`;
}
export const isWeekCloses = (line: string): boolean => /^The free week closes (?:tonight|[A-Z][a-z]{2} \d{1,2}) at \d{1,2}:\d{2} [AP]M ET\.$/.test(line.trim());
