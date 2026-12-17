/**
 * OPS-13 — the operator console's gate, shared by every console-* function. Pure: no I/O, so it is unit-tested.
 *
 * Ledger ruling 2026-12-15 3:59 PM, answer 1: email link PLUS a second factor (an authenticator-app code) before any
 * console data loads; required in version 1. 24 hours since 12/17 (the operator's number, Ledger 3:48 PM; it was 12).
 *
 * The caller's token is first checked with the auth server (the function does that; never here). Only then are its
 * claims read: `aal` must be "aal2" and the newest authenticator-code entry in `amr` must be at most 24 hours old.
 * The operator check itself is made in the database on every call (internal_accounts, kind operator; OPS-12).
 */
export const CONSOLE_SESSION_SECONDS = 24 * 60 * 60;

export interface TokenClaims { sub?: string; aal?: string; amr?: { method?: string; timestamp?: number }[]; exp?: number }

/** Reads the claims of a token the auth server has ALREADY accepted. Returns null if it is not a three-part token. */
export function readClaims(token: string): TokenClaims | null {
  const part = token.split('.')[1];
  if (!part) return null;
  try {
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const text = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
    return JSON.parse(decodeURIComponent(Array.from(text, c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''))) as TokenClaims;
  } catch { return null; }
}

/** CONSOLE-2: a delete asks for a code typed for it. Two minutes is the time from the code to the last tap. */
export const FRESH_CODE_SECONDS = 120;
/** When the newest authenticator code was accepted, as the sign-in service signed it; null = none, or older than two minutes. */
export function freshCodeAt(claims: TokenClaims | null, nowSeconds: number): string | null {
  if (secondFactorRefusal(claims, nowSeconds)) return null;
  const newest = Math.max(...(claims!.amr ?? []).filter(a => a.method === 'totp' && typeof a.timestamp === 'number').map(a => a.timestamp as number));
  return nowSeconds - newest <= FRESH_CODE_SECONDS ? new Date(newest * 1000).toISOString() : null;
}

/** SESSION-1: one email link per device is good for 24 hours (the operator, Ledger 12/17 3:48 PM). Read from the token the sign-in service signed; null = fine, or no time is on it. */
export const DEVICE_SECONDS = 24 * 60 * 60;
export function emailTooOld(claims: TokenClaims | null, nowSeconds: number): boolean {
  const at = (claims?.amr ?? []).filter(a => a.method !== 'totp' && typeof a.timestamp === 'number').map(a => a.timestamp as number);
  return at.length > 0 && nowSeconds - Math.max(...at) > DEVICE_SECONDS;
}

export type GateRefusal = 'no_second_factor' | 'second_factor_too_old';

/** null = the second factor is present and fresh. */
export function secondFactorRefusal(claims: TokenClaims | null, nowSeconds: number): GateRefusal | null {
  if (!claims || claims.aal !== 'aal2') return 'no_second_factor';
  const codes = (claims.amr ?? []).filter(a => a.method === 'totp' && typeof a.timestamp === 'number').map(a => a.timestamp as number);
  if (codes.length === 0) return 'no_second_factor';
  const newest = Math.max(...codes);
  if (newest > nowSeconds + 60 || nowSeconds - newest > CONSOLE_SESSION_SECONDS) return 'second_factor_too_old';
  return null;
}
