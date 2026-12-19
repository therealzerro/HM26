/** CONSOLE-REELS-1 part B (Ledger 12/18 10:45 and 11:12 AM): the run on a PUBLIC repo. The database's rules: scripts/console-media-check/check.sh. */
import { execFileSync } from 'child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { gateRule, readOutcomes } from '../supabase/functions/_shared/reelGate';

const root = join(__dirname, '..'), read = (f: string) => readFileSync(join(root, f), 'utf8');
const T = '2026-12-18', ask = (m: string, url: string, body: unknown = null) => { const u = new URL('https://x' + url); return gateRule(m, u.pathname, u.searchParams, body, T).go; };
const row = { reel_date: T, kind: 'midday_pro', video_path: 'midday_pro/20261218/midday_pro_20261218.mp4', video_1x1_path: null, sheet_path: null, duration_s: 39, caption: 'x', caption_pro: null, caption_meta: null, status: 'ready', posted_at: null, target_name: null, updated_at: 'now' };
const id = '"00000000-0000-4000-8000-000000000001"';

describe('the gate', () => {
  it('lets the reel scripts do what they do', () => {
    expect(ask('GET', '/rest/v1/histories?select=date_et,session&date_et=gte.2026-11-18')).toBe('pass');
    expect(ask('GET', `/rest/v1/adaptive_tracking?slate_date=eq.${T}&or=(hit_box.eq.true,hit_straight.eq.true)&select=scope,combo`)).toBe('pass');
    expect(ask('GET', '/rest/v1/app_config?key=in.(social_free_group_url,social_pro_url,pro_price_display)&select=key,value')).toBe('pass');
    expect(ask('POST', '/rest/v1/rpc/pro_week_window', {})).toBe('pass');
    expect(ask('POST', '/rest/v1/marketing_reels?on_conflict=reel_date,kind', row)).toBe('row');
    expect(ask('POST', '/rest/v1/marketing_reels?on_conflict=reel_date,kind', { ...row, kind: 'verify', reel_date: '2026-12-17', video_path: 'verify/20261217/verify_reel_20261217.mp4' })).toBe('row');
    expect(ask('PATCH', `/rest/v1/marketing_reels?id=in.(${id},${id})`, { status: 'archived', updated_at: 'now' })).toBe('pass');
    expect(ask('DELETE', '/storage/v1/object/marketing-reels', { prefixes: ['midday_pro/20261217/midday_pro_20261217.mp4', 'captions/20261101.pdf'] })).toBe('pass');
    expect(ask('POST', '/sign', { path: row.video_path })).toBe('sign'); expect(ask('POST', '/sign', { path: 'captions/20261218.pdf' })).toBe('sign');
    expect(ask('POST', '/rest/v1/app_config?on_conflict=key', { key: 'reel_last_run_summary', value: '{}' })).toBe('pass');
  });
  it('refuses members, leads, subscribers, the sign-in service and every other function', () => {
    for (const t of ['pro_subscribers', 'web_leads', 'profiles', 'pro_entitlements', 'member_plays', 'operator_log', 'reel_runs', 'list_mail_sends']) expect([t, ask('GET', `/rest/v1/${t}?select=*`)]).toEqual([t, 'no']);
    for (const p of ['/auth/v1/admin/users', '/functions/v1/console-pro', '/rest/v1/', '/rest/v1/rpc/console_people', '/rest/v1/rpc/reel_run_end', '/storage/v1/object/list/profile-photos', '/rest/v1/histories/../web_leads', '/rest/v1/histories%2f..', '//rest/v1/histories'])
      for (const m of ['GET', 'POST']) expect([p, ask(m, p, {})]).toEqual([p, 'no']);
    expect(ask('GET', '/rest/v1/marketing_reels?select=id,operator_log(*)')).toBe('no');
    expect(ask('GET', '/rest/v1/app_config?select=*')).toBe('no'); expect(ask('GET', '/rest/v1/app_config?key=eq.x&key=in.(social_free_group_url,social_pro_url,pro_price_display)')).toBe('no');
  });
  it('writes only reel rows of today and yesterday, never a mark, never a live row put away by another change', () => {
    const up = (b: object) => ask('POST', '/rest/v1/marketing_reels', { ...row, ...b });
    expect([up({ reel_date: '2026-12-16' }), up({ status: 'posted' }), up({ posted_at: 'now' }), up({ kind: 'x' }), up({ id: 'x' }), up({ video_path: 'evening_pro/20261218/a.mp4' })]).toEqual(Array(6).fill('no'));
    expect(ask('POST', '/rest/v1/marketing_reels', [row])).toBe('no'); expect(ask('DELETE', '/rest/v1/marketing_reels?id=not.is.null')).toBe('no');
    expect(ask('PATCH', `/rest/v1/marketing_reels?id=in.(${id})`, { status: 'archived', caption: 'x' })).toBe('no'); expect(ask('PATCH', '/rest/v1/marketing_reels?id=not.is.null', { status: 'archived' })).toBe('no');
    expect(ask('POST', '/rest/v1/histories', {})).toBe('no'); expect(ask('POST', '/rest/v1/app_config', { key: 'k6_singles_max', value: '1' })).toBe('no');
  });
  it("deletes no file of today's and uploads nothing but reels and today's PDF", () => {
    for (const p of [row.video_path, 'captions/20261218.pdf', 'other/x.mp4', '']) expect(ask('DELETE', '/storage/v1/object/marketing-reels', { prefixes: [p] })).toBe('no');
    expect(ask('DELETE', '/storage/v1/object/marketing-reels', { prefixes: [] })).toBe('no');
    for (const p of ['captions/20261217.pdf', 'midday_pro/20261201/a.mp4', 'midday_pro/20261218/a.html', '../x.mp4', 'midday_pro/20261218/../../x.mp4']) expect([p, ask('POST', '/sign', { path: p })]).toEqual([p, 'no']);
  });
  it('reads the runner\'s own lines, and only those', () => {
    expect(readOutcomes('midday_pro|built|\nrecord_public|skipped|its rule\nnonsense\nx|built|')).toEqual([{ kind: 'midday_pro', status: 'built', why: '' }, { kind: 'record_public', status: 'skipped', why: 'its rule' }]);
  });
  it('both locks come before anything else, and the key is never logged', () => {
    const fn = read('supabase/functions/reel-gate/index.ts');
    const at = (s: string) => { expect(fn).toContain(s); return fn.indexOf(s); };
    expect(at('same(given, RUN_KEY)')).toBeLessThan(at("rpc('reel_run_open'")); expect(at("'no run is open'")).toBeLessThan(at('gateRule(req.method'));
    expect(fn).toContain('RUN_KEY.length < 32'); expect(fn).not.toMatch(/console\.\w+\([^)]*(given|RUN_KEY|text|at\.)/);
  });
});

describe('the workflow', () => {
  const wf = read('.github/workflows/reels-assemble.yml'), live = wf.split('\n').filter(l => !l.trim().startsWith('#')).join('\n');
  it('starts only by hand, can change nothing in the repo, and keeps no file', () => {
    expect(live).toMatch(/on:\n {2}workflow_dispatch:/); expect(live).not.toMatch(/schedule|cron|push:|pull_request|upload-artifact|actions\/cache|STEP_SUMMARY|git (add|commit|push)/);
    expect(live).toMatch(/permissions:\n {2}contents: read\n\n/); expect(live).toContain('persist-credentials: false'); expect(live).toContain('cancel-in-progress: false');
  });
  it('holds no service key', () => {
    expect(wf.match(/secrets\.\w+/g)!.map(s => s.slice(8)).sort()).toEqual(['REEL_RUN_KEY', 'REEL_RUN_KEY', 'REEL_SUPABASE_ANON_KEY', 'REEL_SUPABASE_URL']);
  });
  it('every command is ci.sh, and ci.sh is private from its first lines', () => {
    for (const r of live.match(/run: .*/g)!) expect(r).toMatch(/^run: bash scripts\/assemble\/ci\.sh [a-z]+$/);
    const sh = read('scripts/assemble/ci.sh'); expect(sh.match(/>&3/g)!.length).toBe(2); expect(sh).not.toMatch(/set -x|\/dev\/(tty|stderr|stdout)/);
    for (const l of sh.split('\n')) if (l.includes('>&3') && !l.startsWith('exec')) expect(l.startsWith('say()')).toBe(true);
  });
});

describe('what reaches the public log', () => {
  const run = (step: string, extra: Record<string, string> = {}, dir = mkdtempSync(join(tmpdir(), 'reels-'))) => {
    let out = '', code = 0; try { out = execFileSync('bash', [join(root, 'scripts/assemble/ci.sh'), step], { env: { PATH: process.env.PATH!, HOME: dir, RUNNER_TEMP: dir, ...extra } as unknown as NodeJS.ProcessEnv, stdio: ['ignore', 'pipe', 'pipe'] }).toString(); } catch (e) { const x = e as { stdout: Buffer; stderr: Buffer; status: number }; out = x.stdout.toString() + x.stderr.toString(); code = x.status; }
    return { out, code, dir };
  };
  it('a missing secret stops it, and only fixed words come out', () => {
    const r = run('setup'); expect(r.code).toBe(1); expect(r.out).toBe('step setup: start\nstep setup: failed\n');
    expect(readFileSync(join(r.dir, 'reels/private.log'), 'utf8')).toContain('SUPABASE_URL is not set');
  });
  it('the last check fails on a digit or a caption in the public log', () => {
    for (const bad of ['board 4 8 1', 'reel x: 481', "Today's six are up!"]) { const d = mkdtempSync(join(tmpdir(), 'reels-')); run('setup', {}, d); writeFileSync(join(d, 'reels/public.log'), `step setup: ok\n${bad}\n`); expect([bad, run('log', {}, d).code]).toEqual([bad, 1]); }
    const d = mkdtempSync(join(tmpdir(), 'reels-')); run('setup', {}, d); expect(run('log', {}, d)).toMatchObject({ code: 0, out: 'step log: start\nstep log: ok\n' });
  });
});

describe('the publishers talk to the gate, not to the live address the job is given', () => {
  it('a script that reads .env.backtest inside the assemble step gets the gate and the run key', () => {
    const d = mkdtempSync(join(tmpdir(), 'reels-')); mkdirSync(join(d, 'scripts/assemble'), { recursive: true }); copyFileSync(join(root, 'scripts/assemble/ci.sh'), join(d, 'scripts/assemble/ci.sh'));
    writeFileSync(join(d, '.env.backtest'), 'SUPABASE_URL=https://db.test/functions/v1/reel-gate\nSUPABASE_SERVICE_ROLE_KEY=RUNKEY\n');
    writeFileSync(join(d, 'scripts/run-daily-reels.sh'), `node -e 'require(${JSON.stringify(require.resolve('dotenv'))}).config({path:".env.backtest"});require("fs").writeFileSync("seen",process.env.SUPABASE_URL+" "+process.env.SUPABASE_SERVICE_ROLE_KEY)'\n: > "$HM26_OUTCOMES_FILE"\n`);
    execFileSync('bash', [join(d, 'scripts/assemble/ci.sh'), 'assemble'], { env: { PATH: process.env.PATH!, HOME: d, RUNNER_TEMP: d, LANES: 'verify', SUPABASE_URL: 'https://db.test', SUPABASE_ANON_KEY: 'anon' } as unknown as NodeJS.ProcessEnv, stdio: 'pipe' });
    expect(readFileSync(join(d, 'seen'), 'utf8')).toBe('https://db.test/functions/v1/reel-gate RUNKEY');
  });
  it('the begin and end calls still get the live address', () => { expect(read('scripts/assemble/ci.sh')).toMatch(/case "\$\{1:-\}" in data\|server\|assemble\) unset SUPABASE_URL/); });
});

describe('the run script in the two modes', () => {
  const sh = read('scripts/run-daily-reels.sh');
  it('assembly only leaves out the Pro Brief and the site build; the operator\'s own run keeps both', () => {
    const a = sh.indexOf('if [ -z "${HM26_ASSEMBLE_ONLY:-}" ]; then'), z = sh.indexOf('\nfi\n', a), part = sh.slice(a, z);
    expect(a).toBeGreaterThan(0); for (const s of ['site-pro-brief.ts hold', 'site-pro-brief.ts store', 'request-site-build.ts']) { expect(part).toContain(s); expect(sh.split('npx tsx scripts/' + s).length).toBe(2); }
  });
});

describe('the gate itself, with a pretend database behind it', () => {
  const KEY = 'k'.repeat(40), calls: { url: string; init: RequestInit }[] = []; let handler: (r: Request) => Promise<Response>, open: string | null = 'run-1', status = 'ready';
  const was = { fetch: global.fetch, Deno: (global as Record<string, unknown>).Deno };
  beforeAll(() => {
    (global as Record<string, unknown>).Deno = { env: { get: (k: string) => ({ SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'SERVICE', REEL_RUN_KEY: KEY } as Record<string, string>)[k] }, serve: (h: typeof handler) => { handler = h; } };
    global.fetch = (async (url: string, init: RequestInit = {}) => { calls.push({ url, init });
      const say = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { 'content-type': 'application/json' } });
      return url.endsWith('/rpc/reel_run_open') ? say(open) : url.includes('select=status') ? say([{ status }]) : url.includes('/upload/sign/') ? say({ url: '/object/upload/sign/marketing-reels/x?token=t' }) : say([{ ok: 1 }]); }) as typeof fetch;
    jest.isolateModules(() => { require('../supabase/functions/reel-gate/index.ts'); });
  });
  afterAll(() => { global.fetch = was.fetch; (global as Record<string, unknown>).Deno = was.Deno; });
  beforeEach(() => { calls.length = 0; open = 'run-1'; status = 'ready'; });
  const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), file = `midday_pro/${day.replace(/-/g, '')}/a.mp4`;
  const hit = (method: string, path: string, body?: unknown, key = KEY) => handler(new Request('https://db.test/functions/v1/reel-gate' + path, { method, headers: { apikey: key }, body: body === undefined ? undefined : JSON.stringify(body) }));

  it('a wrong key is refused before the database is asked anything', async () => { expect((await hit('GET', '/rest/v1/histories', undefined, 'x')).status).toBe(401); expect(calls).toEqual([]); });
  it('the right key opens nothing while no run is open', async () => { open = null; expect((await hit('GET', '/rest/v1/histories')).status).toBe(403); expect(calls.length).toBe(1); });
  it('an allowed read goes on as asked, with the function\'s own key', async () => {
    expect((await hit('GET', '/rest/v1/histories?select=id&date_et=eq.2026-12-17')).status).toBe(200);
    expect(calls[1].url).toBe('https://db.test/rest/v1/histories?select=id&date_et=eq.2026-12-17'); expect(new Headers(calls[1].init.headers).get('apikey')).toBe('SERVICE');
  });
  it('a refused read never reaches the database', async () => { expect((await hit('GET', '/rest/v1/pro_subscribers?select=email')).status).toBe(403); expect(calls.length).toBe(1); });
  it('a reel already posted is not replaced: no row, no file', async () => {
    const r = { ...row, reel_date: day, video_path: file }; expect((await hit('POST', '/sign', { path: file })).status).toBe(200); expect((await hit('POST', '/rest/v1/marketing_reels?on_conflict=reel_date,kind', r)).status).toBe(200);
    status = 'posted'; expect((await hit('POST', '/sign', { path: file })).status).toBe(409); expect((await hit('POST', '/rest/v1/marketing_reels?on_conflict=reel_date,kind', r)).status).toBe(409);
  });
  it('the end is done only when something was built and nothing failed', async () => {
    const end = async (stage: string, outcomes: string) => { calls.length = 0; await hit('POST', '/run/end', { stage, outcomes, said: 'x' }); return JSON.parse(String(calls[1].init.body)); };
    expect((await end('done', 'midday_pro|built|\nrecord_public|skipped|rule')).p_ok).toBe(true); expect((await end('done', 'midday_pro|built|\nallday_pro|failed|x')).p_ok).toBe(false);
    expect((await end('data', '')).p_ok).toBe(false); expect((await end('done', '')).p_ok).toBe(false);
  });
});
