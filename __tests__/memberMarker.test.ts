/** Queue item 8d: the member marker. An end date and a signature, our own domain only, gone with the sign-in. */
import { readFileSync } from 'fs';
import { join } from 'path';
import { dropMarker, keepMarker, type Jar } from '../lib/memberMarker';
import { SEARCH_SITE_HOST } from '../constants/searchSite';
import { lintCode } from '../join/lint';
import { MARKER_DAYS, MEMBER_TOKEN_HOURS, memberTokenValid, mintMarker, mintMemberToken } from '../supabase/functions/_shared/memberToken';

const SECRET = 's'.repeat(40), NOW = Date.parse('2026-12-17T15:00:00Z'), DAY = 86_400_000, read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

describe('the value', () => {
  it('m2, an end date 30 days on, a signature; the same for every member', async () => {
    const m = await mintMarker(SECRET, NOW);
    expect(m).toMatch(/^m2\.[0-9a-z]+\.[\w-]{43}$/); expect(parseInt(m.split('.')[1], 36) * 1000).toBe(NOW + MARKER_DAYS * DAY); expect(await mintMarker(SECRET, NOW)).toBe(m);
    expect([await memberTokenValid(m, SECRET, NOW), await memberTokenValid(m, SECRET, NOW + 29 * DAY), await memberTokenValid(m, SECRET, NOW + 30 * DAY)]).toEqual([true, true, false]);
  });
  it('an email\'s value never passes as a marker, nor a marker as that; a forged or longer one is refused', async () => {
    const m1 = await mintMemberToken(SECRET, NOW), m2 = await mintMarker(SECRET, NOW);
    for (const t of [m1.replace('m1', 'm2'), m2.replace('m2', 'm1'), m2.slice(0, -1) + (m2.endsWith('A') ? 'B' : 'A'), await mintMarker('z'.repeat(40), NOW), await mintMarker(SECRET, NOW + DAY), 'm3' + m2.slice(2)]) expect(await memberTokenValid(t, SECRET, NOW)).toBe(false);
    expect([await memberTokenValid(m1, SECRET, NOW), await memberTokenValid(m1, SECRET, NOW + MEMBER_TOKEN_HOURS * 3600_000)]).toEqual([true, false]);
    await expect(mintMarker('short', NOW)).rejects.toThrow();
  });
});

describe('site-board ?mark=1', () => {
  let handler: (r: Request) => Promise<Response>; let auth: () => Response; const urls: string[] = []; const said: string[] = [];
  const ask = (authorization?: string) => handler(new Request('https://fn.local/site-board?mark=1', { headers: authorization ? { authorization } : {} }));
  beforeAll(() => {
    (globalThis as any).Deno = { env: { get: (k: string) => ({ SUPABASE_URL: 'http://db.local', SUPABASE_SERVICE_ROLE_KEY: 'k'.repeat(40), SITE_MEMBER_TOKEN_SECRET: SECRET, WEB_LEAD_ORIGINS: 'https://only.example' } as Record<string, string>)[k] }, serve: (h: any) => { handler = h; } };
    (globalThis as any).fetch = async (u: string) => { urls.push(u); return auth(); };
    jest.spyOn(console, 'log').mockImplementation((...a) => { said.push(a.join(' ')); });
    jest.isolateModules(() => { require('../supabase/functions/site-board/index.ts'); });
  });
  afterAll(() => jest.restoreAllMocks());
  it('no sign-in, or one the auth server refuses: 401 and nothing signed; a busy server: 503', async () => {
    auth = () => new Response('{}', { status: 403 });
    expect((await ask()).status).toBe(401); expect(urls).toEqual([]); expect((await ask('Bearer ' + 'x'.repeat(40))).status).toBe(401);
    auth = () => new Response('{}', { status: 200 }); expect((await ask('Bearer ' + 'x'.repeat(40))).status).toBe(401);
    auth = () => new Response('{}', { status: 502 }); expect((await ask('Bearer ' + 'x'.repeat(40))).status).toBe(503);
  });
  it('a signed-in member: a good marker; no board read; no detail of theirs in the answer or the log', async () => {
    urls.length = 0; auth = () => new Response(JSON.stringify({ id: 'u-1', email: 'a@b.co' }), { status: 200 });
    const r = await ask('Bearer ' + 'x'.repeat(40)), t = await r.text(), j = JSON.parse(t);
    expect([r.status, j.days, Object.keys(j)]).toEqual([200, 30, ['mark', 'days']]); expect(await memberTokenValid(j.mark, SECRET, Date.now())).toBe(true);
    expect(urls).toEqual(['http://db.local/auth/v1/user', 'http://db.local/rest/v1/rpc/ops_alerts_due']);   // the second: does an alert wait for the operator? It carries nothing of the member
    expect(t + said.join('')).not.toMatch(/u-1|a@b|xxxx/);
  });
});

describe('the cookie', () => {
  const jar = (host: string): Jar & { set: string[] } => { const m = new Map<string, string>(), set: string[] = []; let c = ''; return { host, set, get cookie() { return c; }, set cookie(v: string) { set.push(v); c = /Max-Age=0/.test(v) ? '' : v.split(';')[0]; }, store: { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: k => { m.delete(k); } } }; };
  const s = { access_token: 'tok' } as any; let asks = 0;
  const deps = (now: number, ok = true) => ({ url: 'http://x', now: () => now, fetch: async () => { asks++; return new Response(ok ? JSON.stringify({ mark: await mintMarker(SECRET, NOW), days: 30 }) : '{}', { status: ok ? 200 : 500 }); } }) as any;
  const APP = `app.${SEARCH_SITE_HOST}`;
  it('written on the real address only, with its attributes; at most once a day', async () => {
    for (const h of ['hitmasterzk-app.pages' + '.dev', 'localhost', SEARCH_SITE_HOST, `x.${APP}`]) { const j = jar(h); await keepMarker(s, deps(NOW), j); expect(j.set).toEqual([]); }
    expect(asks).toBe(0);
    const j = jar(APP); await keepMarker(s, deps(NOW), j); await keepMarker(s, deps(NOW + DAY / 2), j);
    expect(asks).toBe(1); expect(j.set).toHaveLength(1);
    expect(j.set[0]).toMatch(/^hm_acct=m2\.[0-9a-z]+\.[\w-]{43}; Max-Age=2592000; Domain=\.[a-z]+\.com; Path=\/; Secure; SameSite=Lax$/);
    await keepMarker(s, deps(NOW + DAY), j); expect(asks).toBe(2);
  });
  it('a failure is silent; sign-out removes it', async () => {
    const j = jar(APP); await keepMarker(s, deps(NOW, false), j); expect(j.set).toEqual([]);
    await keepMarker(s, deps(NOW), j); dropMarker(j); expect(j.cookie).toBe(''); expect(j.set[1]).toContain('Max-Age=0');
    expect(read('lib/memberAuth.ts')).toMatch(/clearSession\([^)]*\)\): Promise<void> \{ dropMarker\(\);/);
  });
});

it('the join page may not read it', () => { expect(lintCode('index.html', '<script>document.cookie.match(/hm_acct/)</script>').map(f => f.rule)).toContain('no-member-marker'); });
