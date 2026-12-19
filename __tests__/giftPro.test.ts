/**
 * GIFT-PRO-1: the gift link. The two server functions run here with a pretend network: nothing leaves the test.
 * One use, expiry, the address check, stacking, cancel, end early and the counts are the database's: scripts/gift_pro/check.sh holds them on a throwaway Postgres.
 */
import { readFileSync } from 'fs';
import { composeGift } from '../lib/listMail';
import { MAIL_BANNED } from '../lib/mail1';
import { forgetGift, GIFT_COPY, GIFT_KEY, openGift, pendingGift } from '../lib/memberGift';
import * as memberGift from '../lib/memberGift';
import { proStatus } from '../lib/proStatus';
import { signInAddress } from '../lib/webMember';
import { FIRST_JS } from '../scripts/member-first-view';
import { TAG_JS } from '../constants/analytics';
import { GIFT_MARK, GIFT_TEST_TOKEN, GIFT_TOKEN, giftHash, giftLink, giftToken } from '../supabase/functions/_shared/giftLink';
import { launchChecks, SWITCHES } from '../supabase/functions/_shared/switches';

const OP = '00000000-0000-0000-0000-000000000001', GIFT = '11111111-2222-4333-8444-555555555555', POSTAL = '100 Sample Street, Sample City, ST 00000';
const ENV: Record<string, string> = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service', ADMIN_OPS_KEY: 'k'.repeat(24), LEAD_LINK_SECRET: 's'.repeat(40), LIST_MAIL_KEY: 'provider-key-value', LIST_POSTAL_ADDRESS: POSTAL, CONSOLE_ORIGIN: 'https://console.test' };
const now = Math.floor(Date.now() / 1000), b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const SESSION = `${b64({ alg: 'x' })}.${b64({ sub: OP, aal: 'aal2', amr: [{ method: 'totp', timestamp: now - 60 }, { method: 'otp', timestamp: now - 600 }] })}.sig`;
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
type H = (req: Request) => Promise<Response>;
const handlers: H[] = []; let calls: { url: string; body: any }[] = [], rpcs: Record<string, (a: any) => unknown> = {}, logs: string[] = [];
beforeAll(() => {
  (globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: H) => { handlers.push(h); } };
  (globalThis as any).fetch = async (url: string, init: RequestInit = {}) => {
    calls.push({ url: String(url), body: init.body ? JSON.parse(String(init.body)) : null });
    if (String(url).endsWith('/auth/v1/user')) return (init.headers as any).Authorization === 'Bearer ' + SESSION ? answer(200, { id: OP }) : answer(401, {});
    const fn = /\/rest\/v1\/rpc\/([a-z0-9_]+)$/.exec(String(url))?.[1];
    if (fn) return rpcs[fn] ? answer(200, rpcs[fn](JSON.parse(String(init.body)))) : answer(404, { code: 'PGRST202' });
    if (url === 'https://api.brevo.com/v3/smtp/email') return answer(201, { messageId: '<1@relay>' });
    throw new Error('unexpected request: ' + url);
  };
  for (const k of ['log', 'error', 'warn'] as const) jest.spyOn(console, k).mockImplementation((...a) => { logs.push(a.join(' ')); });
  /* eslint-disable @typescript-eslint/no-require-imports */
  require('../supabase/functions/list-mail/index.ts'); require('../supabase/functions/console-pro/index.ts');
});
beforeEach(() => { calls = []; logs = []; rpcs = { console_list_mail_self: () => 'operator@example.com', list_mail_claim: () => 'ok:55', gift_mail_claim: () => 'ok:71:60', list_mail_done: () => null, list_mail_tiles: () => null, console_gift_make: a => ({ id: GIFT, days: a.p_days, expires_at: '2027-01-02T00:00:00Z' }), console_gifts: () => [] }; });
const go = (i: number, body: unknown, headers: Record<string, string> = { Authorization: 'Bearer ' + SESSION }) => handlers[i](new Request('https://proj.supabase.co/functions/v1/x', { method: 'POST', headers: { origin: 'https://console.test', ...headers }, body: JSON.stringify(body) })).then(async r => ({ status: r.status, j: await r.json() }));
const mails = () => calls.filter(c => c.url.includes('brevo')).map(c => c.body);
const L = { unsubscribe: 'https://x.example/u?t=R.1', settings: 'https://x.example/u?t=R.1&p=settings', go: (d: string) => 'https://x.example/u?t=R.1&go=' + d };

describe('making a link', () => {
  it('a new random token each time; the database gets its hash only, and nothing of it is logged', async () => {
    const a = await go(1, { action: 'gift_make', days: 30, email: 'ann@example.com', note: 'for Ann' }), b = await go(1, { action: 'gift_make', days: 30, email: '', note: '' });
    const t = [a, b].map(x => x.j.link.split('#g=')[1]);
    expect(t[0]).toMatch(GIFT_TOKEN); expect(t[0]).not.toBe(t[1]); expect(a.j.link).toBe(giftLink('https://app.hitmasterzk.com', t[0]));
    const sent = calls.filter(c => c.url.endsWith('console_gift_make')).map(c => c.body);
    expect(sent[0].p_hash).toBe(await giftHash(t[0])); expect(JSON.stringify(calls)).not.toContain(t[0]);
    expect(logs.join('\n')).not.toMatch(new RegExp(`${t[0].replace(/-/g, '\\-')}|ann|Ann`)); expect(logs.join('\n')).toContain('gift_make');
  });
  it('only 7, 30, 60 or 90 days, only the operator, and plain words before its migration', async () => {
    for (const days of [0, 1, 31, 365, '30', null]) expect((await go(1, { action: 'gift_make', days, email: '', note: '' })).status).toBe(400);
    expect((await go(1, { action: 'gift_make', days: 7, email: '', note: '' }, { Authorization: 'Bearer anon' })).status).toBe(401);
    delete rpcs.console_gift_make; delete rpcs.console_gifts;
    expect((await go(1, { action: 'gift_make', days: 7, email: '', note: '' })).j.error).toMatch(/migration is not applied/); expect((await go(1, { action: 'gifts' })).j).toBeNull();
  });
  it('tokens are 32 random bytes', () => { const all = new Set(Array.from({ length: 500 }, giftToken)); expect(all.size).toBe(500); for (const t of all) expect(t).toMatch(GIFT_TOKEN); });
});

describe('email G1', () => {
  const token = 'Ab-_'.repeat(10) + 'xyz';
  it('nothing goes out while a switch is off, and every refusal is in plain words', async () => {
    for (const [c, said] of [['off', /email is off/], ['gone', /not waiting/], ['sent', /already sent/], ['stopped', /asked for no email/], ['cap', /200/], ['two', /two emails/], ['x', /Try again/]] as const) {
      rpcs.gift_mail_claim = () => c; const r = await go(0, { action: 'gift_send', gift: GIFT, token, email: 'ann@example.com' }); expect(r.j.sent).toBe(false); expect(r.j.why).toMatch(said);
    }
    expect(mails()).toEqual([]);
  });
  it('one email, to the one address, with the link on the button; the claim gets the hash', async () => {
    expect((await go(0, { action: 'gift_send', gift: GIFT, token, email: ' Ann@Example.com ' })).j).toMatchObject({ sent: true, subject: "You've been given 60 days of HitMaster Pro" });
    const [m] = mails(); expect(mails()).toHaveLength(1); expect(m.to).toEqual([{ email: 'ann@example.com' }]); expect(m.headers['List-Unsubscribe']).toMatch(/\?t=R\./);
    expect(m.htmlContent).toContain(`https://app.hitmasterzk.com/gift?src=email&amp;m=G1#g=${token}`);
    const c = calls.find(x => x.url.endsWith('gift_mail_claim'))!.body; expect(c).toMatchObject({ p_gift: GIFT, p_email: 'ann@example.com', p_token_hash: await giftHash(token) });
    expect(JSON.stringify(calls.filter(x => !x.url.includes('brevo')))).not.toContain(token); expect(logs.join(' ')).not.toMatch(/example\.com|Ab-_/);
  });
  it('the test goes to the operator alone, with a link that opens nothing; the Admin key may do neither', async () => {
    expect((await go(0, { action: 'gift_test', email: 'x@else.example', gift: GIFT, token })).j.sent).toBe(true); expect(mails()[0].to).toEqual([{ email: 'operator@example.com' }]); expect(mails()[0].htmlContent).toContain('#g=' + GIFT_TEST_TOKEN);
    calls = []; for (const action of ['gift_test', 'gift_send']) expect((await go(0, { action, gift: GIFT, token, email: 'ann@example.com' }, { 'X-Admin-Key': ENV.ADMIN_OPS_KEY })).status).toBe(401); expect(mails()).toEqual([]);
  });
  it('the words: the ruled lines, the standing foot, no price, no banned word, and no link near the preview line', () => {
    const tiles = { cover: ['123', '456', '789', '012', '345', '678'].map(n => ({ n, score: 50, b: 50, p: 50, c: 50, d: 50 })) };
    for (const days of [7, 30, 60, 90]) for (const t of [null, tiles]) {
      const x = composeGift(days, token, '2026-12-19', L, POSTAL, t); if (!('mail' in x)) throw new Error(x.refusal); const m = x.mail;
      expect(m.subject).toBe(`You've been given ${days} days of HitMaster Pro`);
      for (const s of ['Open my Pro', 'This link works once and expires in 14 days.', POSTAL, '18 and over.', 'Unsubscribe', 'Email settings']) expect(m.text).toContain(s);
      expect(`${m.subject} ${m.preheader} ${m.text.slice(0, 200)}`).not.toContain(token); expect(m.html.indexOf(token)).toBeGreaterThan(m.html.indexOf('<h1'));
      const body = m.text.replace(/https:\/\/\S+/g, '');
      expect(body).not.toMatch(/\$|every morning|\bdaily\b|lottery|\bwin|lucky|guarantee|predict|overdue|\bedge\b|\bhot\b|where to play/i); for (const b of MAIL_BANNED) expect(m.text).not.toMatch(b);
      expect(/covered, ZK6 score/.test(m.text)).toBe(!!t); if (t) for (const { n } of tiles.cover) expect(m.text.replace(token, '')).not.toContain(n);
    }
    expect('refusal' in composeGift(31, token, '2026-12-19', L, POSTAL)).toBe(true); expect('refusal' in composeGift(30, 'short', '2026-12-19', L, POSTAL)).toBe(true);
  });
  it('its own switch, off, and its launch check is his own test', async () => {
    const s = SWITCHES.find(x => x.key === 'mail_g1')!; expect(s.once).toBeTruthy();
    const ok = async (f: object) => (await launchChecks('mail_g1', { linksToday: 0, linkArrived: false, catalogSize: 0, importProofDays: 0, ...f }, (() => { throw new Error('no door'); }) as never)).every(l => l.ok);
    expect(await ok({ listMailOn: true, mailTested: { G1: true } })).toBe(true); expect(await ok({ listMailOn: true, mailTested: { R1: true } })).toBe(false); expect(await ok({ listMailOn: false, mailTested: { G1: true } })).toBe(false);
    expect(readFileSync('supabase/migrations/2026_12_19_gift_pro.sql', 'utf8')).not.toMatch(/is_on\s*=\s*true|\(key, is_on\)/);
  });
});

describe('the link in the web app', () => {
  const T = 'Zz9_'.repeat(10) + 'abc';
  const page = (href: string, kept: Record<string, string> = {}) => {
    const u = new URL(href), store = new Map(Object.entries(kept)), gone: string[] = [];
    const loc = { hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash, href, replace: (x: string) => { gone.push(x); } };
    const ls = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } };
    const history = { replaceState: (_a: unknown, _b: string, to: string) => { const n = new URL(to, u.origin); loc.hash = n.hash; loc.search = n.search; loc.pathname = n.pathname; loc.href = n.href; } };
    return { loc, ls, history, store, gone };
  };
  it('the early script takes the token out of the address before the sign-in hop, and the hop never carries it', () => {
    const p = page(`https://app.hitmasterzk.com/gift?src=email&m=G1#g=${T}`);
    const el = { remove() {}, setAttribute() {}, getAttribute: () => '', querySelector: () => ({ addEventListener() {} }) };
    new Function('document', 'location', 'localStorage', 'history', 'window', FIRST_JS)({ getElementById: () => el }, p.loc, p.ls, p.history, {});
    expect(p.loc.hash).toBe(''); expect(JSON.parse(p.store.get(GIFT_KEY)!).t).toBe(T);
    expect(p.gone).toEqual(['/sign-in?next=' + encodeURIComponent('/gift?src=email&m=G1')]); expect(p.gone.join()).not.toContain(T); expect(p.store.get('hm:signup-src')).toBe('email');   // the source is the word, never the link
    expect(signInAddress('/gift?src=email&m=G1')).not.toContain(T);
  });
  it('the page count sends the address without it', () => {
    const p = page(`https://app.hitmasterzk.com/gift?src=email&m=G1#g=${T}`), w: any = {}; let file = '';
    const d: any = { readyState: 'complete', referrer: '', title: '', createElement: () => ({}), head: { appendChild: (s: any) => { file = s.src; s.onload?.(); } } };
    jest.useFakeTimers(); new Function('window', 'document', 'location', 'navigator', 'setTimeout', 'requestIdleCallback', TAG_JS.replace(/w\.requestIdleCallback/, 'false') + ';window.hmv("page_view")')(w, d, p.loc, {}, setTimeout, null); jest.runAllTimers(); jest.useRealTimers();
    expect(file).toContain('gtag'); const said = JSON.stringify((w.dataLayer as any[]).map(a => [...a])); expect(said).toContain('https://app.hitmasterzk.com/gift?src=email'); expect(said).not.toContain(T); expect(said).not.toContain('#g');
  });
  it('kept for 14 days on this browser, and gone once the server has answered; a fault or the wrong account keeps it', async () => {
    const p = page('https://app.hitmasterzk.com/gift'); (globalThis as any).window = { location: p.loc, localStorage: p.ls, history: p.history };
    const keep = (at = Date.now()) => p.store.set(GIFT_KEY, JSON.stringify({ t: T, at })), ses = { access_token: 'a', user_id: 'u' } as never;
    const d = (state: unknown, status = 200) => ({ url: 'https://proj.supabase.co', anonKey: 'anon', now: Date.now, storage: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined }, fetch: async () => answer(status, state) }) as never;
    keep(); expect(pendingGift()).toBe(T); keep(Date.now() - 15 * 86_400_000); expect(pendingGift()).toBeNull(); expect(p.store.has(GIFT_KEY)).toBe(false);
    for (const [a, stays] of [[{ state: 'on', days: 7, ends: '2027-01-01T00:00:00Z', added: false }, false], [{ state: 'used' }, false], [{ state: 'other' }, true]] as const) { keep(); expect(await openGift(ses, T, d(a))).toEqual(a); expect(p.store.has(GIFT_KEY)).toBe(stays); }
    keep(); await expect(openGift(ses, T, d({}, 500))).rejects.toThrow(); expect(p.store.has(GIFT_KEY)).toBe(true);
    expect(await openGift(ses, GIFT_TEST_TOKEN, d({}))).toEqual({ state: 'test' }); forgetGift(); delete (globalThis as any).window;
  });
  it('after a sign-in the gift comes before the state pick; its route ships in the member build only', () => {
    const s = readFileSync('lib/memberSignedIn.ts', 'utf8'); expect(s.indexOf("router.replace('/gift'")).toBeGreaterThan(0); expect(s.indexOf("router.replace('/gift'")).toBeLessThan(s.indexOf('/my-account?first=1'));
    expect(readFileSync('app/(member)/_layout.tsx', 'utf8')).toContain("'gift'"); expect(GIFT_COPY.on).toBe('You have Pro for {n} days.'); expect(GIFT_COPY.ends).toBe('Ends {date}.');
  });
  it('the page and the server read the same link', () => { expect([memberGift.GIFT_MARK, memberGift.GIFT_TOKEN.source, memberGift.GIFT_TEST_TOKEN]).toEqual([GIFT_MARK, GIFT_TOKEN.source, GIFT_TEST_TOKEN]); expect(GIFT_TEST_TOKEN).toMatch(GIFT_TOKEN); });
  it('a gift reads as dated Pro on the account page', () => {
    expect(proStatus([{ source: 'gift', starts_at: '2026-12-01T00:00:00Z', expires_at: '2026-12-31T00:00:00Z', status: 'active' }], Date.parse('2026-12-19T00:00:00Z'))).toMatchObject({ kind: 'pro', source: 'gift', until: '2026-12-31T00:00:00Z' });
  });
});

it('the migration: hashes only, no browser role, and the counts say given by you, never paying', () => {
  const s = readFileSync('supabase/migrations/2026_12_19_gift_pro.sql', 'utf8');
  expect(s).toContain("WHEN u.src IN ('admin', 'gift') THEN 'given'"); expect(s).toContain("NOT IN ('trial', 'invite', 'admin', 'gift')"); expect(s).toContain('REVOKE ALL ON public.pro_gifts FROM PUBLIC, anon, authenticated');
  expect(s).not.toMatch(/^\s+(token|email)\s+text/m);
});
