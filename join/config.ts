/**
 * MKT-109 (Ledger order, operator rulings 2026-12-15) — THE JOIN PAGE.
 * Its own host and its own Pages project. It is the ONE address a Meta or YouTube surface may
 * link to (once the operator turns it on: JOIN_LINK_LIVE in constants/searchSite.ts), so it
 * follows the site's word rules (since 12/17, the operator's words: "Lift the wording limits on the join page.") and never names or
 * links the main site or the member app, but for the proof card's record link (JOIN-PROOF-1). Nothing here imports from /site except the list of
 * state and province names.
 */
import { JOIN_CONSENT_TEXT, JOIN_CONSENT_VERSION, LIST_MAIL_LIVE, LOGIN_CONSENT_TEXT, LOGIN_CONSENT_VERSION } from '../supabase/functions/_shared/webLead';
import { LEAD_COPY_NEXT, LIST_PRIVACY } from '../constants/leadCopyNext';
import { STREAMS } from '../site/streams';
import { MEMBER_HELP_EMAIL, SEARCH_SITE_ORIGIN } from '../constants/searchSite';
import { MEMBER_COPY } from '../constants/memberCopy';

export const SINCE = MEMBER_COPY.since;

export const JOIN = {
  /** Empty until the host is attached on the operator's word. Then exactly the join host: it is used for og:image and the canonical only. */
  get origin(): string { return process.env.JOIN_ORIGIN ?? ''; },
  /** Cloudflare Turnstile site key for this host, from the build's environment. Empty = the form answers "Something went wrong". */
  get siteKey(): string { return process.env.JOIN_TURNSTILE_SITE_KEY ?? ''; },
  /** Same host: the page posts to its own /lead, which passes the form on to our one function (join/functions/lead.ts). */
  endpoint: '/lead',
  /** The log-in page's own bot-check key: the SIGN-IN widget's site key (the sign-in service checks the token), never the forms' key. Empty = the page answers "Something went wrong". */
  get loginSiteKey(): string { return process.env.JOIN_LOGIN_TURNSTILE_SITE_KEY ?? ''; },
  /** Same host: the log-in page posts to its own /login-link (join/functions/login-link.ts). */
  loginEndpoint: '/login-link',
  /** The one outside link, shown after submit. */
  freeGroup: 'https://www.facebook.com/groups/3851453614997541',
  /**
   * JOIN-PROOF-1 (the operator's order, Ledger 12/18 7:25 PM): the ONE address of the main site on this host. `record` is the link under the
   * proof card, `proof` the public file the card is drawn from (yesterday's graded board). Front page only; join/lint.ts stops any other.
   */
  record: `${SEARCH_SITE_ORIGIN}/record/?src=join`,
  proof: `${SEARCH_SITE_ORIGIN}/proof.json`,
  budgetBytes: 40 * 1024,
} as const;

/**
 * The front. Ledger 12/17 11:45 AM: the account leads, the email list is the second, quieter choice. Since
 * 12/18 a sign-up gets one scored board (L1) and no daily email. The account block is the web app's create-account words.
 */
export const COPY = {
  title: 'HitMaster ZK6: create your free account',
  h1: MEMBER_COPY.createTitle,
  sub: "Today's six, every state's results, and your own record.",
  account: MEMBER_COPY.createButton,
  listHead: 'Not ready for an account?',
  list: "Leave your email. We'll send you one scored board, then write when the daily email starts.",
  email: 'Email address',
  state: 'Your state or province (optional)',
  button: 'Put me on the list',
  /** Shown: the consent without its first sentence, which stands above the form as `list`. */
  consent: JOIN_CONSENT_TEXT.replace("Leave your email. We'll send you one scored board, then write when the daily email starts. ", ''),
  below: 'A signal is one of the six combinations HitMaster posts each day. It is an entry on the record, not a prediction. HitMaster does not claim its signals are more likely to draw than any other combination.',
  footer: '18+ only. Not affiliated with or endorsed by any state or provincial gaming agency.',
  done: LIST_MAIL_LIVE ? LEAD_COPY_NEXT.joinDone : "You're on the list. One scored board is coming to your email, and we'll write when the daily email starts.",
  /** Ledger 12/17 11:45 AM, 3: after the form, the account again as a plain link. */
  doneLogin: 'Create your free account',
  doneButton: 'Open the free group',
  // Not in the order's join copy; taken from Part 1, which gives the only error lines.
  bad: "That doesn't look like an email address. Check it and try again.",
  fail: 'Something went wrong. Try again in a minute.',
} as const;
export const CONSENT = JOIN_CONSENT_VERSION;

/**
 * The log-in page, /login/ (Ledger queued order 2026-12-15 12:47 PM, Part B2). Ledger's copy, word for word.
 * `sub` is the canonical line (the join page's), `below` and the footer are the join page's, the two error lines are the join page's.
 */
export const LOGIN = {
  // AUTH-ID-1 (Ledger 2026-12-17 11:20 AM): this page does the web app's create-account job, so it carries the same words, with a
  // sign-in side (?mode=signin). No code is promised: this host has no place to type one.
  title: 'HitMaster ZK6: create your free account',
  h1: MEMBER_COPY.createTitle,
  sub: "Today's six, every state's results, and your own record. We email you a sign-in link. No password.",
  h1In: MEMBER_COPY.signInTitle,
  subIn: 'Enter your email. We send you a sign-in link. No password.',
  tagNew: MEMBER_COPY.tagNew, tagIn: MEMBER_COPY.tagSignIn,
  lead: MEMBER_COPY.haveAccountLead, cross: MEMBER_COPY.haveAccount, leadIn: MEMBER_COPY.newHereLead, crossIn: MEMBER_COPY.newHere,
  email: 'Email address',
  button: MEMBER_COPY.createButton,
  buttonIn: MEMBER_COPY.sendButton,
  also: LOGIN_CONSENT_TEXT,
  alsoVersion: LOGIN_CONSENT_VERSION,
  after: MEMBER_COPY.createSentTitle, afterIn: MEMBER_COPY.sentTitle, sent: MEMBER_COPY.sentBody, life: MEMBER_COPY.sentHelp, slow: MEMBER_COPY.slowMail,
  again: MEMBER_COPY.sendAgain, wrong: MEMBER_COPY.wrongAddress, change: MEMBER_COPY.differentEmail,
  bad: COPY.bad,
  fail: COPY.fail,
  /** Ledger 9:36 PM wording, ruled for this page in LAUNCH-1 section 0; and LAUNCH-1 2c. The same two lines as the app. */
  many: MEMBER_COPY.tooMany,
  day: MEMBER_COPY.dayFull,
  /** Not in the order: the share-preview sentence and the image's gold line. Drafts for Ledger. */
  description: "Today's six, every state's results, and your own record. Free. We email you a sign-in link, no password.",
  ogLine: 'Log in with your email. No password.',
} as const;

/** PRO-WEEK-1: the account door while the offer window is open at build time. The app's and the site's words since 12/17. */
export const PRO_WEEK_DOOR = { button: MEMBER_COPY.weekButton, line: 'No card. Ends by itself after 7 days.' } as const;

/** PRO7-1: /pro7/, the offer version of this page. Its words: constants/pro7Copy.ts. */
export { PRO7_PAGE } from '../constants/pro7Copy';

/** The privacy page of this host (Part 3). DRAFT until Ledger has read the paragraph. `{email}` = the contact address. `live` = email is being sent (MKT-110 C2 drafts). */
const WHAT: [string, string] = ['What this page collects', 'If you put your email address in the form, we keep the address, the state or province you chose (if any), which page the form was on, a short tag from the link that brought you (if it had one), the wording you agreed to, and the date and time.'];
const BOT: [string, string] = ['The bot check', 'The form runs a bot check by Cloudflare when you use it, which may set a cookie of its own. For one day we keep a scrambled form of your network address that cannot be read back, to stop repeat sign-ups. This page sets no other cookie and carries no tracking code.'];
/** DRAFT for Ledger (Part B): what the log-in page keeps. */
const LOGIN_PARA: [string, string] = ['The log-in page', 'If you use the log-in page, we send a one-time link to the address you enter and keep that address as your log-in, with the short tag from the link that brought you (if it had one). If you tick the box, the address also joins the email list described above.'];
export const privacyParas = (live: boolean = LIST_MAIL_LIVE): [string, string][] => live
  ? [WHAT, ['Why', LEAD_COPY_NEXT.why], ['The email', LEAD_COPY_NEXT.delivery], LOGIN_PARA, BOT, ['How to be removed', LEAD_COPY_NEXT.remove]]
  : [WHAT, ['Why', LIST_PRIVACY.why], ['The email', LIST_PRIVACY.delivery], LOGIN_PARA, BOT, ['How to be removed', LIST_PRIVACY.remove]];
export const PRIVACY = {
  title: 'Privacy | HitMaster ZK6',
  h1: 'Privacy',
  contact: MEMBER_HELP_EMAIL,
  paras: privacyParas(),
} as const;

export const STATES: { slug: string; name: string }[] = STREAMS
  .map(s => ({ slug: s.slug, name: s.covers ? `${s.name} (${s.covers.join(', ')})` : s.name }))
  .sort((a, b) => a.name.localeCompare(b.name));
