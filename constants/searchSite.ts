/**
 * MKT-107 R1 (Ledger ruling 2026-12-13) — the search site and its one-way valve.
 *
 * hitmasterzk.com (apex + www) is the SEARCH SITE. Traffic flows one way:
 * Google/Bing → site → the Facebook free group. NO Meta surface and no YouTube
 * string may link to it or name it — not the Page, Instagram, either group, a
 * caption, comment, bio, sheet line, Buffer post, pixel or ad. MKT-81's reason
 * stands: Meta reviews the destination of a link.
 *
 * This file and /site are the only code that may spell the host.
 * `app_config.brand_domain` stays unread by Meta-bound code (R1f).
 * The join page (`join.` subdomain, /join in this repo) is that clean host: see the 2026-12-15 rule below.
 */
export const SEARCH_SITE_HOST = 'hitmasterzk.com';
export const SEARCH_SITE_ORIGIN = `https://${SEARCH_SITE_HOST}`;

/**
 * RULE CHANGE 2026-12-15 (Ledger order, operator rulings 12/15) — the valve now covers the member app too:
 * no Meta or YouTube surface may link to or name the search site OR the member app. The single
 * exception is the join page (JOIN_HOST), and only once the operator turns it on (JOIN_LINK_LIVE).
 * The join page itself never links to the main site or the member app (join/lint.ts).
 */
export const JOIN_HOST = `join.${SEARCH_SITE_HOST}`;
/** The operator's switch. false = even the join address is blocked on Meta and YouTube strings. Flip ONLY on his word. */
export const JOIN_LINK_LIVE: boolean = false;
/** Any pages.dev address of ours (member app, site preview, join test address). Never on a Meta or YouTube surface. */
export const OWN_TEST_HOST_RE = /hitmasterzk[a-z0-9-]*\s*\.\s*pages\s*\.\s*dev/i;
const DOT = '(?:\\.|\\(dot\\)|\\[dot\\]|\\bdot\\b)';
const ANY_HOST_RE = new RegExp(`((?:[a-z0-9-]+\\s*${DOT}\\s*)*)hitmasterzk\\s*${DOT}\\s*com`, 'gi');
export interface ValveHit { term: string; rule: 'no-search-site-link' | 'no-member-app-link' | 'join-link-not-live' }
/**
 * Every place `text` names one of our web addresses that a Meta or YouTube string may not carry.
 * `joinLive` is a parameter only so the rule can be tested both ways; callers leave it alone.
 */
export function valveHits(text: string, joinLive: boolean = JOIN_LINK_LIVE): ValveHit[] {
  const out: ValveHit[] = [];
  for (const m of text.matchAll(ANY_HOST_RE)) {
    const sub = (m[1] ?? '').toLowerCase();
    // The exception is the join host typed plainly; "join dot …" or "join . …" is not it.
    if (m[0].toLowerCase() === JOIN_HOST) { if (!joinLive) out.push({ term: m[0], rule: 'join-link-not-live' }); continue; }
    out.push({ term: m[0], rule: /^app\b/.test(sub) ? 'no-member-app-link' : 'no-search-site-link' });
  }
  const t = OWN_TEST_HOST_RE.exec(text);
  if (t) out.push({ term: t[0], rule: 'no-member-app-link' });
  return out;
}

/** LAUNCH-1 3d: the way back to the visitor's welcome, from the web app's sign-in pages and the site's after-email part. Not Ledger's words yet. */
export const WELCOME_BACK = 'Back to the welcome page';
export const WELCOME_URL = `${SEARCH_SITE_ORIGIN}/?welcome`;

/** Matches the host however it is typed in a caption: with www, spaces or "dot". */
export const SEARCH_SITE_RE = /hitmasterzk\s*(?:\.|\(dot\)|\[dot\]|\bdot\b)\s*com/i;

/**
 * The operator's mailbox on the same domain. For the web-only member pages
 * (sign-in, Account) and the site ONLY: never in a Meta- or YouTube-bound string (R1).
 */
export const MEMBER_HELP_EMAIL = `zerro@${SEARCH_SITE_HOST}`;
