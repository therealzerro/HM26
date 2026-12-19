/**
 * MKT-109 — the join host's code law, and the site's word law (Ledger order 2026-12-15, Part 2, "HARD RULES").
 * Every file the build would write passes here or nothing is written.
 */
import { PLAIN_HELP_URL } from '../constants/plainLines';
import { TAG_STATIC_JS } from '../constants/analytics';
import { lintDailyEmail, lintText } from '../site/lint';
import { JOIN } from './config';

export interface JoinFinding { file: string; rule: string; term: string }

/** What a person or a link preview reads: visible text, the title, every meta content, every alt and label. */
export function readable(html: string): string {
  const metas = [...html.matchAll(/<meta[^>]+content="([^"]*)"/gi)].map(m => m[1]);
  const attrs = [...html.matchAll(/\b(?:alt|title|aria-label|placeholder|data-bad|data-fail|data-many|data-day|data-y|data-on|data-late|data-off)="([^"]*)"/gi)].map(m => m[1]);
  const text = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ');
  return [text, ...metas, ...attrs].join(' \n ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ');
}

/**
 * Words: the site's law, no stricter (site/lint.ts: R-A, R-B, R-4, R-C and "before the draw").
 * WHY THERE WAS ANOTHER LIST: from 12/15 to 12/17 this host had a word list of its own (no "Pro", "results", "card", "play", price,
 * member count or three-digit number), because Facebook and YouTube link here and the page had to be safe for a reviewer with
 * no context. The operator lifted it on 12/17: "Lift the wording limits on the join page." Do not put it back by habit.
 * The code law below (no tracker, no outside address, never the main site or the app) is not a wording limit and stays.
 */
export const lintWords = (file: string, raw: string): JoinFinding[] => lintText(file, 'join', raw).map(f => ({ file, rule: f.rule, term: f.term }));

const OWN_HOST = /hitmasterzk[a-z0-9-]*\s*\.\s*(com|pages\s*\.\s*dev)/gi;

/** Rules on the bytes of a file: links, hosts, scripts, trackers. */
export function lintCode(file: string, raw: string, o: { joinOrigin?: string } = {}): JoinFinding[] {
  const body = raw.split(TAG_STATIC_JS).join('');   // GA-1 (Ledger 12/17): our own visit count, to the letter, is the one tag allowed here; any other still stops the build
  const out: JoinFinding[] = [];
  const origin = (o.joinOrigin ?? JOIN.origin).replace(/^https?:\/\//, '');
  // The main site and the member app are never named or linked. The join host's own name is the one exception, and only once it is set.
  // JOIN-PROOF-1: the front page's proof card alone may carry the record's address and its file, once each, to the letter.
  const bare = file === 'index.html' || file === 'pro7/index.html' ? [JOIN.record, JOIN.proof].reduce((t, u) => t.replace(`"${u}"`, '""'), body) : body;
  for (const m of bare.matchAll(/(?:[a-z0-9-]+\.)*hitmasterzk[a-z0-9-]*\.(?:com|pages\.dev)/gi)) {
    const host = m[0].toLowerCase();
    const at = bare[(m.index ?? 0) - 1] === '@'; // the contact address on the privacy page is text, not a link (reported to Ledger)
    if (!(origin && host === origin) && !(at && file === 'privacy/index.html')) out.push({ file, rule: 'no-main-site-or-app', term: host });
  }
  OWN_HOST.lastIndex = 0;
  // Every outside address in the file: only the free group (after submit) and the bot check (loaded on touch).
  for (const m of bare.matchAll(/https?:\/\/[^\s"'<>)\\]+/gi)) {
    const u = m[0];
    const ok = u === JOIN.freeGroup || u === PLAIN_HELP_URL || u.startsWith('https://challenges.cloudflare.com/turnstile/') || (!!JOIN.origin && u.startsWith(JOIN.origin));   // the help line's one address: Ledger 12/16 11:02 PM A4
    if (!ok) out.push({ file, rule: 'no-outside-address', term: u.slice(0, 80) });
  }
  if (/connect\.facebook\.net|fbq\(|fbevents|facebook\.com\/tr\b|googletagmanager|google-analytics|gtag\(|cloudflareinsights|hotjar|segment\.|sdk\.js|<iframe|<link[^>]+rel="(?:preconnect|dns-prefetch|stylesheet)"/i.test(body)) out.push({ file, rule: 'no-pixel-no-sdk', term: '' });
  if (/hm_acct/.test(raw)) out.push({ file, rule: 'no-member-marker', term: 'hm_acct' });   // 8d: this host receives the cookie and never reads it (the one-way rule)
  if (/<script[^>]+src=/i.test(body)) out.push({ file, rule: 'no-script-file', term: '' }); // the bot check is added by the page's own script, on touch, never with the page
  if (/supabase|service_role|eyJhbGciOi|postgres/i.test(body)) out.push({ file, rule: 'no-backend-name', term: '' });
  return out;
}

/** The whole page: words + code + shape (links, size, one h1, noindex until launch). */
export function lintPage(file: string, html: string, o: { index: boolean }): JoinFinding[] {
  const out = [...lintWords(file, readable(html)), ...lintDailyEmail(file, readable(html)).map(f => ({ file, rule: f.rule, term: f.term })), ...lintCode(file, html)];
  const hrefs = [...html.matchAll(/<a\b[^>]*href="([^"]*)"/gi)].map(m => m[1]);
  // The log-in page links to its own privacy page and, by its wordmark, this host's front page (LAUNCH-1 3d). Never the free group.
  const allowed = file === 'index.html' ? [JOIN.freeGroup, JOIN.record, PLAIN_HELP_URL, '/login/', '/login/?mode=signin', '/privacy/', '/'] : file === 'login/index.html' ? ['/privacy/', '/'] : file === 'pro7/index.html' ? [JOIN.record, PLAIN_HELP_URL, '/login/', '/privacy/', '/'] : ['/'];
  for (const h of hrefs) if (!allowed.includes(h)) out.push({ file, rule: 'no-other-link', term: h });
  if (file === 'index.html' && hrefs.filter(h => h === JOIN.freeGroup).length !== 1) out.push({ file, rule: 'one-free-group-link', term: String(hrefs.length) });
  if ((html.match(/<h1\b/g) ?? []).length !== 1) out.push({ file, rule: 'one-h1', term: '' });
  if (Buffer.byteLength(html) > JOIN.budgetBytes) out.push({ file, rule: 'page-over-40kb', term: String(Buffer.byteLength(html)) });
  if (!o.index && !/<meta name="robots" content="noindex">/.test(html)) out.push({ file, rule: 'noindex-until-launch', term: '' });
  for (const need of ['og:title', 'og:description', 'og:image']) if (!html.includes(`property="${need}"`)) out.push({ file, rule: 'og-missing', term: need });
  if (/<form/.test(html) && html.indexOf('<form') > html.indexOf('class="below"')) out.push({ file, rule: 'form-first', term: '' });
  return out;
}
