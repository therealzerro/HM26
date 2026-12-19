/**
 * OPS-13 — the console's live door: sign-in by email link, then an authenticator code, then every call to
 * console-pro with the caller's own token. WRITTEN, NEVER RUN: nothing it calls is deployed.
 * SESSION-1 (Ledger 12/17 3:48 PM, the operator's numbers): the session is kept on this device for 24 hours from its email link and renewed
 * by itself, so closing the tab costs no email. The guard is the authenticator code: the server refuses every call once the code is 24 hours old,
 * and asks for a fresh one for a delete, a switch and an import write. No token is ever written to a log or a URL.
 */
import { botCheckToken } from '../lib/botCheck';
import { CONSOLE_SESSION_SECONDS, readClaims } from '../supabase/functions/_shared/consoleGate';
import { GIFT_MARK } from '../supabase/functions/_shared/giftLink';
import { Refused, type ConsoleApi, type Teaser } from './types';

declare const __SUPABASE_URL__: string;
declare const __SUPABASE_ANON_KEY__: string;
const URL_ = __SUPABASE_URL__;
const KEY = __SUPABASE_ANON_KEY__;
const STORE = 'hm_console_session';

export interface Session { access_token: string; refresh_token: string; /** when the email link was used here, ms */ since?: number }
export const DEVICE_HOURS = 24;
export const loadSession = (): Session | null => {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Session | null;
    if (!s?.access_token || !s.refresh_token || !s.since || Date.now() - s.since > DEVICE_HOURS * 3_600_000 || s.since > Date.now() + 60_000) return null;
    return s;
  } catch { return null; }
};
export const saveSession = (s: Session | null) => { if (s) localStorage.setItem(STORE, JSON.stringify(s)); else localStorage.removeItem(STORE); };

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
  const s = { access_token: a, refresh_token: r, since: Date.now() };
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
  const s = { access_token: out.access_token, refresh_token: out.refresh_token, since: Date.now() };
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
  const next = { access_token: out.access_token, refresh_token: out.refresh_token, since: s.since };
  saveSession(next);
  return next;
}
/** The end of a token, in seconds; 0 when it cannot be read. */
const endOf = (token: string): number => { try { return Number(JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp) || 0; } catch { return 0; } };
let renewing: Promise<Session> | null = null;
/** The session, renewed when it is within a minute of its end: one renewal at a time, across tabs. Only the service's plain refusal ends it. */
export function fresh(s: Session): Promise<Session> {
  if (endOf(s.access_token) - 60 > Date.now() / 1000) return Promise.resolve(s);
  const run = async (): Promise<Session> => {
    const now = loadSession() ?? s;   // another tab may have renewed it
    if (endOf(now.access_token) - 60 > Date.now() / 1000) return now;
    let res: Response;
    try { res = await fetch(`${URL_}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: now.refresh_token }) }); }
    catch { throw new Refused('try again', 0); }
    const j = await res.json().catch(() => null) as { access_token?: string; refresh_token?: string } | null;
    if ([400, 401, 403].includes(res.status)) {
      for (let i = 0; i < 4; i++) {   // Safari hands storage between tabs a moment late: look for another tab's renewal before giving up
        const other = loadSession(); if (other && other.refresh_token !== now.refresh_token) return other;
        await new Promise(r => setTimeout(r, 300));
      }
      throw new Refused('sign in first', 401);
    }
    if (!res.ok || !j?.access_token || !j.refresh_token) throw new Refused('try again', res.status);
    const next = { access_token: j.access_token, refresh_token: j.refresh_token, since: now.since };
    saveSession(next);
    return next;
  };
  const locks = typeof navigator === 'undefined' ? undefined : (navigator as unknown as { locks?: { request(n: string, f: () => Promise<Session>): Promise<Session> } }).locks;
  return renewing ??= (locks ? locks.request(STORE, run) : run()).finally(() => { renewing = null; });
}

/** `everywhere` ends this account's sessions on every device; otherwise this browser only. */
export async function signOut(s: Session | null, everywhere = false): Promise<void> {
  if (s) await fresh(s).then(n => auth(`/logout?scope=${everywhere ? 'global' : 'local'}`, 'POST', {}, n.access_token)).catch(() => undefined);
  saveSession(null);
}

export function liveApi(s: () => Session | null, keep: (next: Session) => void): ConsoleApi {
  const call = async <T>(action: string, body: Record<string, unknown> = {}): Promise<T> => {
    const had = s();
    if (!had) throw new Refused('sign in first', 401);
    const ses = await fresh(had); if (ses !== had) keep(ses);
    const res = await fetch(`${URL_}/functions/v1/console-pro`, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + ses.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...body }) });
    const out = await res.json().catch(() => null) as (T & { error?: string }) | null;
    if (!res.ok) throw new Refused(out?.error ?? 'try again', res.status);
    return out as T;
  };
  // MAIL-2: the list-mail function, with the same session. It checks the operator and the code itself.
  const mail = async <T>(body: Record<string, unknown>): Promise<T> => {
    const had = s();
    if (!had) throw new Refused('sign in first', 401);
    const ses = await fresh(had); if (ses !== had) keep(ses);
    let res: Response;
    try { res = await fetch(`${URL_}/functions/v1/list-mail`, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + ses.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
    catch { throw new Refused('try again', 0); }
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
    listMail: () => mail<import('./types').ListMail>({ action: 'status' }).catch(e => { if (e instanceof Refused && (e.status === 404 || e.status === 0)) return null; throw e; }),
    listMailTest: kind => mail({ action: 'test', kind }),
    pressTest: kind => mail({ action: 'press_test', kind }),
    pressSend: (kind, expect) => mail({ action: 'press_send', kind, expect }),
    pressReset: kind => mail({ action: 'press_reset', kind }).then(() => undefined),
    listMailRun: trigger => mail<{ report?: string[] }>({ action: 'run', trigger }).then(r => r.report ?? [], () => []),
    proWeek: () => call('pro_week'),
    pro7: () => call('pro7'),
    proWeekSet: (on, reason, confirm) => call('pro_week_set', { on, reason, confirm }),
    memberPage: q => call('member_page', { q }),
    memberTest: (q, on, reason) => call('member_test', { q, on, reason }),
    people: (q, filter, page) => call('people', { q, filter, page }),
    memberLink: q => call('member_link', { q }),
    memberSignout: (q, reason) => call('member_signout', { q, reason }),
    memberEmail: (q, next, reason) => call('member_email', { q, next, reason }),
    memberProGive: (q, until, kind, reason) => call('member_pro_give', { q, until, kind, reason }),
    memberBlock: (q, on, reason) => call('member_block', { q, on, reason }),
    freshCode: async code => {
      const had = s(); if (!had) throw new Refused('sign in first', 401);
      const ses = await fresh(had); if (ses !== had) keep(ses);
      const f = (await listFactors(ses)).find(x => x.status === 'verified'); if (!f) throw new Refused('sign in first', 401);
      try { keep(await verifyCode(ses, f.id, code)); } catch (e) {
        if (e instanceof Refused && (e.status === 401 || e.status === 403)) throw e;
        throw new Refused('That code was not accepted. Nothing was changed.', 422);
      }
    },
    memberErase: (q, email, reason) => call('member_erase', { q, email, reason }),
    unfinishedErase: (count, confirm, reason) => call('unfinished_erase', { count, confirm, reason }),
    alerts: () => call('alerts'),
    alertSet: (kind, on) => call('alert_set', { kind, on }),
    alertTest: kind => mail({ action: 'alert_test', kind }),
    gifts: () => call('gifts'),
    giftMake: (days, email, note) => call('gift_make', { days, email, note }),
    giftCancel: gift => call('gift_cancel', { gift }),
    giftEnd: gift => call('gift_end', { gift }),
    giftSend: (gift, link, email) => mail({ action: 'gift_send', gift, email, token: link.slice(link.indexOf(GIFT_MARK) + GIFT_MARK.length) }),
    giftTest: () => mail({ action: 'gift_test' }),
    listFind: email => call('list_find', { email }),
    listRemove: (id, what, reason) => call('list_remove', { id, what, reason }),
    supportList: () => call('support_list'),
    supportDone: id => call('support_done', { id }),
    supportUndo: id => call('support_undo', { id }),
    reels: day => call('reels', { day }),
    content: (to, days) => call('content', { to, days }),
    week: (from, to) => call('week', { from, to }),
    reelPosted: (id, on) => call('reel_posted', { id, on }),
    reelRun: () => call('reel_run'),
    reelRunStart: () => call('reel_run_start'),
    reelMiddayStart: () => call('reel_midday_start'),
    workflow: () => call('workflow'),
    workflowStart: again => call('workflow_start', { again }),
    workflowStep: (id, step) => call('workflow_step', { id, step }),
    reelFile: (path, name) => `${URL_}/storage/v1/object/public/marketing-reels/${path.split('/').map(encodeURIComponent).join('/')}${name ? '?download=' + encodeURIComponent(name) : ''}`,
    fileAt: async url => { const r = await fetch(url); if (!r.ok) throw new Refused('try again', r.status); return r.blob(); },
    boardTeaser: () => mail<{ teaser?: Teaser | null }>({ action: 'run', trigger: 'allday_post' }).then(r => r.teaser ?? null, () => null),
    teaserState: () => mail<{ teaser?: Teaser | null }>({ action: 'teaser' }).then(r => r.teaser ?? null, () => null),
    todayMore: () => call('today_more'),
    importMore: () => call('import_more'),
    importPreviewLog: a => call('import_preview_log', a),
    codeUntil: () => {
      const at = (readClaims(s()?.access_token ?? '')?.amr ?? []).filter(a => a.method === 'totp' && typeof a.timestamp === 'number').map(a => a.timestamp as number);
      return at.length ? (Math.max(...at) + CONSOLE_SESSION_SECONDS) * 1000 : null;
    },
    log: before => call('log', { before }),
    orders: () => call('orders'),
    orderCreate: (account, pass) => call('order_create', { account, pass }),
    orderAdjust: (order, what, reason) => call('order_adjust', { order, what, reason }),
    switches: () => call('switches'),
    switchSet: (key, on, reason, linkArrived, confirm) => call('switch_set', { key, on, reason, link_arrived: linkArrived, confirm }),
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
