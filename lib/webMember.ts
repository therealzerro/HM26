/**
 * MKT-108 M5 — the member web build (app.hitmasterzk.com).
 *
 * One switch: EXPO_PUBLIC_WEB_MEMBER=1 at export time. With it on:
 *   - every route needs a signed-in session, except /sign-in and /auth-callback;
 *   - the role is the server's answer (pro_entitlements), never the device's;
 *   - the operator routes are not in the bundle (metro.config.js).
 * With it off (native apps, the Admin app, the reel rig) nothing here changes
 * anything. The reel rig never uses this build: it reaches the app with the
 * admin key, never a member login (Ledger ruling 2026-12-14).
 *
 * The wall is not the lock. What a member may READ is decided on the server.
 */
import { Platform } from 'react-native';

export const WEB_MEMBER: boolean = Platform.OS === 'web' && process.env.EXPO_PUBLIC_WEB_MEMBER === '1';

/** The only addresses a signed-out visitor may open. */
export const PUBLIC_PATHS = ['/sign-in', '/auth-callback'] as const;
const trim = (p: string) => (p.length > 1 ? p.replace(/\/+$/, '') : p);
export const isPublicPath = (path: string): boolean => (PUBLIC_PATHS as readonly string[]).includes(trim(path.split(/[?#]/)[0]));

/**
 * Where to go after sign-in. Same host only: a path that starts with one "/",
 * carries no scheme, host, backslash or control character, and is not itself a
 * public page. Anything else is refused (null) and the member lands on home.
 */
export function safeNext(raw: string | null | undefined): string | null {
  if (!raw || raw.length > 300) return null;
  if (!/^\/(?![/\\])/.test(raw)) return null;
  if (/[\\\u0000-\u001f]|:\/\//.test(raw)) return null;
  if (isPublicPath(raw)) return null;
  return raw;
}

/** The sign-in address for a visitor who asked for `path` while signed out. */
export function signInAddress(path: string): string {
  const next = safeNext(path);
  return next && next !== '/' ? `/sign-in?next=${encodeURIComponent(next)}` : '/sign-in';
}

/**
 * Routes that never ship in the member build: every operator route and every classic
 * app screen (those read the tables directly and carry the old lock). A path ending in
 * "/" is a whole folder. One list, mirrored in metro.config.js and held together by a test.
 */
export const MEMBER_BUILD_EXCLUDED_ROUTES = [
  'app/(tabs)/',
  'app/brief-capture.tsx', 'app/admin-image-export.tsx', 'app/zk30-import.tsx',
  'app/coming-soon.tsx', 'app/paywall.tsx',
  'app/track-record.tsx', 'app/number.tsx', 'app/draws.tsx', 'app/replay.tsx', 'app/pattern-explorer.tsx', 'app/my-account.tsx',
] as const;
/** Routes that exist only in the member build. */
export const MEMBER_ONLY_ROUTES = ['app/(member)/'] as const;
/** Shared loaders that read tables directly; the member build gets an empty stand-in for each. */
export const MEMBER_BUILD_STUBBED = ['hooks/useSnapshot.tsx', 'hooks/useCoverage.tsx', 'hooks/useDataIngestion.tsx'] as const;
/** Where a signed-in member lands. */
export const MEMBER_HOME = '/home';

const AFTER_KEY = 'hm:after-sign-in';
/** Remembered on this browser only, so the emailed link needs no extra address part. */
export function rememberNext(raw: string | null | undefined): void {
  try { const n = safeNext(raw); if (n) window.localStorage.setItem(AFTER_KEY, n); else window.localStorage.removeItem(AFTER_KEY); } catch { /* private mode: land on home */ }
}
export function takeNext(): string | null {
  try { const n = safeNext(window.localStorage.getItem(AFTER_KEY)); window.localStorage.removeItem(AFTER_KEY); return n; } catch { return null; }
}

/** CTA-2 item 9: where a new member came from (?src=, an invite's tag). Kept on this browser until the sign-up link is asked for; the server keeps it for a new account only. */
const SRC_KEY = 'hm:signup-src';
export const safeSrc = (raw: unknown): string | null => (typeof raw === 'string' && /^[A-Za-z0-9_]{1,24}$/.test(raw) ? raw : null);
/** The first source wins (CONTENT-LEDGER-1 part B); only an invite, a person's own link, replaces it. FIRST_JS (scripts/member-first-view.ts) does the same before the app wakes. */
export function rememberSrc(raw: unknown): void { const v = safeSrc(raw); if (v) try { if (/^inv_/.test(v) || !signUpSrc()) window.localStorage.setItem(SRC_KEY, v); } catch { /* private mode: not counted */ } }
export function signUpSrc(): string | null { try { return safeSrc(window.localStorage.getItem(SRC_KEY)); } catch { return null; } }

// ── Create account or sign in (operator order 2026-12-15) ───────────────────────
// One request does both: the email link makes the account on first use and signs a member in after
// that. The page used to say only "Sign in", so a new visitor saw no way to join. It now opens on
// "Create your account" for a browser that has never signed in here, and on "Sign in" for one that has.
export type SignInMode = 'create' | 'signin';
const SEEN_KEY = 'hm_member_seen';
/** Which face the page opens on. An explicit ?mode= wins; a browser that just signed out or has signed in before is a member. */
export function signInMode(o: { mode?: string | null; out?: string | null; seen?: boolean }): SignInMode {
  if (o.mode === 'create' || o.mode === 'signin') return o.mode;
  return o.out || o.seen ? 'signin' : 'create';
}
/** Called when a link lands and the session is saved. Holds no address and no id: one mark, on this browser only. */
/**
 * MAIL-DELAY-1: the address this browser last asked a sign-in link for, kept on this browser for three days, so the "used or expired"
 * page can send a new one in one tap. Cleared at sign-in. Never sent anywhere but to the sign-in service, as the address typed.
 */
const ASKED_KEY = 'hm:asked-email';
/** Longer than the link lives (24 hours since 2026-12-18), or it would be forgotten just as the link it is for expires. */
const ASKED_MS = 72 * 3_600_000;
export function rememberAsked(email: string, now = Date.now()): void { try { window.localStorage.setItem(ASKED_KEY, JSON.stringify({ e: email, at: now })); } catch { /* private mode: the page asks for the address */ } }
export function askedAddress(now = Date.now()): string | null {
  try {
    const v = JSON.parse(window.localStorage.getItem(ASKED_KEY) ?? 'null') as { e?: unknown; at?: unknown } | null;
    if (!v || typeof v.e !== 'string' || typeof v.at !== 'number' || now - v.at > ASKED_MS || v.at > now + 60_000 || !/^[^\s@]{1,64}@[^\s@]{3,190}$/.test(v.e)) return null;
    return v.e;
  } catch { return null; }
}
export function forgetAsked(): void { try { window.localStorage.removeItem(ASKED_KEY); } catch { /* nothing kept */ } }
export function markSeen(): void { try { window.localStorage.setItem(SEEN_KEY, '1'); } catch { /* private mode: the page opens on Create */ } }
export function seenBefore(): boolean { try { return window.localStorage.getItem(SEEN_KEY) === '1'; } catch { return false; } }
