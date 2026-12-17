/**
 * LAUNCH-1 section 7b — the one "Where to play" link (Ledger 12/16 7:07 PM ET, operator's word; replaces the per-state 7:05 PM comment).
 * ONE link for the whole member app, off until the operator enters it in the console. Pure rules, no I/O: the same file is read by
 * the operator's server function (its check before it writes), the console page (the check as he types) and the member app (the check before it shows).
 * The database function repeats the https and own-domain rules, so none of these three is the only guard.
 * TWO COPIES, BYTE FOR BYTE: constants/wherePlay.ts (the member build may not import supabase/) and supabase/functions/_shared/wherePlay.ts
 * (an edge function may import only from functions/). __tests__/wherePlay.test.ts fails if they differ: edit both.
 */

export interface WherePlay { url: string; words: string; paid: boolean }
/** What the console reads and writes: the row as stored. */
export interface WherePlayRow { url: string | null; words: string; on: boolean; paid: boolean; changed_at: string | null; changed_by: string | null }

export const WHERE_PLAY_COPY = {
  wordsDefault: 'Where to play online',
  /** Always under the button: the platform does not serve every state, so the app must not say it does. */
  availability: 'Availability depends on the state you are in.',
  /** Always under the button while the paid box is ticked. Required by law for a paid link: no switch turns it off. */
  paidLine: 'HitMaster may be paid if you use this link.',
} as const;

export const WHERE_PLAY_URL_MAX = 500;
export const WHERE_PLAY_WORDS_MAX = 40;

/** Our own domains: the search site, the join page, the web app, the console and their test hosts. A link to any of them is refused. */
const OWN_HOST = /(^|\.)hitmasterzk[a-z0-9-]*\.(com|pages\.dev)$|(^|\.)hitmaster[a-z0-9-]*\.(com|app|net|org|io|dev)$|(^|\.)supabase\.(co|in)$/i;

/**
 * The join page's word list (join/lint.ts WORDS), run on the button words. One ruled exception: "play", because Ledger's own default
 * words are "Where to play online" and the screen is "How to play". A test keeps this list equal to the join list, less that one entry.
 */
export const WHERE_PLAY_WORD_RULES: { re: RegExp; rule: string }[] = [
  { re: /\b(lotter(y|ies)|lotto)\b/gi, rule: 'no-lottery' },
  { re: /\bpicks?\b/gi, rule: 'no-pick' },
  { re: /\bhits?\b/gi, rule: 'no-hit' },
  { re: /\bwin(s|ning|ner|ners)?\b/gi, rule: 'no-win' },
  { re: /\bbet(s|ting)?\b/gi, rule: 'no-bet' },
  { re: /\bluck(y|ily)?\b/gi, rule: 'no-luck' },
  { re: /\bjackpots?\b/gi, rule: 'no-jackpot' },
  { re: /\bcash\b/gi, rule: 'no-cash' },
  { re: /\bedge\b|\badvantage\b|\bodds\b|\bfavou?red\b|\b(over)?due\b(?!\s+to\b)|\bpressure\b|\bhot\b|\bcold\b|\btrend(s|ing|y)?\b/gi, rule: 'r-b' },
  { re: /[$€£]|\b\d+(\.\d+)?\s*(usd|dollars?|cents?)\b|\bprices?\b|\bper month\b|\/mo\b|\ba month\b/gi, rule: 'no-price' },
  { re: /\bPro\b|\bpremium\b|\bupgrade\b/g, rule: 'no-pro' },
  { re: /\bpay(s|ing|ment|ments)?\b|\bcheckout\b|\bsubscri(be|ption|ptions|ber|bers)\b(?<!unsubscribe)|\bcard\b|\bcrypto\b/gi, rule: 'no-payment' },
  { re: /\b[\d,]+\+?\s*(members?|people|subscribers?|readers?|followers?)\b|\bmembers?\b/gi, rule: 'no-member-count' },
  { re: /(?<![\d#&])\b\d{3}\b(?!\d)/g, rule: 'no-three-digit-number' },
  { re: /\bresults?\b/gi, rule: 'no-results' },
];

/** A refusal in plain words, or null when the link is fine. */
export function urlRefusal(raw: string): string | null {
  const u = raw.trim();
  if (!u) return 'Enter the link.';
  if (u.length > WHERE_PLAY_URL_MAX) return `The link is longer than ${WHERE_PLAY_URL_MAX} characters.`;
  if (/\s/.test(u)) return 'The link has a space in it.';
  let p: URL;
  try { p = new URL(u); } catch { return 'That is not a link.'; }
  if (p.protocol !== 'https:') return 'Only an https link is allowed.';
  if (p.username || p.password) return 'A link with a name or password in it is refused.';
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(p.hostname)) return 'That is not a link.';
  if (OWN_HOST.test(p.hostname)) return 'A link to our own site or app is refused.';
  return null;
}

/** The join word list on the button words; null when they pass. */
export function wordsRefusal(raw: string): string | null {
  const w = raw.trim();
  if (w.length < 3) return 'Enter the button words.';
  if (w.length > WHERE_PLAY_WORDS_MAX) return `The button words are longer than ${WHERE_PLAY_WORDS_MAX} characters.`;
  if (/[<>{}\\]|https?:|www\./i.test(w)) return 'The button words must be plain words, with no link in them.';
  const hit = WHERE_PLAY_WORD_RULES.flatMap(({ re, rule }) => [...w.matchAll(new RegExp(re.source, re.flags))].map(m => `${m[0]} (${rule})`));
  return hit.length ? `These words are not allowed on the button: ${hit.join(', ')}.` : null;
}

/** What a member may be shown, from what the server answered; null = show nothing (off, missing, or failing a rule). */
export function wherePlayShown(x: unknown): WherePlay | null {
  if (!x || typeof x !== 'object') return null;
  const r = x as Record<string, unknown>;
  if (typeof r.url !== 'string' || urlRefusal(r.url)) return null;
  const words = typeof r.words === 'string' && !wordsRefusal(r.words) ? r.words.trim() : WHERE_PLAY_COPY.wordsDefault;
  return { url: r.url.trim(), words, paid: r.paid === true };
}
