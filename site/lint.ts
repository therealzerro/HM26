/**
 * Site copy law (work order Section I; rulings R1, R2f, R5). Blocking at build:
 * every title, description and visible string of every page passes here or the
 * build exits before the upload and the last good site stays up (I5).
 *
 * The app, store, push and social rules are untouched by this file.
 */
import { TAG_LINE } from '../constants/analytics';
import { SITE } from './config';
import { LIST_MAIL_LIVE } from '../supabase/functions/_shared/webLead';
import { HABIT_BEFORE_DRAW, NO_MORNING_NO_START, PUBLIC_ONLY, UNIVERSAL_VOCAB, lintProOffer } from '../lib/social/brandLint';
import { HELPLINE } from '../constants/helpline';
import { GRADED_COPY } from '../constants/homeGradedCopy';
import { RECORD_COUNT_WORDS } from '../constants/recordCopy';
import { SEARCH_QUESTIONS, predictionQuestion } from './keywords';
import { PAGE_ONLY, STREAMS } from './streams';

/** SEO-2 A: the searcher's question, once per game name we follow. */
const GAME_QUESTIONS = [...new Set([...STREAMS, ...PAGE_ONLY].map(s => predictionQuestion(s.game)))];
const OWN_TAG = TAG_LINE.replace('</script>', '');
const OWN_PAGE_JS = /^<script defer src="\/hm\.js\?v=[0-9a-f]{8}">$/;
export interface SiteFinding { page: string; where: string; rule: string; term: string }

/** I1 — banned on the site in every vocabulary mode. */
const BANNED: { re: RegExp; rule: string }[] = [
  { re: /\bwin(s|ning|ner|ners)?\b/gi, rule: 'no-win' },
  { re: /\bhits?\b/gi, rule: 'no-hit' },
  { re: /\bluck(y|ily)?\b/gi, rule: 'no-luck' },
  { re: /\bbet(s|ting)?\b/gi, rule: 'no-bet' },
  { re: /\bjackpots?\b/gi, rule: 'no-jackpot' },
  // "play" is allowed on the site since MKT-108 R-4 (2026-12-13); the rule that barred it was removed 12/14.
  { re: /\bpredict(s|ed|ing|ion|ions|ive)?\b/gi, rule: 'no-prediction' },
  { re: /\bguarantee[ds]?\b/gi, rule: 'no-guarantee' },
  { re: /\bsystems?\b/gi, rule: 'no-system' },
  { re: /\bsecrets?\b/gi, rule: 'no-secret' },
  { re: /\bformulas?\b/gi, rule: 'no-formula' },
  // Spared: the game name "Pick 3", and Ledger's final two-doors line (MKT-108 6.2), where it is a verb about paying.
  { re: /\bpicks?\b(?![\s-]*3\b)(?! the way you like to pay\b)/gi, rule: 'no-pick' },   // also spares "Pick-3" / "PICK-3" as New Jersey and Ontario write it
  // MKT-108 (Ledger 2026-12-14): on the web the tiers are Free and Pro. The app's old tier names never appear.
  { re: /\bSeeker\b|\bOracle\+?(?=\W|$)|\bMystic\b/g, rule: 'no-old-tier-name' },
  // R2f — the history starts April 9, 2026. Never imply more.
  { re: /\bwhole history\b|\ball[- ]time\b|\bentire history\b|\bever drawn\b/gi, rule: 'no-whole-history' },
  // M2 guard — nothing that reads as a tip.
  { re: /\bmost drawn\b|\bleast drawn\b|\bgaps? since\b|\boverdue\b|\btop numbers?\b|\bbest numbers?\b|\bstreaks?\b|\bdraws since\b|\bdays since\b/gi, rule: 'no-ranking' },
  // Statistics ruling C4 (12/13).
  { re: /\bsure\b/gi, rule: 'no-sure' },
  // SEO-1 ruling 5 (Ledger 12/16 11:18 PM): never the name of that results site, in any title, heading or page text.
  { re: /\blottery\s*post\b/gi, rule: 'no-results-site-name' },
];
/**
 * SEO-1: names people type that a general rule would stop. Each is spared exactly as written (capitals included), nowhere else:
 * "Win 3" (what New York players call Numbers) and "Pick Three" (Virginia's spelling as searched).
 */
const SEARCHED_NAMES = [/\bWin 3\b/g, /\bPick Three\b/g];

/** 'brand' mode only: the in-app voice (no game names, no "lottery"). */
const BRAND_ONLY: { re: RegExp; rule: string }[] = [
  { re: /\blotter(y|ies)\b|\blotto\b/gi, rule: 'brand-no-lottery' },
  { re: /\b(pick|cash|daily|play)\s*3\b|\bdc-3\b|\bquotidienne\s*3\b/gi, rule: 'brand-no-game-name' },
];

/** R-A (I2): no aggregate match count as a title, H1 or selling line. */
const HEADLINE_COUNT = /\b\d+\s+(of\s+\d+\s+)?(match(es|ed)?|signals?\s+(matched|verified)|verified)\b/i;
// A date gets no pass of its own (LAUNCH-1 section 0, Ledger 2026-12-15 11:57 PM: "a date is spared only when no match word
// follows it"): the rule above fires only when a match word does follow, so "12/12 results" passes and "12/12 verified" does not.

/**
 * Whitelisted blocks, by id (I4). Their text is removed before the scan, and
 * the build separately asserts each one is present VERBATIM where required.
 */
export const VERBATIM = {
  claim:
    'Six signals a day. Graded the same day across 42 states and provinces. Every match and every miss on the record.',
  definition:
    'A signal is one of the six combinations HitMaster posts each day. It is an entry on the record, not a prediction. HitMaster does not claim its signals are more likely to draw than any other combination.',
  reference: 'Results shown for reference. Always confirm with your state lottery.',
  fairness: 'Past draws do not change future draws. Every combination is equally likely on every draw.',
  helpline: `If gambling is a problem for you or someone you know, call ${HELPLINE}.`,
  notAffiliated: '18+ only. HitMaster ZK6 is not affiliated with or endorsed by any state or provincial lottery.',
  short: 'A signal is a combination we post before the draw and grade in the open. We do not claim it is more likely to draw than any other.',
} as const;

/**
 * MKT-111 (Ledger 2026-12-15): two lines of Ledger's word-for-word copy that a general rule would stop.
 * Each is spared as the WHOLE line only; the words stay barred everywhere else.
 *  - "45-day record" names how far back a free member can read, not a count of matches (R-A is about counts).
 *  - "pick your state" is the verb, about choosing a state.
 */
export const RULED_LINES = [GRADED_COPY.notPrediction,   // JOIN-PROOF-1 (Ledger 12/18 7:25 PM): the scoring sheet's last line, word for word
  'The 45-day record: every match and every miss', 'One more tap: pick your state',
  // Ledger 12/16 11:02 PM A4: the plain lines under every Pro offer, word for word (constants/plainLines.ts).
  'Pro keeps your records and tracks your numbers. It does not make any number likelier to draw.', '18+. Play responsibly.', `Help: ${HELPLINE}`] as const;

export function lintText(page: string, where: string, raw: string, opts: { headline?: boolean } = {}): SiteFinding[] {
  const out: SiteFinding[] = [];
  let text = raw;
  for (const v of Object.values(VERBATIM)) text = text.split(v).join(' ');
  for (const v of RULED_LINES) text = text.split(v).join(' ');
  for (const v of [...SEARCH_QUESTIONS, ...GAME_QUESTIONS]) text = text.split(v).join(' ');
  for (const re of SEARCHED_NAMES) text = text.replace(re, ' ');
  const scan = (list: { re: RegExp; rule: string }[]) => {
    for (const { re, rule } of list) {
      re.lastIndex = 0;
      const m = re.exec(text);
      if (m) out.push({ page, where, rule, term: m[0] });
    }
  };
  scan(BANNED);
  if (SITE.vocab === 'brand') scan(BRAND_ONLY);
  // Reused blocking rules (I3): R-B edge words, streaks, "official", subscriber
  // counts, bare "40+ STATES"; plus the Pro price / link rules.
  for (const u of [...UNIVERSAL_VOCAB, HABIT_BEFORE_DRAW, NO_MORNING_NO_START, ...PUBLIC_ONLY]) {
    if (u.rule === 'vocab-law' || u.rule === 'no-guarantees') continue; // covered above, with site wording
    u.re.lastIndex = 0;
    const m = u.re.exec(text);
    if (m) out.push({ page, where, rule: u.rule, term: m[0] });
  }
  for (const v of lintProOffer(text)) out.push({ page, where, rule: v.rule, term: v.term });
  if (opts.headline && HEADLINE_COUNT.test(text)) out.push({ page, where, rule: 'no-aggregate-count-headline', term: text.slice(0, 80) });
  return out;
}

/** Ledger 12/17 2:55 PM: no list email is sent yet, so no page may promise one a day. Real pages only (the drafts for that day may); ends by itself when list mail is on. */
export const lintDailyEmail = (page: string, text: string): SiteFinding[] => (LIST_MAIL_LIVE ? [] : [...text.matchAll(/\bone email (?:a|per|every|each) day\b/gi)].map(m => ({ page, where: 'body', rule: 'no-daily-email-yet', term: m[0] })));
/**
 * Count tools (Ledger 12/17 4:25 PM, guards 1 and 3): a "last drawn" day is the nearest thing here to a "due" claim. Inside that block no
 * word may speak of a length of time without a draw, and the label stands on every part that shows such days.
 */
export const COUNT_GAP_WORDS = /\b(longest|missing|waiting|waited|gaps?|absent|absence)\b/gi;
export function lintCounts(page: string, html: string): SiteFinding[] {
  return [...html.matchAll(/<div data-cnt>([\s\S]*?)<\/div>/g)].flatMap(m => [
    ...[...visibleText(m[1]).matchAll(COUNT_GAP_WORDS)].map(w => ({ page, where: 'count tools', rule: 'no-gap-word', term: w[0] })),
    ...((m[1].match(/Counts of past draws\. Not a forecast\./g) ?? []).length < (m[1].match(/<h4>/g) ?? []).length ? [{ page, where: 'count tools', rule: 'count-label-missing', term: 'Counts of past draws. Not a forecast.' }] : [])]);
}

/** Visible text of an HTML document: tags, scripts and styles removed, entities decoded. */
export function visibleText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&middot;/g, '·').replace(/&nbsp;/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ').trim();
}

/**
 * Ledger 2026-12-15 5:12 PM, ruling 3: "winning numbers" is allowed on the site ONLY as the name of the lottery's own
 * drawn results, and only in these places: the page title, the meta description, a results heading and a results
 * table caption. A results heading or caption is marked `data-rl` by the renderer. Everywhere else, and every other
 * "win" form, stays banned by the no-win rule. A page that shows a board card may not carry the phrase in its body
 * within the card (the card is never marked).
 */
const RESULTS_LABEL = /\bwinning numbers\b/gi;
export const sparesResultsLabel = (text: string) => text.replace(RESULTS_LABEL, 'results');
const spareMarked = (html: string) => html.replace(/<(h2|h3|caption)\b([^>]*\bdata-rl\b[^>]*)>([\s\S]*?)<\/\1>/gi, (_m, tag: string, attrs: string, inner: string) => `<${tag}${attrs}>${sparesResultsLabel(inner)}</${tag}>`);

export function lintPage(path: string, html0: string): SiteFinding[] {
  const out: SiteFinding[] = [];
  out.push(...lintDailyEmail(path, visibleText(html0)));
  out.push(...lintCounts(path, html0));
  const title = sparesResultsLabel(/<title>([\s\S]*?)<\/title>/i.exec(html0)?.[1] ?? '');
  const desc = sparesResultsLabel(/<meta name="description" content="([^"]*)"/i.exec(html0)?.[1] ?? '');
  // og:title / og:description repeat the two above; nothing else in <head> may carry the phrase.
  const html = spareMarked(html0).replace(/<title>[\s\S]*?<\/title>/i, m => sparesResultsLabel(m));
  const h1s = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map(m => visibleText(m[1]));
  if (!title.trim()) out.push({ page: path, where: 'title', rule: 'title-missing', term: '' });
  if (h1s.length !== 1) out.push({ page: path, where: 'h1', rule: 'one-h1', term: String(h1s.length) });
  out.push(...lintText(path, 'title', title, { headline: true }));
  out.push(...lintText(path, 'description', desc, { headline: true }));
  for (const h of h1s) out.push(...lintText(path, 'h1', h, { headline: true }));
  out.push(...lintText(path, 'body', visibleText(html)));
  // MKT-108 (Ledger 2026-12-14): /pro/ states the schedule, never a promise of delivery, and never "optimal" or "best".
  if (path === '/pro/') for (const m of visibleText(html).matchAll(/\bevery morning\b|\bnever miss\b|\bwithout fail\b|\boptimal\b|\bbest\b/gi)) out.push({ page: path, where: 'body', rule: 'pro-page-word', term: m[0] });
  // JOIN-PROOF-1 / R-A: the record shows days, never a count, a rate or a run.
  if (path.startsWith('/record/')) for (const m of `${title} ${desc} ${visibleText(html)}`.matchAll(RECORD_COUNT_WORDS)) out.push({ page: path, where: 'body', rule: 'record-no-count', term: m[0] });
  // R1d — nothing of Meta's runs on the search site.
  if (/connect\.facebook\.net|fbq\(|facebook-domain-verification|fb-root/i.test(html)) out.push({ page: path, where: 'html', rule: 'no-meta-pixel', term: 'meta sdk / pixel' });
  // G3 — no script is needed to read a page; only the analytics beacon may load.
  const scripts = [...html.matchAll(/<script\b[^>]*>/gi)].map(m => m[0]).filter(s => !/application\/ld\+json/.test(s) && !/static\.cloudflareinsights\.com/.test(s) && s !== '<script data-hm>' && s !== OWN_TAG && !OWN_PAGE_JS.test(s));
  // SITE-SIZE-1: our own analytics file, by its exact line, once. Any other file, host or spelling is still refused.
  if (html.split(OWN_TAG).length > 2) out.push({ page: path, where: 'html', rule: 'one-own-script', term: OWN_TAG });
  // SEO-2 step 1: the page's own shared script, by its exact form, once.
  if ((html.match(/<script defer src="\/hm\.js\?v=/g) ?? []).length > 1) out.push({ page: path, where: 'html', rule: 'one-own-script', term: 'hm.js' });
  // Exactly one own inline script (sticky bar + the one grading motion, design 4.2).
  if ((html.match(/<script data-hm>/g) ?? []).length > 1) out.push({ page: path, where: 'html', rule: 'one-own-script', term: '' });
  if (scripts.length) out.push({ page: path, where: 'html', rule: 'no-client-script', term: scripts[0].slice(0, 60) });
  return out;
}
