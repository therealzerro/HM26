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
 * The join page itself never links to the main site or the member app (join/lint.ts), but for its proof card's one link to the public
 * record and the file it is drawn from (JOIN-PROOF-1, the operator's order, 2026-12-18).
 */
export const JOIN_HOST = `join.${SEARCH_SITE_HOST}`;
/** The operator's switch. false = even the join address is blocked on Meta and YouTube strings. Flip ONLY on his word. */
export const JOIN_LINK_LIVE: boolean = true;   // ON 2026-12-17: the operator turned the console join_link switch on (PW8)
/**
 * LAUNCH-1 section 5 (Ledger 2026-12-15/16): the one switch for the web app's opening on Facebook. The operator turns it on on 12/18.
 * Off: no reel, caption or sheet carries any of it. On, a reel carries these words as typed text, never a link: the line in its first
 * three seconds and the three lines on its end card. They are the only place a Meta or YouTube picture may spell the bare host.
 */
export const FB_SITE_LINK_LIVE: boolean = true;
/** LAUNCH-1 5c: the one switch also opens the join address, as a link, to the valve below. Nothing else it blocks changes. */
export const JOIN_LINK_ON: boolean = JOIN_LINK_LIVE || FB_SITE_LINK_LIVE;
export const REEL_OPEN_LINE = `WEB APP OPEN · ${SEARCH_SITE_HOST.toUpperCase()}`;
/**
 * REEL-WEB-02 (Ledger 12/17 2:35 AM): the new last card of every reel, after a 2.5 s beat of the real web app. The site address
 * large, "Sign in free", and while the launch offer is open "7 days of Pro free". One covered tile; no figure, no claim.
 * These replace the three lines that used to sit on each reel's own end card.
 */
export const REEL_END_CARD = { eyebrow: 'THE WEB APP IS OPEN', host: SEARCH_SITE_HOST, signIn: 'SIGN IN FREE', proWeek: '7 DAYS OF PRO FREE' } as const;
/** The words over the web app beat. */
export const REEL_APP_BEAT = { top: 'THE HITMASTER WEB APP', bottom: "EVERY STATE'S RESULTS" } as const;

/**
 * The member app's address. CAPTION-FIX-2 (2026-12-18): the one place a Facebook string may carry it is a Pro room caption (tier 4),
 * typed plainly, while FB_SITE_LINK_LIVE is on. Every other Meta or YouTube string stays blocked.
 */
export const MEMBER_APP_HOST = `app.${SEARCH_SITE_HOST}`;
/** Any pages.dev address of ours (member app, site preview, join test address). Never on a Meta or YouTube surface. */
export const OWN_TEST_HOST_RE = /hitmasterzk[a-z0-9-]*\s*\.\s*pages\s*\.\s*dev/i;
const DOT = '(?:\\.|\\(dot\\)|\\[dot\\]|\\bdot\\b)';
const ANY_HOST_RE = new RegExp(`((?:[a-z0-9-]+\\s*${DOT}\\s*)*)hitmasterzk\\s*${DOT}\\s*com`, 'gi');
/** CONTENT-LEDGER-1: the one path a caption may carry after the host, a post's own short code (lib/social/postLink.ts). */
const CODE = '(?:\\/[abemvsr][fpwx][wiy]?\\d{4})?';
const SITE_HOME_RE = new RegExp(`(^|[\\s(])(?:https?:\\/\\/)?(?:www\\.)?hitmasterzk\\.com${CODE}\\/?(?![\\w.-]|\\/?[A-Za-z0-9?#])`, 'gim');
const APP_HOME_RE = new RegExp(`(^|[\\s(])(?:https?:\\/\\/)?app\\.hitmasterzk\\.com${CODE}\\/?(?![\\w.-]|\\/?[A-Za-z0-9?#])`, 'gim');
export interface ValveHit { term: string; rule: 'no-search-site-link' | 'no-member-app-link' | 'join-link-not-live' }
/**
 * Every place `text` names one of our web addresses that a Meta or YouTube string may not carry.
 * `joinLive` is a parameter only so the rule can be tested both ways; callers leave it alone.
 */
/** `siteLive`: the string is a Facebook caption or Page text and the web app switch (FB_SITE_LINK_LIVE) is on: the site's home
 *  address may pass (REEL-WEB-02). Strict by default: YouTube, Instagram and the repo at rest never pass it. */
export function valveHits(text: string, joinLive: boolean = JOIN_LINK_ON, siteLive: boolean = false, appLive: boolean = false): ValveHit[] {
  const out: ValveHit[] = [];
  // REEL-WEB-02 (Ledger 12/17 2:35 AM): while the web app switch is on, a caption may carry the site's home address, typed
  // plainly (with or without https:// and www.) after a space or a line start, never a path. Every other address of ours stays blocked.
  if (siteLive) text = text.replace(SITE_HOME_RE, '$1');
  if (appLive) text = text.replace(APP_HOME_RE, '$1');   // the Pro room only (CAPTION-FIX-2)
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
