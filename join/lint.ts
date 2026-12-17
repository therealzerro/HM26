/**
 * MKT-109 — the join host's own word and code law (Ledger order 2026-12-15, Part 2, "HARD RULES").
 * Every file the build would write passes here or nothing is written.
 */
import { PLAIN_HELP_URL } from '../constants/plainLines';
import { JOIN } from './config';

export interface JoinFinding { file: string; rule: string; term: string }

/** Words that never appear in what a visitor (or a link preview) can read. */
export const WORDS: { re: RegExp; rule: string }[] = [
  { re: /\b(lotter(y|ies)|lotto)\b/gi, rule: 'no-lottery' },
  { re: /\bpicks?\b/gi, rule: 'no-pick' },
  { re: /\bplay(s|ed|ing|er|ers)?\b/gi, rule: 'no-play' },
  { re: /\bhits?\b/gi, rule: 'no-hit' },
  { re: /\bwin(s|ning|ner|ners)?\b/gi, rule: 'no-win' },
  { re: /\bbet(s|ting)?\b/gi, rule: 'no-bet' },
  { re: /\bluck(y|ily)?\b/gi, rule: 'no-luck' },
  { re: /\bjackpots?\b/gi, rule: 'no-jackpot' },
  { re: /\bcash\b/gi, rule: 'no-cash' },
  // R-B (lib/social/brandLint.ts): nothing states or implies the signals are likelier to draw.
  { re: /\bedge\b|\badvantage\b|\bodds\b|\bfavou?red\b|\b(over)?due\b(?!\s+to\b)|\bpressure\b|\bhot\b|\bcold\b|\btrend(s|ing|y)?\b/gi, rule: 'r-b' },
  // No price, no Pro, no payment, no member counts.
  { re: /[$€£]|\b\d+(\.\d+)?\s*(usd|dollars?|cents?)\b|\bprices?\b|\bper month\b|\/mo\b|\ba month\b/gi, rule: 'no-price' },
  { re: /\bPro\b|\bpremium\b|\bupgrade\b/g, rule: 'no-pro' },
  { re: /\bpay(s|ing|ment|ments)?\b|\bcheckout\b|\bsubscri(be|ption|ptions|ber|bers)\b(?<!unsubscribe)|\bcard\b|\bcrypto\b/gi, rule: 'no-payment' },
  { re: /\b[\d,]+\+?\s*(members?|people|subscribers?|readers?|followers?)\b|\bmembers?\b/gi, rule: 'no-member-count' },
  // No three-digit numbers, no results, no board shown.
  { re: /(?<![\d#&])\b\d{3}\b(?!\d)/g, rule: 'no-three-digit-number' },
  { re: /\bresults?\b/gi, rule: 'no-results' },
];

/** What a person or a link preview reads: visible text, the title, every meta content, every alt and label. */
export function readable(html: string): string {
  const metas = [...html.matchAll(/<meta[^>]+content="([^"]*)"/gi)].map(m => m[1]);
  const attrs = [...html.matchAll(/\b(?:alt|title|aria-label|placeholder|data-bad|data-fail|data-many|data-day)="([^"]*)"/gi)].map(m => m[1]);
  const text = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ');
  return [text, ...metas, ...attrs].join(' \n ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ');
}

/** Ledger's own line for the log-in page (LAUNCH-1 5d). "card" stays banned in every other sentence. */
const RULED = /\bLog in free\. No card\.|\bNo card\. Ends by itself after 7 days\.|\b18\+\. Play responsibly\.|\bHelp: 1-800-GAMBLER\b/g;   // the second: PRO-WEEK-1, Ledger 12/16 10:18 PM; the last two: the plain help line, Ledger 12/16 11:02 PM A4

export function lintWords(file: string, raw: string): JoinFinding[] {
  const text = raw.replace(RULED, ' ');
  const out: JoinFinding[] = [];
  for (const { re, rule } of WORDS) for (const m of text.matchAll(new RegExp(re.source, re.flags))) out.push({ file, rule, term: m[0] });
  return out;
}

const OWN_HOST = /hitmasterzk[a-z0-9-]*\s*\.\s*(com|pages\s*\.\s*dev)/gi;

/** Rules on the bytes of a file: links, hosts, scripts, trackers. */
export function lintCode(file: string, body: string, o: { joinOrigin?: string } = {}): JoinFinding[] {
  const out: JoinFinding[] = [];
  const origin = (o.joinOrigin ?? JOIN.origin).replace(/^https?:\/\//, '');
  // The main site and the member app are never named or linked. The join host's own name is the one exception, and only once it is set.
  for (const m of body.matchAll(/(?:[a-z0-9-]+\.)*hitmasterzk[a-z0-9-]*\.(?:com|pages\.dev)/gi)) {
    const host = m[0].toLowerCase();
    const at = body[(m.index ?? 0) - 1] === '@'; // the contact address on the privacy page is text, not a link (reported to Ledger)
    if (!(origin && host === origin) && !(at && file === 'privacy/index.html')) out.push({ file, rule: 'no-main-site-or-app', term: host });
  }
  OWN_HOST.lastIndex = 0;
  // Every outside address in the file: only the free group (after submit) and the bot check (loaded on touch).
  for (const m of body.matchAll(/https?:\/\/[^\s"'<>)\\]+/gi)) {
    const u = m[0];
    const ok = u === JOIN.freeGroup || u === PLAIN_HELP_URL || u.startsWith('https://challenges.cloudflare.com/turnstile/') || (!!JOIN.origin && u.startsWith(JOIN.origin));   // the help line's one address: Ledger 12/16 11:02 PM A4
    if (!ok) out.push({ file, rule: 'no-outside-address', term: u.slice(0, 80) });
  }
  if (/connect\.facebook\.net|fbq\(|fbevents|facebook\.com\/tr\b|googletagmanager|google-analytics|gtag\(|cloudflareinsights|hotjar|segment\.|sdk\.js|<iframe|<link[^>]+rel="(?:preconnect|dns-prefetch|stylesheet)"/i.test(body)) out.push({ file, rule: 'no-pixel-no-sdk', term: '' });
  if (/<script[^>]+src=/i.test(body)) out.push({ file, rule: 'no-script-file', term: '' }); // the bot check is added by the page's own script, on touch, never with the page
  if (/supabase|service_role|eyJhbGciOi|postgres/i.test(body)) out.push({ file, rule: 'no-backend-name', term: '' });
  return out;
}

/** The whole page: words + code + shape (links, size, one h1, noindex until launch). */
export function lintPage(file: string, html: string, o: { index: boolean }): JoinFinding[] {
  const out = [...lintWords(file, readable(html)), ...lintCode(file, html)];
  const hrefs = [...html.matchAll(/<a\b[^>]*href="([^"]*)"/gi)].map(m => m[1]);
  // The log-in page links to its own privacy page and, by its wordmark, this host's front page (LAUNCH-1 3d). Never the free group.
  const allowed = file === 'index.html' ? [JOIN.freeGroup, PLAIN_HELP_URL, '/login/', '/login/?mode=signin', '/privacy/', '/'] : file === 'login/index.html' ? ['/privacy/', '/'] : ['/'];
  for (const h of hrefs) if (!allowed.includes(h)) out.push({ file, rule: 'no-other-link', term: h });
  if (file === 'index.html' && hrefs.filter(h => h === JOIN.freeGroup).length !== 1) out.push({ file, rule: 'one-free-group-link', term: String(hrefs.length) });
  if ((html.match(/<h1\b/g) ?? []).length !== 1) out.push({ file, rule: 'one-h1', term: '' });
  if (Buffer.byteLength(html) > JOIN.budgetBytes) out.push({ file, rule: 'page-over-40kb', term: String(Buffer.byteLength(html)) });
  if (!o.index && !/<meta name="robots" content="noindex">/.test(html)) out.push({ file, rule: 'noindex-until-launch', term: '' });
  for (const need of ['og:title', 'og:description', 'og:image']) if (!html.includes(`property="${need}"`)) out.push({ file, rule: 'og-missing', term: need });
  if (/<form/.test(html) && html.indexOf('<form') > html.indexOf('class="below"')) out.push({ file, rule: 'form-first', term: '' });
  return out;
}
