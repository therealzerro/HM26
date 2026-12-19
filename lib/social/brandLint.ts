/**
 * brandLint — tier-aware caption linter (SOCIAL-01).
 *
 * Encodes the Brand Rehab Skill Brief v2 (2026-05-18) §5 forbidden list and
 * §6 translation table as a mechanical check. The brief's core lesson: the
 * Two-Question filter and vocabulary rules must be MECHANICAL — "intuitive
 * 'this looks professional' judgment fails."
 *
 * Tier semantics (brief §4):
 *  - Tier 1 (public page) + Tier 3 (cross-posts): STRICT — full forbidden list.
 *  - Tier 2 (free group) + Tier 4 (Pro group): opted-in audiences; gambling
 *    vocabulary is allowed. Only universal rules apply (no guarantees, no
 *    hype/urgency, emoji cap).
 *
 * The edge function runs a server-side subset of the Tier-1 list as
 * defense-in-depth; this module is the full engine with suggestions.
 */

import { RETIRED_PRICE_RES, STALE_PRO_LINK_RES, FB_SIGNUP_URL_RE, SOCIAL_PRO_URL, PRICE_NOTICE } from '../../constants/proOffer';
import { valveHits } from '../../constants/searchSite';
import { HELPLINE, HELPLINE_OLD } from '../../constants/helpline';

export type SocialTier = 1 | 2 | 3 | 4;

/** MKT-95 — `blockId` names a whitelisted verbatim block (today only the Pro
 *  room price notice). The carve-out applies ONLY when the id AND the exact
 *  text both match; any edit to the block loses it. */
export interface LintOpts { blockId?: string; /** REEL-WEB-02: a Facebook caption or Page text with the web app switch on. */ webApp?: boolean }

/**
 * MKT-95 (Ledger order 2026-12-12) — the Pro offer rules, every tier, blocking:
 *  no-old-price      a retired Pro price
 *  no-stale-pro-link the retired pinned-comment link, or the Pro room URL (an
 *                    Admin hand-off destination, never caption text)
 *  pro-link-exact    any facebook.com sign-up link must equal SOCIAL_PRO_URL
 */
export function lintProOffer(text: string, opts: LintOpts = {}): LintViolation[] {
  const out: LintViolation[] = [];
  const notice = opts.blockId === PRICE_NOTICE.id && text === PRICE_NOTICE.text;
  if (!notice) {
    for (const re of RETIRED_PRICE_RES) {
      const m = re.exec(text);
      if (m) { out.push({ term: m[0].trim(), rule: 'no-old-price', suggestion: 'the current Pro price (constants/proOffer.ts ← app_config.pro_price_display)', blocking: true }); break; }
    }
  }
  for (const re of STALE_PRO_LINK_RES) {
    const m = re.exec(text);
    if (m) { out.push({ term: m[0], rule: 'no-stale-pro-link', suggestion: SOCIAL_PRO_URL, blocking: true }); break; }
  }
  for (const raw of text.match(FB_SIGNUP_URL_RE) ?? []) {
    // sentence punctuation after a URL is not part of it; the slash is
    const url = raw.replace(/[.,;:!?]+$/, '');
    if (url !== SOCIAL_PRO_URL) { out.push({ term: url, rule: 'pro-link-exact', suggestion: SOCIAL_PRO_URL, blocking: true }); break; }
  }
  return out;
}

export interface LintViolation {
  term: string;          // the matched text
  rule: string;          // which rule fired
  suggestion?: string;   // approved replacement from the translation table
  blocking: boolean;     // blocks publish (vs advisory)
}

export interface LintResult {
  ok: boolean;                 // no blocking violations
  violations: LintViolation[];
  emojiCount: number;
  length: number;
}

/** Forbidden vocabulary for Tier 1/3, with §6 translation-table suggestions. */
const STRICT_VOCAB: { re: RegExp; suggestion: string }[] = [
  { re: /\blottery\b/gi, suggestion: 'numerical pattern analysis / public data' },
  { re: /\blotto\b/gi, suggestion: 'numerical pattern analysis' },
  { re: /\bpick ?3\b/gi, suggestion: '(omit the game name on public posts)' },
  { re: /\bwinning numbers\b/gi, suggestion: 'pattern matches / detected signals' },
  { re: /\bwinners?\b/gi, suggestion: 'members who outperform' },
  { re: /\bwinning\b/gi, suggestion: 'succeeding / outperforming' },
  { re: /\bwon\b/gi, suggestion: 'verified / aligned with observed outcomes' },
  { re: /\bwin\b/gi, suggestion: 'succeed / outperform' },
  { re: /\bdaily picks\b/gi, suggestion: 'daily signals / intelligence reports' },
  { re: /\bhot picks\b/gi, suggestion: 'top signals / top patterns' },
  { re: /\btoday'?s picks\b/gi, suggestion: "today's signals / today's intelligence" },
  { re: /\bpicks?\b/gi, suggestion: 'signals / intelligence reports / data drops' },
  { re: /\bdaily heat\b/gi, suggestion: 'Daily Intelligence / Daily Data Drop' },
  { re: /\bstraight\b/gi, suggestion: 'STRAIGHT MATCH (exact)' },
  { re: /\bbox\b/gi, suggestion: 'BOX MATCH (partial)' },
  { re: /\bplay(s|ed|ing)?\b/gi, suggestion: 'use / engage / apply' },
  { re: /\bgambl(e|ing|er)\b/gi, suggestion: '(remove — no gambling framing)' },
  { re: /\bbet(s|ting)?\b/gi, suggestion: '(remove — no gambling framing)' },
  { re: /\bluck(y)?\b/gi, suggestion: '(remove — data, not luck)' },
  { re: /\bfortune\b/gi, suggestion: '(remove — data, not luck)' },
  { re: /\bjackpot\b/gi, suggestion: '(remove)' },
  { re: /\bpayout\b/gi, suggestion: '(remove)' },
  { re: /\bget rich\b/gi, suggestion: '(remove — no get-rich framing)' },
  { re: /\beasy money\b/gi, suggestion: '(remove — no get-rich framing)' },
];

const HABIT = '\\b(?:every (?:single )?(?:morning|day|board|night)|every single|each (?:morning|day)|always|daily|a day)\\b';
const GAP = '[^.!?|\\n]{0,90}?';
const BEFORE = '\\b(?:before (?:the|any|each|every|its)(?: first)? draws?\\b|before results)';
/** Captions and briefs. The last rule also guards the site, the join page and the web app (Ledger 12/17 11:40 AM): HABIT_BEFORE_DRAW. */
const CAPTION_ONLY: typeof UNIVERSAL_VOCAB = [
  // CAPTION-FIX-1 (Ledger 12/17 11:25 AM, R-C as amended 12/16): "before the draw" is said of today's board or an on-time past
  // board, never of every day. A habit word and the claim in one sentence is blocked; say "today's" instead.
  { re: new RegExp(`${HABIT}${GAP}${BEFORE}|${BEFORE}${GAP}${HABIT}`, 'gi'), rule: 'no-habit-before-draw', suggestion: "say it of today's board only: \"posted this morning before the draw\"" },
  // CAPTION-FIX-2 (operator, 2026-12-18): no caption says when the free week closes.
  { re: /\bfree week closes\b|\bcloses Dec(?:ember|\.)? 24\b/gi, rule: 'no-week-closes', suggestion: '(remove: "7 days of Pro free. No card. Ends by itself." is the whole offer line)' },
];
/** The site, the join page and the web app (Ledger 12/19 2:35 AM): no promise of a time of day (R-C), and no start date of the record in copy. Captions keep their own rules.
 * Spared, and only these: the two statistics sentences that must say which draws were counted ("Since April 9, 2026, in any order: …" and "… in any order, since April 9, 2026."). */
export const NO_MORNING_NO_START = { re: /\b(?:every|each)\s+(?:single\s+)?morning\b|(?<!\bin any order, )\bsince\s+Apr(?!il \d{1,2}, \d{4}, in any order\b)/gi, rule: 'no-morning-no-start-date', suggestion: '(remove: say what is posted, not when; "On the record", with no date)' };
/** Ledger 12/19 5:30 AM: the reel captions and the posting lines hold it too. */
CAPTION_ONLY.push({ re: /\b(?:every|each)\s+(?:single\s+)?morning\b/gi, rule: 'no-every-morning', suggestion: '(remove: no time word, e.g. "Six signals a day.")' });
export const HABIT_BEFORE_DRAW = CAPTION_ONLY.find(r => r.rule === 'no-habit-before-draw')!;
/**
 * Rules for every PUBLIC string: captions (every tier), the site, the join page, the share pictures' words and every email.
 * Not for the signed-in app, where the Pro offer and the tool itself may name the benefit (so not in scripts/check-brand-voice.ts).
 *  - WTP-RULE-1 (operator, Ledger 12/17 9:55 PM): "The 'where to play' benefit is never promoted publicly. It only appears within
 *    the end-funnel call to action for Free members." "How to play in every state" may still be named.
 *  - HELPLINE-1: the old helpline number never comes back (constants/helpline.ts).
 */
export const PUBLIC_ONLY: { re: RegExp; rule: string; suggestion: string }[] = [
  { re: /\bwhere\s+(?:to|you\s+can|you\s+may|one\s+can)\s+play\b|\bplay(?:ing)?\s+online\b|\bwhere-to-play\b|\bplay\s+all\s+states\b/gi, rule: 'no-where-to-play-public', suggestion: '(remove: WTP-RULE-1, never on a public surface; "how to play in every state" may stay)' },
  // OPEN-TIMES-1 (Ledger 12/19 5:25 AM): the opening times before it. 8:45 AM anywhere; 4:30 PM and Free at 8:30 AM only where a board opens (a draw may be at 4:30).
  { re: /\b8:4[56]\b(?!\s*p\.?m)|\b(?:opens?|opened|boards?|releases?d?|to\s+free)\b[^.\n]{0,60}\b4:30\s*p\.?m|\b(?:to|for)\s+free\b[^.\n;·]{0,25}\b8:30\s*a\.?m/gi, rule: 'old-opening-time', suggestion: 'read it from constants/openTimes.ts' },
  { re: HELPLINE_OLD, rule: 'old-helpline', suggestion: `${HELPLINE} (HELPLINE-1)` },
];
/** Universal rules — apply to EVERY tier (brief: Tier 2/4 still ban these). */
export const UNIVERSAL_VOCAB: { re: RegExp; rule: string; suggestion: string }[] = [
  { re: /\bguaranteed( wins?| results?)?\b/gi, rule: 'no-guarantees', suggestion: '(remove — never imply guaranteed outcomes)' },
  { re: /\bdon'?t miss out\b/gi, rule: 'no-urgency-hype', suggestion: 'calm, measured framing' },
  { re: /\blast chance\b/gi, rule: 'no-urgency-hype', suggestion: 'calm, measured framing' },
  { re: /\bact now\b/gi, rule: 'no-urgency-hype', suggestion: 'calm, measured framing' },
  // Locked vocab law (§4a) — forbidden match labels on EVERY surface. The only
  // approved labels are MATCH / BOX MATCH (box) and STRAIGHT MATCH (exact).
  { re: /\bpartial match\b/gi, rule: 'vocab-law', suggestion: 'BOX MATCH' },
  { re: /\bhits?\b/gi, rule: 'vocab-law', suggestion: 'MATCH / verified match' },
  // STAT-01 Phase 6 (content agent, 2026-09-21) — R-B, permanent, ALL tiers:
  // no copy states or implies the signals are likelier than other combinations
  // to draw. Phase 3 measured the boards at chance (lift 0.98, CI 0.90–1.07).
  // "due to" is ordinary English and is excluded from the "due" match.
  { re: /\bedge\b/gi, rule: 'no-edge-claim', suggestion: '(remove — the record is the claim, R-B)' },
  { re: /\badvantage\b/gi, rule: 'no-edge-claim', suggestion: '(remove — R-B)' },
  { re: /\bodds\b/gi, rule: 'no-edge-claim', suggestion: '(remove — R-B)' },
  { re: /\bfavou?red\b/gi, rule: 'no-edge-claim', suggestion: '(remove — R-B)' },
  { re: /\b(over)?due\b(?!\s+to\b)/gi, rule: 'no-edge-claim', suggestion: '(remove — no overdue framing, R-B)' },
  { re: /\bpressure\b/gi, rule: 'no-edge-claim', suggestion: '(remove — R-B)' },
  { re: /\bhot\b/gi, rule: 'no-edge-claim', suggestion: '(remove — R-B)' },
  { re: /\bcold\b/gi, rule: 'no-edge-claim', suggestion: '(remove — R-B)' },
  { re: /\btrend(s|ing|y)?\b/gi, rule: 'no-edge-claim', suggestion: '(remove — R-B)' },
  // Ledger 12/19 7:45 AM, after PLACE-LABELS-1: no copy says the six are ranked, so none hints at an order. "No ranking makes any combination likelier." stays.
  { re: /\b(?:top-)?ranked\b/gi, rule: 'no-ranked', suggestion: 'scored' },
  // STAT-01 Phase 6 §3 — a day's grading is a record entry, never rolled into
  // a streak or a running total.
  { re: /\bstreak\b/gi, rule: 'no-streak', suggestion: '(remove — one day is a record entry, never a streak)' },
  { re: /\bin a row\b/gi, rule: 'no-streak', suggestion: '(remove — no streaks)' },
  { re: /\bthis month\b/gi, rule: 'no-streak', suggestion: '(remove — no running totals)' },
  { re: /\bso far\b/gi, rule: 'no-streak', suggestion: '(remove — no running totals)' },
  // STAT-01 Phase 6 — R-A: no aggregate match count as a hook, headline or
  // selling line. A count may sit INSIDE a record (a day's receipts); these
  // shapes are the rolled-up forms the 9/21 ruling retired.
  { re: /\b\d+\s+of\s+\d+\s+days\b/gi, rule: 'no-aggregate-count', suggestion: '(remove — "N of 30 days" is retired, R-A)' },
  { re: /\b\d+\s+(verified|matches|matched|signals)[^.\n]{0,40}\b(last|past)\s+\d+\s+days\b/gi, rule: 'no-aggregate-count', suggestion: '(remove — no rolling counts, R-A)' },
  { re: /\b\d+-day\s+(record|total|count)\b/gi, rule: 'no-aggregate-count', suggestion: '(remove — no rolling counts, R-A)' },
  { re: /\b(total|record)\s+(is\s+)?now\s+\d+\b/gi, rule: 'no-aggregate-count', suggestion: '(remove — no running totals, R-A)' },  // MKT-94 (Ledger ruling 2026-12-12) — the three stay-rules that had no lint
  // until now. All tiers, blocking.
  // (1) Never a Pro subscriber / member count in any copy. A number followed
  //     by a membership noun; "42 states" and "six signals" are untouched.
  // A number that is the tail of a date ("12/12 member brief") is not a count:
  // the lookbehind skips digits preceded by a slash or another digit.
  { re: /(?<![\d\/])\d[\d,]*\+?\s+(pro\s+|paid\s+|paying\s+|active\s+)?(members?|subscribers?|supporters?)\b/gi, rule: 'no-subscriber-count', suggestion: '(remove — never quote a Pro or member count)' },
  // (2) "official" never describes the draw results or their source (BUG-181,
  //     STAT-01 addendum 3: the results source is not the lotteries' own feed).
  { re: /\bofficial(ly)?\b/gi, rule: 'no-official', suggestion: 'the draw results' },
  // (3) STAT-01 G6: the bare "40+ STATES" is retired — only true with
  //     "& PROVINCES" / "and provinces" (42 = 37 states + 5 provinces).
  { re: /\b40\s?\+/g, rule: 'no-40-plus', suggestion: '42 states and provinces' },
];

/** US state abbreviations — for PUBLIC/cross-post attribution detection (§6).
 *  Exported (MKT-16) so the public capture's state suppression hides exactly
 *  the set this lint flags — two lists would drift, and the relabelled frame
 *  would fail the audit that shaped it. */
export const STATE_CODES = new Set([
  // ⚠ DELIBERATELY PARTIAL — this token check runs over free English prose,
  // and the omitted codes are the word collisions: IN, OK, OR, ME, OH, HI …
  // appear inside ordinary caps copy ("RESOLVED IN"), so listing them would
  // flag every heading. The CAPTURE side cannot accept that gap — an "OK 1×"
  // attribution chip passed this check on the first public render (MKT-16,
  // 2026-07-30) — so scripts/reel-relabel.ts carries a COMPLETE 50+DC set and
  // applies it only to attribution-SHAPED strings, where no English word can
  // collide. Widen THAT set, not this one, for capture coverage.
  'AZ','AR','CA','CO','CT','DE','FL','GA','ID','IL','IA','KS','KY','LA','MD','MI',
  'MN','MS','MO','NE','NV','NJ','NM','NY','NC','ND','SC','SD','TN','TX','VA','VT',
  'WA','WV','WI','DC',
]);

/** Exported so the tier-4 register rule (constants/socialPlatforms.ts) thins
 *  emoji by the SAME definition this file caps them by — two copies would drift
 *  and the reshaped caption would fail the lint that shaped it. Safe to share:
 *  every consumer uses .match/.replace, which reset lastIndex; a bare .test on a
 *  /g regex would not. */
export const EMOJI_RE = /\p{Extended_Pictographic}/gu;

/** Session labels paired with numbers are Tier-1 forbidden (brief §5). */
const SESSION_LABEL_RE = /\b(midday|evening|all-?day)\b/gi;

/**
 * MKT-107 R1c — the one-way valve. Every string that passes through lintCaption
 * is bound for a Meta surface or YouTube, and none of them may name or link the
 * search site. Blocking on every tier; there is no carve-out.
 */
export function lintSearchSite(text: string, webApp = false, proRoom = false): LintViolation[] {
  // 2026-12-15: the valve also covers the member app; the join page is the one exception, once the operator turns it on.
  const why = { 'no-search-site-link': '(remove — no Meta or YouTube string links to the search site, MKT-107 R1)', 'no-member-app-link': '(remove — no Meta or YouTube string links to the member app, rule of 2026-12-15)', 'join-link-not-live': '(remove — the join page is not turned on yet; the operator turns it on)' } as const;
  return valveHits(text, undefined, webApp, webApp && proRoom).map(h => ({ term: h.term, rule: h.rule, suggestion: why[h.rule], blocking: true }));
}

export function lintCaption(caption: string, tier: SocialTier, opts: LintOpts = {}): LintResult {
  const violations: LintViolation[] = [...lintProOffer(caption, opts), ...lintSearchSite(caption, opts.webApp === true, tier === 4)];
  const noticeBlock = opts.blockId === PRICE_NOTICE.id && caption === PRICE_NOTICE.text;
  const strict = tier === 1 || tier === 3;

  if (strict) {
    for (const { re, suggestion } of STRICT_VOCAB) {
      re.lastIndex = 0;
      const m = re.exec(caption);
      if (m) violations.push({ term: m[0], rule: 'forbidden-vocab', suggestion, blocking: true });
    }
    // Session labels: advisory on captions (hard-forbidden only when paired
    // with numbers in images; captions should still prefer omitting them).
    SESSION_LABEL_RE.lastIndex = 0;
    const sm = SESSION_LABEL_RE.exec(caption);
    if (sm) violations.push({ term: sm[0], rule: 'session-label', suggestion: 'daytime / nighttime / omit time-of-day', blocking: /\d{3}/.test(caption) });
  }

  for (const { re, rule, suggestion } of [...UNIVERSAL_VOCAB, ...CAPTION_ONLY, ...PUBLIC_ONLY]) {
    if (noticeBlock && rule === 'no-habit-before-draw') continue;   // the one-time price notice, pinned word for word
    re.lastIndex = 0;
    const m = re.exec(caption);
    if (m) violations.push({ term: m[0], rule, suggestion, blocking: true });
  }

  // 3-digit numbers in a Tier-1/3 caption. Pick-formatted digits are blocking;
  // a count followed by a word ("131 draws graded") is the brief's "clearly
  // statistical" usage → advisory only. (⚠ 9/21: the rolled-up example this
  // comment used to cite — "131 verified matches over 30 days" — is now
  // BLOCKED by the no-aggregate-count rule above, R-A.)
  if (strict) {
    const pickFormatted = caption.match(/\d\s*[-·.]\s*\d\s*[-·.]\s*\d|\{\s*\d\s*,\s*\d\s*,\s*\d\s*\}/);
    if (pickFormatted) {
      violations.push({ term: pickFormatted[0], rule: 'three-digit-number', suggestion: 'no pick-formatted digits on public/cross-post captions', blocking: true });
    } else {
      const standalone = /(?<!\d)(\d{3})(?!\d)(\s*\w?)/.exec(caption);
      if (standalone) {
        const followedByWord = /^\s+[A-Za-z]/.test(caption.slice((standalone.index ?? 0) + 3));
        violations.push({
          term: standalone[1],
          rule: 'three-digit-number',
          suggestion: followedByWord
            ? 'confirm this is a statistical count, not signal data'
            : 'no standalone 3-digit numbers on public/cross-post captions',
          blocking: !followedByWord,
        });
      }
    }

    // §6 PUBLIC discipline (also cross-post to strangers): no pricing, no
    // Pro/upgrade language, no state-code attribution.
    const pricing = caption.match(/\$\s?\d|\/mo\b/i);
    if (pricing) violations.push({ term: pricing[0], rule: 'public-no-pricing', suggestion: 'no pricing on public/cross-post (§6)', blocking: true });
    const proLang = caption.match(/\b(pro tier|pro members?|inner[- ]circle|upgrade)\b/i);
    if (proLang) violations.push({ term: proLang[0], rule: 'public-no-pro-language', suggestion: 'no Pro/upgrade language on public/cross-post (§6)', blocking: true });
    for (const tok of caption.match(/\b[A-Z]{2}\b/g) ?? []) {
      if (STATE_CODES.has(tok)) {
        violations.push({ term: tok, rule: 'public-no-state-code', suggestion: 'no state-code attribution on public/cross-post (§6) — aggregate only', blocking: true });
        break;
      }
    }
  }

  // §6 PRO discipline, as re-ruled by MKT-82 F4 (2026-10-10): "Pro is never
  // commercial — no pricing, no sales lines, no first-access framing." FREE is
  // the only surface where pricing is allowed. The first-access / inner-circle
  // shapes are BLOCKING here since the F4 family rewrite (2026-10-10 evening,
  // content agent order v7.16): captions.ts / reel-captions.ts / endcard-
  // config.ts no longer carry them, so the daily run passes.
  if (tier === 4) {
    // MKT-95: the one-time price notice is the single sanctioned price in the Pro room.
    const pricing = noticeBlock ? null : caption.match(/\$\s?\d|\/mo\b/i);
    if (pricing) violations.push({ term: pricing[0], rule: 'pro-no-pricing', suggestion: 'no pricing on the Pro group (§6) — Pro is never commercial', blocking: true });
    const upgrade = caption.match(/\bupgrade\b|\bsubscribe now\b/i);
    if (upgrade) violations.push({ term: upgrade[0], rule: 'pro-no-commercial', suggestion: 'no commercial framing on the Pro group (§6)', blocking: true });
    const firstAccess = caption.match(/first[- ]access|inner[- ]circle/i);
    if (firstAccess) violations.push({ term: firstAccess[0], rule: 'pro-no-commercial', suggestion: 'Pro is never commercial — no pricing, no sales lines, no first-access framing (MKT-82 F4)', blocking: true });
  }

  // Emoji cap (brief §5: >3 is too many; quality gate says 1-3)
  const emojiCount = (caption.match(EMOJI_RE) ?? []).length;
  if (emojiCount > 3) {
    violations.push({ term: `${emojiCount} emoji`, rule: 'emoji-cap', suggestion: 'maximum 3 emoji per post', blocking: true });
  }

  // Caps-lock dominance (forbidden tone element)
  const letters = caption.replace(/[^a-zA-Z]/g, '');
  if (letters.length > 30) {
    const upperRatio = (letters.replace(/[^A-Z]/g, '').length) / letters.length;
    if (upperRatio > 0.5) {
      violations.push({ term: 'CAPS-LOCK dominance', rule: 'tone', suggestion: 'sentence case, calm and measured', blocking: false });
    }
  }

  // Length advisory (Facebook optimum ~150-300 chars per the quality gate)
  if (caption.length > 600) {
    violations.push({ term: `${caption.length} chars`, rule: 'length', suggestion: 'Facebook optimum is ~150-300 characters', blocking: false });
  }

  return {
    ok: !violations.some(v => v.blocking),
    violations,
    emojiCount,
    length: caption.length,
  };
}
