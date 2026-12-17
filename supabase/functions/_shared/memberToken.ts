// MKT-111 (Ledger 2026-12-15) — the device token a visitor's browser keeps after giving an email.
// PURE (Web Crypto only): the same file runs in the edge functions and in the tests.
//
// It holds NOTHING personal: no address, no row id. Only the moment it stops working, signed.
//   token = m1.<expiry, seconds, base 36>.<HMAC-SHA256 over "member-v1:<expiry>">
// It opens one thing: today's six All-Day numbers, after their public release. Deleting an address
// does not void a token (Ledger Q6: accepted, since it holds nothing personal).
// Signed with SITE_MEMBER_TOKEN_SECRET, a secret of its own that only the operator sets.

const enc = new TextEncoder();
const b64url = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function sign(exp: number, secret: string, label = 'member-v1'): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(`${label}:${exp}`)));
}

/** LAUNCH-1 3a (Ledger 2026-12-15 11:57 PM): the six stay open for 4 hours, not 365 days. The same email may open them again. */
export const MEMBER_TOKEN_HOURS = 4;
/** Room for two servers' clocks to disagree. */
const SKEW_S = 300;
/** A shorter secret is refused: it could be guessed. */
export const MIN_MEMBER_SECRET = 32;

export async function mintMemberToken(secret: string, nowMs: number): Promise<string> {
  if (secret.length < MIN_MEMBER_SECRET) throw new Error('member token: no signing secret');
  const exp = Math.floor(nowMs / 1000) + MEMBER_TOKEN_HOURS * 3600;
  return `m1.${exp.toString(36)}.${await sign(exp, secret)}`;
}

/** True only for a token or a marker this server signed that has not run out. One that ends later than a fresh one would (the old 365-day kind) is refused too. */
export async function memberTokenValid(token: string | null | undefined, secret: string, nowMs: number): Promise<boolean> {
  if (!token || token.length > 80 || secret.length < MIN_MEMBER_SECRET) return false;
  const m = /^(m[12])\.([0-9a-z]{1,9})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!m) return false;
  const marker = m[1] === 'm2';
  const exp = parseInt(m[2], 36);
  if (!Number.isSafeInteger(exp) || exp.toString(36) !== m[2]) return false;
  if (exp > Math.floor(nowMs / 1000) + (marker ? MARKER_DAYS * 24 : MEMBER_TOKEN_HOURS) * 3600 + SKEW_S) return false;
  const want = await sign(exp, secret, marker ? 'member-v2' : 'member-v1');
  let diff = 0; // every character is compared, so the time taken shows nothing
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ m[3].charCodeAt(i);
  return diff === 0 && exp * 1000 > nowMs;
}

/**
 * LAUNCH-1 3c / queue item 8d (Ledger 12/17: "Member marker v2: yes"): the marker a SIGNED-IN member's browser carries on our own domain.
 *   marker = m2.<expiry, seconds, base 36>.<HMAC-SHA256 over "member-v2:<expiry>">
 * It says "this device has an account" and nothing else: no email, name, account id, state or tier. Its label is its own, so an
 * email's 4-hour value can never pass as one, nor one of these as that. It opens the same thing: today's six, after their release.
 */
export const MARKER_DAYS = 30;
export async function mintMarker(secret: string, nowMs: number): Promise<string> {
  if (secret.length < MIN_MEMBER_SECRET) throw new Error('marker: no signing secret');
  const exp = Math.floor(nowMs / 1000) + MARKER_DAYS * 86_400;
  return `m2.${exp.toString(36)}.${await sign(exp, secret, 'member-v2')}`;
}

/** What the page's request carries: "Authorization: Bearer <token>". Anything else is no token. */
export function bearer(header: string | null): string | null {
  const m = /^Bearer ([A-Za-z0-9._-]{1,80})$/.exec(header ?? '');
  return m ? m[1] : null;
}
