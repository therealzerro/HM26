// MKT-111 (Ledger 2026-12-15) — the hard gate's server side: the device token and the site-board function.
// The REAL function file is run here against a stand-in database. Nothing is deployed.
import { readFileSync } from 'fs';
import { join } from 'path';
import { bearer, memberTokenValid, mintMemberToken, MEMBER_TOKEN_HOURS, MIN_MEMBER_SECRET } from '../supabase/functions/_shared/memberToken';

const root = join(__dirname, '..');
const SECRET = 'm'.repeat(MIN_MEMBER_SECRET);
const NOW = Date.parse('2026-12-15T15:00:00Z');
const DAY = 86_400_000, HOUR = 3_600_000;
const fnSrc = readFileSync(join(root, 'supabase/functions/site-board/index.ts'), 'utf8');
const lead = readFileSync(join(root, 'supabase/functions/web-lead/index.ts'), 'utf8');
const sql = readFileSync(join(root, 'supabase/migrations/2026_12_15_mkt111_site_board.sql'), 'utf8');

describe('the device token', () => {
  it('holds nothing but its own end date, and lasts 4 hours (LAUNCH-1 3a)', async () => {
    const t = await mintMemberToken(SECRET, NOW);
    expect(t).toMatch(/^m1\.[0-9a-z]{6,7}\.[A-Za-z0-9_-]{43}$/);
    expect(parseInt(t.split('.')[1], 36)).toBe(Math.floor(NOW / 1000) + 4 * 3600);
    expect(MEMBER_TOKEN_HOURS).toBe(4);
    expect(t).not.toMatch(/@|%40/);
    expect(await memberTokenValid(t, SECRET, NOW)).toBe(true);
    expect(await memberTokenValid(t, SECRET, NOW + 4 * HOUR - 1000)).toBe(true);
    expect(await memberTokenValid(t, SECRET, NOW + 4 * HOUR)).toBe(false);
    // a token that ends later than a fresh one would (the 365-day kind handed out before) is refused, with a good signature
    const old = await mintMemberToken(SECRET, NOW + 365 * DAY); expect(await memberTokenValid(old, SECRET, NOW)).toBe(false);
  });
  it('forged, changed and run-out tokens are refused', async () => {
    const t = await mintMemberToken(SECRET, NOW);
    const [v, exp, sig] = t.split('.');
    expect(await memberTokenValid(t, SECRET, NOW + 366 * DAY)).toBe(false);                                   // run out
    expect(await memberTokenValid(t, 'x'.repeat(MIN_MEMBER_SECRET), NOW)).toBe(false);                        // another secret
    expect(await memberTokenValid(`${v}.${(parseInt(exp, 36) + 86400 * 365).toString(36)}.${sig}`, SECRET, NOW)).toBe(false); // a later end date, old signature
    expect(await memberTokenValid(`${v}.${exp}.${sig.slice(0, -1)}${sig.endsWith('A') ? 'B' : 'A'}`, SECRET, NOW)).toBe(false);
    for (const bad of [null, undefined, '', 'm1', 'm1..', `m2.${exp}.${sig}`, `m1.0${exp}.${sig}`, 'x'.repeat(300)]) expect(await memberTokenValid(bad, SECRET, NOW)).toBe(false);
    expect(await memberTokenValid(t, 'short', NOW)).toBe(false);
    await expect(mintMemberToken('short', NOW)).rejects.toThrow(/secret/);
  });
  it('is read only from a plain Bearer header', () => {
    expect(bearer('Bearer m1.abc.def')).toBe('m1.abc.def');
    for (const h of [null, '', 'm1.abc.def', 'bearer x', 'Bearer ', 'Bearer a b', 'Basic abc']) expect(bearer(h)).toBeNull();
  });
});

describe('site-board, the real file against a stand-in database', () => {
  const six = [1, 2, 3, 4, 5, 6].map(r => ({ rank: r, n: `77${r}`, e: 90 + r }));
  let handler: (r: Request) => Promise<Response>;
  let db: { state: string; calls: { p_net_key: string | null; p_member: boolean }[]; leaky: boolean };
  const call = (o: { token?: string; origin?: string | null; method?: string; auth?: string } = {}) => handler(new Request('https://fn.local/site-board', {
    method: o.method ?? 'GET',
    headers: { ...(o.origin === null ? {} : { origin: o.origin ?? 'https://hitmasterzk.pages.dev' }), ...(o.token ? { authorization: `Bearer ${o.token}` } : {}), ...(o.auth ? { authorization: o.auth } : {}), 'cf-connecting-ip': '203.0.113.9' },
  }));
  beforeAll(async () => {
    (globalThis as any).Deno = { env: { get: (k: string) => ({ SUPABASE_URL: 'http://db.local', SUPABASE_SERVICE_ROLE_KEY: 'k'.repeat(40), SITE_MEMBER_TOKEN_SECRET: SECRET } as Record<string, string>)[k] }, serve: (h: any) => { handler = h; } };
    (globalThis as any).fetch = async (_url: string, init: any) => {
      const body = JSON.parse(init.body); db.calls.push(body);
      if (db.state !== 'ok') return new Response(JSON.stringify({ state: db.state }), { status: 200 });
      // `leaky` = a database that wrongly hands all six to a caller without a token.
      return new Response(JSON.stringify({ state: 'ok', date: '2026-12-15', set_at: '2026-12-15T13:23:00Z', before: true, rows: body.p_member || db.leaky ? six : six.slice(0, 1) }), { status: 200 });
    };
    require('../supabase/functions/site-board/index.ts');
  });
  beforeEach(() => { db = { state: 'ok', calls: [], leaky: false }; jest.spyOn(console, 'log').mockImplementation(() => {}); jest.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => jest.restoreAllMocks());

  it('no token: the number posted 1st and nothing else', async () => {
    const r = await call(); const j = await r.json();
    expect(r.status).toBe(200);
    expect(j.rows).toEqual([{ rank: 1, n: '771', e: 91 }]);
    expect(j.member).toBe(false);
    expect(JSON.stringify(j)).not.toMatch(/77[2-6]/);
    expect(db.calls[0].p_member).toBe(false);
    expect(r.headers.get('cache-control')).toBe('no-store');
  });
  it('even a database that sends too much cannot leak past a caller with no token', async () => {
    db.leaky = true;
    const j = await (await call()).json();
    expect(j.rows.length).toBe(1);
    expect(JSON.stringify(j)).not.toMatch(/77[2-6]/);
  });
  it('a valid token: all six, with the board time and the before-the-draws flag', async () => {
    const r = await call({ token: await mintMemberToken(SECRET, Date.now()) }); const j = await r.json();
    expect(r.status).toBe(200);
    expect(j.rows.map((x: any) => x.n)).toEqual(['771', '772', '773', '774', '775', '776']);
    expect(j).toMatchObject({ date: '2026-12-15', before: true, member: true });
    expect(db.calls[0].p_member).toBe(true);
  });
  it('a forged or run-out token is refused before the database, and never falls back to an open answer', async () => {
    const old = await mintMemberToken(SECRET, Date.now() - 366 * DAY);
    const forged = await mintMemberToken('z'.repeat(MIN_MEMBER_SECRET), Date.now());
    for (const o of [{ token: old }, { token: forged }, { token: 'junk' }, { auth: 'Basic abc' }, { auth: 'Bearer' }]) {
      const r = await call(o);
      expect(r.status).toBe(401);
      expect(await r.json()).toEqual({ error: 'token' });
    }
    expect(db.calls.length).toBe(0);
  });
  it('before it opens to Free, or with no board today, a valid token still gets nothing', async () => {
    db.state = 'none';
    for (const token of [undefined, await mintMemberToken(SECRET, Date.now())]) {
      const r = await call({ token });
      expect(r.status).toBe(404);
      expect(await r.json()).toEqual({ error: 'none' });
    }
  });
  it('over the hourly limit: refused', async () => {
    db.state = 'limited';
    const r = await call({ token: await mintMemberToken(SECRET, Date.now()) });
    expect(r.status).toBe(429);
    expect(JSON.stringify(await r.json())).not.toMatch(/\d{3}/);
  });
  it('names no address of ours; the network address goes to the database only as a hash', async () => {
    expect(fnSrc).not.toMatch(/hitmasterzk|pages\.dev/);
    expect((await call({ method: 'POST' })).status).toBe(405);
    expect(db.calls.length).toBe(0);
    // with no list set, a page elsewhere gets what any visitor gets: the number posted 1st, never more (it has no token of ours)
    const r = await call({ origin: 'https://elsewhere.example' });
    expect(r.headers.get('access-control-allow-origin')).toBe('*');
    expect((await r.json()).rows.length).toBe(1);
    expect(db.calls[0].p_net_key).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(db.calls[0])).not.toContain('203.0.113.9');
  });
  it("OPEN-TIMES-1: ?best= gives yesterday's opened Pro board to anyone, keeps it 5 minutes, and nothing while it is closed", async () => {
    const was = globalThis.fetch, asked: string[] = []; let state = 'none';
    globalThis.fetch = (async (u: string, i: { body: string }) => { asked.push(`${u.split('/').pop()} ${JSON.parse(i.body).p_scope}`); return new Response(JSON.stringify(state === 'ok' ? { state, date: '2026-12-14', scope: 'evening', rows: six, finds: [[3, 'NJ', 'evening', 'box']] } : { state })); }) as never;
    const best = (b: string) => handler(new Request(`https://fn.local/site-board?best=${b}`, { headers: { origin: 'https://elsewhere.example' } }));
    const shut = await best('evening'); expect([shut.status, await shut.json(), shut.headers.get('cache-control')]).toEqual([404, { error: 'none' }, 'no-store']);
    expect((await best('allday')).status).toBe(404); expect(asked).toEqual(['site_board_best evening']);
    state = 'ok'; for (let i = 0; i < 2; i++) { const r = await best('evening'); expect([r.status, r.headers.get('cache-control')]).toEqual([200, 'public, max-age=300']); expect(await r.json()).toEqual({ date: '2026-12-14', scope: 'evening', rows: six, finds: [[3, 'NJ', 'evening', 'box']] }); }
    expect(asked).toHaveLength(2); globalThis.fetch = was;
  });
  it('when the operator sets the list of pages, a page off the list is refused', () => {
    expect(fnSrc).toContain("const ok = ORIGINS.length === 0 || originAllowed(origin, ORIGINS);");
    expect(fnSrc).toContain("if (!ok) return json(403, { error: 'origin' });");
  });
  it('logs states and counts only', async () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    await call({ token: await mintMemberToken(SECRET, Date.now()) });
    const lines = log.mock.calls.map(c => c.join(' ')).join('\n');
    expect(lines).toContain('[site-board] member: 6');
    expect(lines).not.toMatch(/77\d|m1\.|203\.0/);
  });
});

describe('the files around it', () => {
  it('web-lead answers a new and a repeat address alike, token included, and only when the secret exists', () => {
    expect(lead).toContain("return json(200, { ok: true, ...(MEMBER_SECRET.length >= MIN_MEMBER_SECRET ? { token: await mintMemberToken(MEMBER_SECRET, Date.now()) } : {}) });");
    expect((lead.match(/json\(200,/g) ?? []).length).toBe(1);
    expect(lead).toContain("if (outcome === 'limited') return json(429");
  });
  it('the function is listed for deploy with no JWT, reads through one function, and never reads the board table itself', () => {
    expect(readFileSync(join(root, 'supabase/config.toml'), 'utf8')).toMatch(/\[functions\.site-board\]\nverify_jwt = false/);
    const code = fnSrc.replace(/^\s*\/\/.*$/gm, '');
    expect((code.match(/fetch\(/g) ?? []).length).toBe(2);   // the board, and the auth server for the member marker (8d)
    expect(code).toContain('/auth/v1/user');
    expect(code).toContain('/rest/v1/rpc/${fn}'); expect([...code.matchAll(/await ask\('(\w+)'/g)].map(x => x[1]).sort()).toEqual(['site_board_best', 'site_board_today']);
    expect(code).not.toMatch(/rest\/v1\/(adaptive_tracking|slate_snapshots|site_public_boards)/);
  });
  it('the migration: read-only, service role only, release and late-board rules kept', () => {
    const body = sql.replace(/^\s*--.*$/gm, '');
    expect(sql).toContain('STATUS: APPLIED 2026-12-15');
    expect(body).not.toMatch(/\b(update|delete from|alter table|drop|truncate)\b/i);
    expect((body.match(/insert into/gi) ?? []).length).toBe(1);                // the one rate-limit row
    expect(body).toContain('insert into web_lead_attempts (bucket) values (p_net_key);');
    expect(body).toContain('site_board_released(a.slate_date, a.scope)');
    expect(body).toContain('having count(*) = 6 and count(distinct picks.rank) = 6');
    expect(body).toContain('h.created_at < w_1.board_set_at');
    expect(body).toContain("(coalesce(p_member, false) or b.rank = 1)");
    expect(body).toContain('revoke all on function public.site_board_today(text, boolean) from public, anon, authenticated;');
    expect(body).toMatch(/select p\.slate_date, p\.scope, p\.rank, p\.posted_order, w\.board_set_at, p\.energy/);
  });
});
