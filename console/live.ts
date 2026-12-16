/**
 * OPS-13 — the console's live door: sign-in by email link, then an authenticator code, then every call to
 * console-pro with the caller's own token. WRITTEN, NEVER RUN: nothing it calls is deployed.
 * The session lives in sessionStorage only (gone when the tab closes). No token is ever written to a log or a URL.
 */
import { Refused, type ConsoleApi } from './types';

declare const __SUPABASE_URL__: string;
declare const __SUPABASE_ANON_KEY__: string;
const URL_ = __SUPABASE_URL__;
const KEY = __SUPABASE_ANON_KEY__;
const STORE = 'hm_console_session';

export interface Session { access_token: string; refresh_token: string }
export const loadSession = (): Session | null => { try { return JSON.parse(sessionStorage.getItem(STORE) ?? 'null') as Session | null; } catch { return null; } };
export const saveSession = (s: Session | null) => { if (s) sessionStorage.setItem(STORE, JSON.stringify(s)); else sessionStorage.removeItem(STORE); };

async function auth<T>(path: string, method: string, body: unknown, token?: string): Promise<T> {
  const res = await fetch(`${URL_}/auth/v1${path}`, { method, headers: { apikey: KEY, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!res.ok) throw new Refused('refused', res.status);
  return (res.status === 204 ? null : await res.json().catch(() => null)) as T;
}

/** Always answers the same way, whoever asks: the page never says whether an address may sign in. Never makes an account. */
export async function sendLink(email: string): Promise<void> {
  await auth('/otp', 'POST', { email: email.trim(), create_user: false, options: { email_redirect_to: location.origin + '/' } }).catch(() => undefined);
}

/** The email link returns with the session in the address's fragment. Take it, then clear the address at once. */
export function takeSessionFromAddress(): Session | null {
  const p = new URLSearchParams(location.hash.replace(/^#/, ''));
  const a = p.get('access_token'); const r = p.get('refresh_token');
  if (!a || !r) return null;
  history.replaceState(null, '', location.pathname);
  const s = { access_token: a, refresh_token: r };
  saveSession(s);
  return s;
}

export interface Factor { id: string; status: string; factor_type: string }
export const listFactors = async (s: Session) => ((await auth<{ factors?: Factor[] }>('/user', 'GET', undefined, s.access_token)).factors ?? []).filter(f => f.factor_type === 'totp');
export const enrol = (s: Session) => auth<{ id: string; totp: { qr_code: string; secret: string } }>('/factors', 'POST', { factor_type: 'totp', friendly_name: 'console' }, s.access_token);
export async function verifyCode(s: Session, factor: string, code: string): Promise<Session> {
  const ch = await auth<{ id: string }>(`/factors/${factor}/challenge`, 'POST', {}, s.access_token);
  const out = await auth<Session>(`/factors/${factor}/verify`, 'POST', { challenge_id: ch.id, code: code.trim() }, s.access_token);
  const next = { access_token: out.access_token, refresh_token: out.refresh_token };
  saveSession(next);
  return next;
}
export async function signOut(s: Session | null): Promise<void> {
  if (s) await auth('/logout', 'POST', {}, s.access_token).catch(() => undefined);
  saveSession(null);
}

export function liveApi(s: () => Session | null): ConsoleApi {
  const call = async <T>(action: string, body: Record<string, unknown> = {}): Promise<T> => {
    const ses = s();
    if (!ses) throw new Refused('sign in first', 401);
    const res = await fetch(`${URL_}/functions/v1/console-pro`, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + ses.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...body }) });
    const out = await res.json().catch(() => null) as (T & { error?: string }) | null;
    if (!res.ok) throw new Refused(out?.error ?? 'try again', res.status);
    return out as T;
  };
  return {
    whoami: () => call('whoami'),
    overview: () => call('overview'),
    history: q => call('history', { q }),
    decide: (claim, approve, reason) => call('decide', { claim, approve, reason }),
    grant: (account, days, reason) => call('grant', { account, days, reason }),
    end: (entitlement, reason) => call('end', { entitlement, reason }),
    members: (q, page) => call('members', { q, page }),
    funnel: days => call('funnel', { days }),
    links: () => call('links'),
    boards: () => call('boards'),
    list: () => call('list'),
    log: before => call('log', { before }),
    orders: () => call('orders'),
    orderCreate: (account, pass) => call('order_create', { account, pass }),
    orderAdjust: (order, what, reason) => call('order_adjust', { order, what, reason }),
  };
}
