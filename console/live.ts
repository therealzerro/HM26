/**
 * OPS-13 — the console's live door: sign-in by email link, then an authenticator code, then every call to
 * console-pro with the caller's own token. WRITTEN, NEVER RUN: nothing it calls is deployed.
 * The session lives in sessionStorage only (gone when the tab closes). No token is ever written to a log or a URL.
 */
import { botCheckToken } from '../lib/botCheck';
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

/**
 * Answers the same way whoever asks: the page never says whether an address may sign in. Never makes an account.
 * The sign-in service takes no request without a bot-check token (on since 2026-12-14). false = that check did not pass,
 * which says nothing about the address. The return address goes in the query: that is where the service reads it.
 */
export async function sendLink(email: string): Promise<boolean> {
  const token = await botCheckToken().catch(() => null);
  if (!token) return false;
  await auth(`/otp?redirect_to=${encodeURIComponent(location.origin + '/')}`, 'POST', { email: email.trim(), create_user: false, gotrue_meta_security: { captcha_token: token } }).catch(() => undefined);
  return true;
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

/**
 * ORDER 8c (scanner fix): the new email's button carries a one-time token hash after the #. Read it and clear the address at
 * once; nothing is spent until the operator taps (spendTokenHash). A mail scanner that opens the link spends nothing.
 */
export function takeTokenHashFromAddress(): string | null {
  const p = new URLSearchParams(location.hash.replace(/^#/, ''));
  const t = p.get('token_hash');
  if (!t || !/^[A-Za-z0-9_-]{8,128}$/.test(t)) return null;
  history.replaceState(null, '', location.pathname);
  return t;
}
export async function spendTokenHash(tokenHash: string): Promise<Session> {
  const out = await auth<{ access_token?: string; refresh_token?: string }>('/verify', 'POST', { type: 'email', token_hash: tokenHash });
  if (!out?.access_token || !out.refresh_token) throw new Refused('refused', 401);
  const s = { access_token: out.access_token, refresh_token: out.refresh_token };
  saveSession(s);
  return s;
}

export interface Factor { id: string; status: string; factor_type: string }
export const listFactors = async (s: Session) => ((await auth<{ factors?: Factor[] }>('/user', 'GET', undefined, s.access_token)).factors ?? []).filter(f => f.factor_type === 'totp');
/** A set-up left half-way blocks the next one (same name), so it is cleared first. A verified authenticator is never touched here. */
export const dropUnfinished = async (s: Session, all: Factor[]) => { for (const f of all.filter(x => x.status !== 'verified')) await auth(`/factors/${f.id}`, 'DELETE', undefined, s.access_token); };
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

export function liveApi(s: () => Session | null, keep: (next: Session) => void): ConsoleApi {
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
    roster: () => call('roster'),
    rosterUpload: (rows, apply, reason) => call('roster_upload', { rows, apply, reason }),
    claimKey: reason => call('claim_key', { reason }),
    list: () => call('list'),
    proWeek: () => call('pro_week'),
    proWeekSet: (on, reason) => call('pro_week_set', { on, reason }),
    memberPage: q => call('member_page', { q }),
    people: (q, filter, page) => call('people', { q, filter, page }),
    memberLink: q => call('member_link', { q }),
    memberSignout: (q, reason) => call('member_signout', { q, reason }),
    memberEmail: (q, next, reason) => call('member_email', { q, next, reason }),
    memberProGive: (q, until, kind, reason) => call('member_pro_give', { q, until, kind, reason }),
    memberBlock: (q, on, reason) => call('member_block', { q, on, reason }),
    freshCode: async code => {
      const ses = s(); if (!ses) throw new Refused('sign in first', 401);
      const f = (await listFactors(ses)).find(x => x.status === 'verified'); if (!f) throw new Refused('sign in first', 401);
      try { keep(await verifyCode(ses, f.id, code)); } catch (e) {
        if (e instanceof Refused && (e.status === 401 || e.status === 403)) throw e;
        throw new Refused('That code was not accepted. Nothing was deleted.', 422);
      }
    },
    memberErase: (q, email, reason) => call('member_erase', { q, email, reason }),
    unfinishedErase: (count, confirm, reason) => call('unfinished_erase', { count, confirm, reason }),
    listFind: email => call('list_find', { email }),
    listRemove: (id, what, reason) => call('list_remove', { id, what, reason }),
    supportList: () => call('support_list'),
    supportDone: id => call('support_done', { id }),
    log: before => call('log', { before }),
    orders: () => call('orders'),
    orderCreate: (account, pass) => call('order_create', { account, pass }),
    orderAdjust: (order, what, reason) => call('order_adjust', { order, what, reason }),
    switches: () => call('switches'),
    switchSet: (key, on, reason, linkArrived) => call('switch_set', { key, on, reason, link_arrived: linkArrived }),
    today: () => call('today'),
    importStored: date => call('import_stored', { date }),
    importWrite: a => call('import_write', a),
    resultFind: (stream, date) => call('result_find', { stream, date }),
    resultCorrect: (id, old, next, reason) => call('result_correct', { id, old, new: next, reason }),
    plays: () => call('plays'),
    invites: () => call('invites'),
    wherePlay: () => call('where_play'),
    wherePlaySet: (v, reason) => call('where_play_set', { ...v, reason }),
  };
}
