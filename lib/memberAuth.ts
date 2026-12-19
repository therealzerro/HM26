/**
 * MKT-108 M2 — free accounts (work order 4.7): email sign-in by emailed link,
 * no password, on the existing Supabase project. Raw REST, no SDK (CLAUDE.md).
 *
 * The session is the member's own token. It is used ONLY for the member's own
 * profile row here. It carries no role: Pro arrives in M3 from the server
 * (pro_entitlements + is_pro), never from this file and never from the device.
 *
 * Every network and storage call goes through `deps`, so the logic is testable.
 */
import { dropMarker } from './memberMarker';
import { localSource } from './memberSource';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { MEMBER_COPY as C } from '../constants/memberCopy';
import type { EntitlementRow } from './proStatus';

export interface MemberSession { access_token: string; refresh_token: string; /** epoch seconds */ expires_at: number; user_id: string; email: string | null }
export interface Deps {
  url: string; anonKey: string;
  fetch: typeof fetch;
  storage: { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void>; removeItem(k: string): Promise<void> };
  now: () => number;
}
const KEY = 'hm:member-session';
const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string | undefined>;
export const defaultDeps = (): Deps => ({
  url: String(extra.supabaseUrl ?? process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, ''),
  anonKey: String(extra.supabaseAnonKey ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? ''),
  fetch: (...a) => fetch(...a), storage: AsyncStorage, now: () => Date.now(),
});

export class MemberAuthError extends Error {}
/** CONSOLE-2: the sign-in service's answer for a blocked account. */
export class AccountClosed extends MemberAuthError { constructor() { super(C.closed); } }
export const CLOSED_ADDRESS = '/sign-in?closed=1';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const cleanEmail = (raw: string) => raw.trim().toLowerCase();
export const validEmail = (raw: string) => EMAIL.test(cleanEmail(raw)) && cleanEmail(raw).length <= 254;

/** Ruled words for the member. Never echoes a server message. */
const plain = (status: number): string => (status === 429 ? C.tooMany : C.sendFailed);

/** Ask for a sign-in link. Creates the account on first use. `botToken`: one fresh bot-check token, if the check is on. */
export async function requestSignInLink(emailRaw: string, redirectTo: string, d: Deps = defaultDeps(), botToken?: string | null, src?: string | null): Promise<void> {
  if (!validEmail(emailRaw)) throw new MemberAuthError(C.badAddress);
  let res: Response;
  try {
    res = await d.fetch(`${d.url}/auth/v1/otp?redirect_to=${encodeURIComponent(redirectTo)}`, {
      method: 'POST', headers: { apikey: d.anonKey, 'Content-Type': 'application/json' },
      // The bot-check token, when the build carries the check (lib/botCheck.ts). Supabase verifies it.
      body: JSON.stringify({ email: cleanEmail(emailRaw), create_user: true, ...(src ? { data: { src } } : {}), ...(botToken ? { gotrue_meta_security: { captcha_token: botToken } } : {}) }),
    });
  } catch { throw new MemberAuthError(C.sendFailed); }
  if (res.ok) return;
  // LAUNCH-1 2c. 429 = our own hourly limit or the one-minute wait. The mail provider's refusal comes back as a server fault that
  // looks like any other, so it is told apart by our own count of links sent: only a fault on a full day reads as "all sent".
  throw new MemberAuthError(res.status >= 500 && (await linksFull(d)) ? C.dayFull : plain(res.status));
}

/** Yes when our own count says the day's links are used up. Not applied yet, or any doubt = no. */
async function linksFull(d: Deps): Promise<boolean> {
  try {
    const r = await d.fetch(`${d.url}/rest/v1/rpc/sign_in_links_full`, { method: 'POST', headers: { apikey: d.anonKey, 'Content-Type': 'application/json' }, body: '{}' });
    return r.ok && (await r.json()) === true;
  } catch { return false; }
}

/** AUTH-ID-1: is the operator's Pro week window open now? Words only: it decides which label the create button carries. Any doubt = no. */
export async function weekOpen(d: Deps = defaultDeps()): Promise<boolean> {
  try {
    const r = await d.fetch(`${d.url}/rest/v1/rpc/pro_week_window`, { method: 'POST', headers: { apikey: d.anonKey, 'Content-Type': 'application/json' }, body: '{}' });
    return r.ok && ((await r.json()) as { open?: boolean } | null)?.open === true;
  } catch { return false; }
}

function b64urlJson(part: string): any {
  const b = part.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b + '==='.slice((b.length + 3) % 4);
  const bin = typeof atob === 'function' ? atob(pad) : Buffer.from(pad, 'base64').toString('binary');
  return JSON.parse(decodeURIComponent(Array.from(bin, c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join('')));
}

/**
 * Read the session a sign-in link hands back in the address (after the #).
 * Returns null when the address carries none; throws when the link was refused.
 */
export function sessionFromUrl(url: string, nowMs: number): MemberSession | null {
  const hash = url.includes('#') ? url.slice(url.indexOf('#') + 1) : '';
  const query = url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#')[0] : '';
  const p = new URLSearchParams(hash || query);
  if (p.get('error_code') === 'user_banned') throw new AccountClosed();
  if (p.get('error') || p.get('error_code') || p.get('error_description')) throw new MemberAuthError(C.expired);
  const access_token = p.get('access_token'), refresh_token = p.get('refresh_token');
  if (!access_token || !refresh_token) return null;
  let claims: any;
  try { claims = b64urlJson(access_token.split('.')[1]); } catch { throw new MemberAuthError(C.expired); }
  if (!claims?.sub) throw new MemberAuthError(C.expired);
  const expires_at = Number(claims.exp) || Math.floor(nowMs / 1000) + Number(p.get('expires_in') ?? 3600);
  return { access_token, refresh_token, expires_at, user_id: String(claims.sub), email: typeof claims.email === 'string' ? claims.email : null };
}

/**
 * ORDER 8c (scanner fix). The email's button carries a one-time token hash after the # of our own return page, and the
 * email also shows the code. Neither signs anyone in by being opened: only a tap (or a typed code) spends it, here.
 * Both are the same secret: spending one spends the other.
 */
export function tokenHashFromUrl(url: string): string | null {
  const hash = url.includes('#') ? url.slice(url.indexOf('#') + 1) : '';
  const query = url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#')[0] : '';
  for (const part of [hash, query]) {
    const p = new URLSearchParams(part);
    const t = p.get('token_hash');
    if (t && /^[A-Za-z0-9_-]{8,128}$/.test(t)) return t;
  }
  return null;
}
async function verify(body: Record<string, string>, refused: string, d: Deps): Promise<MemberSession> {
  let res: Response;
  try {
    res = await d.fetch(`${d.url}/auth/v1/verify`, { method: 'POST', headers: { apikey: d.anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch { throw new MemberAuthError(C.tapFailed); }
  if (res.status >= 500 || res.status === 429) throw new MemberAuthError(res.status === 429 ? C.tooManyTries : C.tapFailed);
  if (!res.ok) {
    const why: any = await res.json().catch(() => null);
    throw why?.error_code === 'user_banned' ? new AccountClosed() : new MemberAuthError(refused);
  }
  const j: any = await res.json().catch(() => null);
  if (!j?.access_token || !j?.refresh_token || !j?.user?.id) throw new MemberAuthError(refused);
  return { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Number(j.expires_at) || Math.floor(d.now() / 1000) + Number(j.expires_in ?? 3600), user_id: String(j.user.id), email: typeof j.user.email === 'string' ? j.user.email : null };
}
/** The tap on the return page. Refused = the link was used or has expired. */
export const sessionFromTokenHash = (tokenHash: string, d: Deps = defaultDeps()): Promise<MemberSession> =>
  verify({ type: 'email', token_hash: tokenHash }, C.expired, d);
/** The code typed under "Check your email". */
export async function sessionFromCode(emailRaw: string, code: string, d: Deps = defaultDeps()): Promise<MemberSession> {
  const token = code.replace(/\s+/g, '');
  if (!validEmail(emailRaw) || !/^\d{6,10}$/.test(token)) throw new MemberAuthError(C.codeWrong);
  return verify({ type: 'email', email: cleanEmail(emailRaw), token }, C.codeWrong, d);
}

export async function saveSession(s: MemberSession, d: Deps = defaultDeps()): Promise<void> { await d.storage.setItem(KEY, JSON.stringify(s)); }
export async function clearSession(d: Deps = defaultDeps()): Promise<void> { dropMarker(); await d.storage.removeItem(KEY); }

/** SESSION-1: the browser's one-at-a-time lock, shared by its tabs. Without it (an old browser, the tests) the work simply runs. */
const alone = <T>(name: string, run: () => Promise<T>): Promise<T> => {
  const l = typeof navigator === 'undefined' ? undefined : (navigator as unknown as { locks?: { request(n: string, f: () => Promise<T>): Promise<T> } }).locks;
  return l ? l.request(name, run) : run();
};
const stored = async (d: Deps): Promise<MemberSession | null> => {
  try { const s = JSON.parse((await d.storage.getItem(KEY)) ?? 'null') as MemberSession | null; return s?.access_token && s.refresh_token ? s : null; } catch { return null; }
};
const ENDED = 'hm:member-ended';
/** The service's own words for "this session is over". Any other refusal (a bad key, a busy check) keeps it. No word at all counts as over. */
const OVER = ['refresh_token_not_found', 'refresh_token_already_used', 'session_not_found', 'session_expired', 'user_not_found', 'user_banned', 'invalid_grant'];
const running = new WeakMap<object, Promise<MemberSession | null>>();

/**
 * The stored session, renewed when it is within a minute of ending. Null = signed out, or cannot be renewed just now.
 * SESSION-1: one renewal at a time, in this page and across tabs. A renewal key works once; two used at the same moment could end the
 * session and cost a new email.
 */
export async function getSession(d: Deps = defaultDeps()): Promise<MemberSession | null> {
  const local = localSource(); if (local) return local.session;   // the phone app has no member login
  const s = await stored(d);
  if (!s) return null;
  if (s.expires_at - 60 > d.now() / 1000) return s;
  const now = running.get(d.storage); if (now) return now;
  const p = alone(KEY, () => renew(d)).finally(() => running.delete(d.storage));
  running.set(d.storage, p);
  return p;
}
async function renew(d: Deps): Promise<MemberSession | null> {
  const s = await stored(d);   // read again: another tab may have renewed it while this one waited
  if (!s) return null;
  if (s.expires_at - 60 > d.now() / 1000) return s;
  // LAUNCH-1 2a: a busy or broken server, being offline, or an answer that is not the service's own, keeps the session stored.
  const keep = s.expires_at > d.now() / 1000 ? s : null;
  let res: Response;
  try {
    res = await d.fetch(`${d.url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST', headers: { apikey: d.anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: s.refresh_token }),
    });
  } catch { return keep; }
  const j: any = await res.json().catch(() => null);
  if ([400, 401, 403].includes(res.status)) {
    const word = j?.error_code ?? j?.error;
    if (word && !OVER.includes(String(word))) return keep;
    // A newer session stored meanwhile (another tab's renewal, a new sign-in) is never thrown away. Safari hands storage between tabs a moment late, so look again before giving up.
    for (let i = 0; i < 4; i++) {
      const other = await stored(d);
      if (other && other.refresh_token !== s.refresh_token) return other.expires_at > d.now() / 1000 ? other : null;
      if (typeof document === 'undefined') break;
      await new Promise(r => setTimeout(r, 300));
    }
    await clearSession(d); await markEnded(d); return null;
  }
  if (!res.ok || !j?.access_token || !j?.refresh_token) return keep;
  const next: MemberSession = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Number(j.expires_at) || Math.floor(d.now() / 1000) + Number(j.expires_in ?? 3600), user_id: String(j.user?.id ?? s.user_id), email: j.user?.email ?? s.email };
  await saveSession(next, d);
  return next;
}

/** The sign-in page says once that the session ended by itself. Only a web page has that line, so nothing is kept elsewhere. */
export async function markEnded(d: Deps = defaultDeps()): Promise<void> { if (typeof document !== 'undefined') await d.storage.setItem(ENDED, '1').catch(() => undefined); }
export async function takeEnded(d: Deps = defaultDeps()): Promise<boolean> {
  try { const was = (await d.storage.getItem(ENDED)) === '1'; if (was) await d.storage.removeItem(ENDED); return was; } catch { return false; }
}

/** This browser only (SESSION-1). Without `scope=local` the service ends the account's sessions on every device, and each would cost a new email. */
export async function signOut(d: Deps = defaultDeps()): Promise<void> {
  const s = await getSession(d);
  await clearSession(d);
  if (s) { try { await d.fetch(`${d.url}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: d.anonKey, Authorization: `Bearer ${s.access_token}` } }); } catch { /* the device is signed out either way */ } }
}

// ── The member's own profile row ────────────────────────────────────────────
const own = (s: MemberSession, d: Deps) => ({ apikey: d.anonKey, Authorization: `Bearer ${s.access_token}`, 'Content-Type': 'application/json' });

/** The chosen stream code, or null when none is chosen yet. */
export async function getHomeStream(s: MemberSession, d: Deps = defaultDeps()): Promise<string | null> {
  const local = localSource(); if (local) return local.home();
  const res = await d.fetch(`${d.url}/rest/v1/profiles?user_id=eq.${s.user_id}&select=home_stream`, { headers: own(s, d) });
  if (!res.ok) throw new MemberAuthError(C.unruled.loadFailed);
  const rows = (await res.json()) as { home_stream: string | null }[];
  return rows[0]?.home_stream ?? null;
}

// BUG-194: the tabs stay open behind each other, so a screen that read the state before a save has to hear of it.
const homeHears = new Set<() => void>();
export const onHomeStream = (f: () => void): (() => void) => { homeHears.add(f); return () => { homeHears.delete(f); }; };

/** Save the chosen stream, then tell every open screen. */
export async function setHomeStream(s: MemberSession, code: string, known: readonly string[], d: Deps = defaultDeps()): Promise<void> {
  await storeHomeStream(s, code, known, d);
  tellHome();
}
/** A saved list of states is the same news (lib/myStates.ts). */
export const tellHome = (): void => homeHears.forEach(f => f());
/** Update the member's row, or create it on first login. */
async function storeHomeStream(s: MemberSession, code: string, known: readonly string[], d: Deps): Promise<void> {
  if (!known.includes(code)) throw new MemberAuthError(C.unruled.saveFailed);
  const local = localSource(); if (local) return local.setHome(code);
  const fail = () => new MemberAuthError(C.unruled.saveFailed);
  const upd = await d.fetch(`${d.url}/rest/v1/profiles?user_id=eq.${s.user_id}`, {
    method: 'PATCH', headers: { ...own(s, d), Prefer: 'return=representation' },
    body: JSON.stringify({ home_stream: code, updated_at: new Date(d.now()).toISOString() }),
  });
  if (!upd.ok) throw fail();
  if (((await upd.json()) as unknown[]).length > 0) return;
  const ins = await d.fetch(`${d.url}/rest/v1/profiles`, {
    method: 'POST', headers: { ...own(s, d), Prefer: 'return=minimal' }, body: JSON.stringify({ user_id: s.user_id, home_stream: code }),
  });
  if (!ins.ok) throw fail();
}

// ── Pro (M3). Read-only here: the member's own rows. Nothing on the device grants Pro. ──
export async function getEntitlements(s: MemberSession, d: Deps = defaultDeps()): Promise<EntitlementRow[]> {
  const res = await d.fetch(`${d.url}/rest/v1/pro_entitlements?user_id=eq.${s.user_id}&select=source,starts_at,expires_at,status&order=starts_at.desc`, { headers: own(s, d) });
  if (!res.ok) throw new MemberAuthError(C.unruled.loadFailed);
  return (await res.json()) as EntitlementRow[];
}

/** LAUNCH-1 6c: the key the Pro room's claim link carried through the sign-in email. Read before the address is wiped. */
export const claimKeyFromUrl = (url: string): string | null => /[?&]claim=([a-f0-9]{24})(?=[&#]|$)/.exec(url)?.[1] ?? null;

/** The claim from that link: its key and the Facebook name typed. The key decides nothing but whether the link is still in use. */
export async function claimByLink(s: MemberSession, key: string, name: string, d: Deps = defaultDeps()): Promise<'sent' | 'old_link' | 'name'> {
  let res: Response;
  try { res = await d.fetch(`${d.url}/functions/v1/pro-claim`, { method: 'POST', headers: own(s, d), body: JSON.stringify({ key, name }) }); }
  catch { throw new MemberAuthError(C.unruled.claimFailed); }
  if (res.ok) return 'sent';
  if (res.status === 409) return 'old_link';
  if (res.status === 422) return 'name';
  throw new MemberAuthError(C.unruled.claimFailed);
}

/** "I subscribed on Facebook." Sends nothing but the member's own token; the answer is the same either way. */
export async function claimFacebook(s: MemberSession, d: Deps = defaultDeps()): Promise<void> {
  let res: Response;
  try { res = await d.fetch(`${d.url}/functions/v1/pro-claim`, { method: 'POST', headers: own(s, d), body: '{}' }); }
  catch { throw new MemberAuthError(C.unruled.claimFailed); }
  if (!res.ok) throw new MemberAuthError(C.unruled.claimFailed);
}
