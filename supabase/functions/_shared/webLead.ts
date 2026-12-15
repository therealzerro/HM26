/**
 * MKT-109 (Ledger order 2026-12-15) — the rules of one sign-up to the web lead list.
 * Pure: no network, no clock, no Deno API, so the same file is tested from jest
 * (__tests__/webLead.test.ts) and used by the edge function (web-lead).
 */

/** The consent sentence shown under both forms. A change of wording is a new version. */
export const CONSENT_VERSION = '2026-12-15a';
export const CONSENT_TEXT = 'One email a day. Free. Unsubscribe any time. 18 and over.';

/** Where a form can sit. Anything else is refused: the table never holds a free-typed page. */
export const SOURCE_PAGES = ['site_home', 'site_today', 'site_free', 'site_stream', 'join'] as const;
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

/** Everything the function accepts from a form, checked. The consent version must be the one on the page today. */
export function checkLead(body: unknown, knownStreams: readonly string[]): LeadCheck {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const source_page = cleanSourcePage(b.page);
  if (!source_page || b.consent !== CONSENT_VERSION) return { ok: false, error: 'bad_request' };
  const email = cleanEmail(b.email);
  if (!email) return { ok: false, error: 'email' };
  return { ok: true, lead: { email, stream: cleanStream(b.stream, knownStreams), source_page, source_tag: cleanSourceTag(b.src), consent_text_version: CONSENT_VERSION } };
}

/** Rate limits, per hour. Checked in the database, in the same transaction as the insert. */
export const LIMITS = { perAddressPerHour: 3, perNetworkPerHour: 10 } as const;

/** Browser origins allowed to call the function. A test address is listed by its full origin, never by a wildcard. */
export function originAllowed(origin: string | null, allowed: readonly string[]): boolean {
  return !!origin && allowed.includes(origin);
}
