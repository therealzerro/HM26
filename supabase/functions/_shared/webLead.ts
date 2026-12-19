/**
 * MKT-109 (Ledger order 2026-12-15) — the rules of one sign-up to the web lead list.
 * Pure: no network, no clock, no Deno API, so the same file is tested from jest
 * (__tests__/webLead.test.ts) and used by the edge function (web-lead).
 */

/**
 * MKT-110 C2 (Ledger 2026-12-15) — THE ONE SWITCH for "the list now gets email".
 * OFF: the forms and privacy texts of today: one scored board (L1), no daily email (CONSENT-WORDS-1, 12/18).
 * ON:  they read the redrafted lines (constants/leadCopyNext.ts) and carry the new consent version.
 * It turns on only on the operator's word, with the first send. Nothing here sends anything.
 */
export const LIST_MAIL_LIVE = false;

/** Every consent sentence ever shown under the forms, by version. A change of wording is a new version; an old one is never edited or removed. */
export const CONSENTS = {
  '2026-12-15a': 'One email a day. Free. Unsubscribe any time. 18 and over.',
  // DRAFT for Ledger (C2): shown only once LIST_MAIL_LIVE is on.
  '2026-12-15b': 'We email you the latest board now, then one email a day. Free. Unsubscribe any time. 18 and over.',
  // The log-in page's own box (Ledger 12:47 PM order, B4): the label of the unticked box IS the consent.
  'login-2026-12-15a': 'Also send me the daily board email.',
  // Ledger 12/17 11:45 AM and 12:30 PM: no list email is sent yet, so the join host no longer promises one a day.
  'join-2026-12-17a': "Leave your email and we'll write when the daily board email starts. Free. Unsubscribe any time. 18 and over.",
  // Ledger 12/17 2:55 PM: the site's box says the same until list email starts.
  'site-2026-12-17a': "We'll write when the daily board email starts. Free. Unsubscribe any time. 18 and over.",
  'login-2026-12-17a': 'Tell me when the daily board email starts.',
  // CONSENT-WORDS-1 (Ledger 12/18 7:00 PM, the operator 7:09 PM): one scored board now (L1), then a note when a daily email starts.
  'site-2026-12-18a': "We'll send you one scored board, then write when the daily email starts. Free. Unsubscribe any time. 18 and over.",
  'join-2026-12-18a': "Leave your email. We'll send you one scored board, then write when the daily email starts. Free. Unsubscribe any time. 18 and over.",
} as const;
export type ConsentVersion = keyof typeof CONSENTS;
/** The consent sentence under the site's box today. */
export const CONSENT_VERSION: ConsentVersion = LIST_MAIL_LIVE ? '2026-12-15b' : 'site-2026-12-18a';
export const CONSENT_TEXT: string = CONSENTS[CONSENT_VERSION];
/** The log-in page's box. A row from that page carries a 'login-' version (this one, or the one a page still open shows) and no other; no other page may send it. */
export const LOGIN_CONSENT_VERSION: ConsentVersion = 'login-2026-12-17a';
export const LOGIN_CONSENT_TEXT: string = CONSENTS[LOGIN_CONSENT_VERSION];
export const LOGIN_PAGE = 'join_login';
/** The join page's own sentence, under its list form. With list email on, it goes back to the shared one. */
export const JOIN_CONSENT_VERSION: ConsentVersion = LIST_MAIL_LIVE ? CONSENT_VERSION : 'join-2026-12-18a';
export const JOIN_CONSENT_TEXT: string = CONSENTS[JOIN_CONSENT_VERSION];

/** Where a form can sit. Anything else is refused: the table never holds a free-typed page. */
export const SOURCE_PAGES = ['site_home', 'site_today', 'site_free', 'site_stream', 'join', 'join_login'] as const;
export type SourcePage = (typeof SOURCE_PAGES)[number];

/** One address, lower-cased. null = "That doesn't look like an email address." */
export function cleanEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const e = raw.trim().toLowerCase();
  if (e.length < 6 || e.length > 254) return null;
  // one @, a name, a host with a dot, no spaces or control characters; the host's last label is letters
  if (!/^[a-z0-9._%+-]{1,64}@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,24}$/.test(e)) return null;
  if (e.includes('..')) return null;
  return e;
}

/** ?src= : letters, digits and underscore only, 24 at most. Anything else is dropped (null), never stored. */
export function cleanSourceTag(raw: unknown): string | null {
  return typeof raw === 'string' && /^[A-Za-z0-9_]{1,24}$/.test(raw) ? raw : null;
}

/** A stream code from the caller's own list (the 42 states and provinces). Unknown or empty → null. */
export function cleanStream(raw: unknown, known: readonly string[]): string | null {
  return typeof raw === 'string' && known.includes(raw) ? raw : null;
}

export function cleanSourcePage(raw: unknown): SourcePage | null {
  return typeof raw === 'string' && (SOURCE_PAGES as readonly string[]).includes(raw) ? (raw as SourcePage) : null;
}

export interface LeadInput { email: string; stream: string | null; source_page: SourcePage; source_tag: string | null; consent_text_version: string }
export type LeadCheck = { ok: true; lead: LeadInput } | { ok: false; error: 'email' | 'bad_request' };

/**
 * Everything the function accepts from a form, checked. The consent version must be one this file knows,
 * and the row keeps the version the page really showed: a page loaded before a wording change still
 * sends the old one, and the function and the pages need not change in the same minute.
 */
export function checkLead(body: unknown, knownStreams: readonly string[]): LeadCheck {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const source_page = cleanSourcePage(b.page);
  if (!source_page || typeof b.consent !== 'string' || !Object.prototype.hasOwnProperty.call(CONSENTS, b.consent)) return { ok: false, error: 'bad_request' };
  if ((source_page === LOGIN_PAGE) !== b.consent.startsWith('login-')) return { ok: false, error: 'bad_request' };
  const email = cleanEmail(b.email);
  if (!email) return { ok: false, error: 'email' };
  return { ok: true, lead: { email, stream: cleanStream(b.stream, knownStreams), source_page, source_tag: cleanSourceTag(b.src), consent_text_version: b.consent } };
}

/** Rate limits, per hour. Checked in the database, in the same transaction as the insert. */
export const LIMITS = { perAddressPerHour: 3, perNetworkPerHour: 10 } as const;

/** Browser origins allowed to call the function. A test address is listed by its full origin, never by a wildcard. */
export function originAllowed(origin: string | null, allowed: readonly string[]): boolean {
  return !!origin && allowed.includes(origin);
}
