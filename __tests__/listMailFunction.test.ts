/**
 * MAIL-2: the list-mail function itself, run here with a pretend network. Nothing leaves the test: every request the function makes
 * is caught, and the one handed to the mail provider is read back.
 */
import { sampleScores } from '../scripts/mail1-sample';
type Call = { url: string; init: RequestInit };
const OPERATOR = '00000000-0000-0000-0000-000000000001';
const ENV: Record<string, string> = {
  SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service', ADMIN_OPS_KEY: 'k'.repeat(24),
  LEAD_LINK_SECRET: 's'.repeat(40), LIST_MAIL_KEY: 'provider-key-value', LIST_POSTAL_ADDRESS: '100 Sample Street, Sample City, ST 00000', CONSOLE_ORIGIN: 'https://console.example',
};
const now = Math.floor(Date.now() / 1000);
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const session = (over: Record<string, unknown> = {}) => `${b64({ alg: 'x' })}.${b64({ sub: OPERATOR, aal: 'aal2', amr: [{ method: 'totp', timestamp: now - 60 }, { method: 'otp', timestamp: now - 600 }], ...over })}.sig`;
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
const runData = (over: Record<string, unknown> = {}) => ({
  today, sent_today: 0, pro_week_open: false, board: ['418', '905', '273', '660', '137', '582'], board_before: true,
  yesterday: ['274', '016', '583', '729', '340', '891'].map(n => ({ n, match: null })), pro_at: `${today}T13:20:00Z`, middays: {},
  people: [{ lead: 7, email: 'reader@example.com', cadence: 'daily', consent: '2026-12-15a', chosen: false, stream: null, joined: today, last_click: null, ever: 0, next_l: 1, farewell_sent: false, next_b: 1,
    hours_since_benefit: null, sent_today: 0, member: false, home: null, pro: false, week_start: null, week_end: null, week_on: false, plays: 0, tracked: 0 }], ...over,
});

let mod: { runDaily(t: string, day: string, timed?: boolean): Promise<Record<string, unknown> | null> };
let held: Promise<unknown>[] = [];
let handler: (req: Request) => Promise<Response>;
let calls: Call[] = [];
let rpcs: Record<string, (args: Record<string, unknown>) => unknown>;
let provider: () => Response;
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeAll(() => {
  (globalThis as unknown as { Deno: unknown }).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: typeof handler) => { handler = h; } };
  (globalThis as unknown as { fetch: unknown }).fetch = async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    if (url.endsWith('/auth/v1/user')) return (init.headers as Record<string, string>).Authorization === 'Bearer ' + session() ? answer(200, { id: OPERATOR }) : answer(401, {});
    const fn = /\/rest\/v1\/rpc\/([a-z0-9_]+)$/.exec(url)?.[1];
    if (fn) { if (!rpcs[fn]) return answer(404, {}); const out = rpcs[fn](JSON.parse(String(init.body))); return out instanceof Response ? out : answer(200, out); }
    if (url === 'https://api.brevo.com/v3/smtp/email') return provider();
    if (url.endsWith('/functions/v1/list-mail')) return handler(new Request(url, init));   // a link of the teaser's wait calls the next
    throw new Error('unexpected request: ' + url);
  };
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  mod = require('../supabase/functions/list-mail/index.ts');
  (globalThis as unknown as { EdgeRuntime: unknown }).EdgeRuntime = { waitUntil: (p: Promise<unknown>) => { held.push(p); } };
});
beforeEach(() => {
  calls = []; provider = () => answer(201, { messageId: '<1@relay>' });
  rpcs = {
    console_list_mail: a => (a.p_operator === OPERATOR ? { today, cap: 200, sent: 0, tests: 0, failed: 0, refused: 0, stops: 0 } : answer(400, {})),
    console_list_mail_self: () => 'operator@example.com', switch_on: () => false, list_mail_run_data: () => runData(), list_mail_tiles: () => ({ allday: sampleScores(['418', '905', '273', '660', '137', '582']) }),
    list_mail_claim: () => 'ok:55', list_mail_done: () => null,
  };
});
const post = (body: unknown, headers: Record<string, string> = { Authorization: 'Bearer ' + session() }) =>
  handler(new Request('https://proj.supabase.co/functions/v1/list-mail', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }));
const sentTo = () => calls.filter(c => c.url.startsWith('https://api.brevo.com/'));

describe('list-mail: who may call', () => {
  it('nobody without the operator session or the Admin key', async () => {
    for (const h of [{}, { Authorization: 'Bearer anon' }, { Authorization: 'Bearer not-a-session' }, { 'X-Admin-Key': 'wrong' }, { 'X-Admin-Key': '' }]) expect((await post({ action: 'status' }, h as Record<string, string>)).status).toBe(401);
    expect(sentTo()).toEqual([]);
  });
  it('a session without the authenticator code, or with an old one, is refused', async () => {
    // The sign-in service accepts both of these sessions; the function itself must still refuse them.
    const real = globalThis.fetch;
    (globalThis as unknown as { fetch: unknown }).fetch = async (u: string, i: RequestInit = {}) => (u.endsWith('/auth/v1/user') ? answer(200, { id: OPERATOR }) : (real as unknown as (u: string, i: RequestInit) => Promise<Response>)(u, i));
    try {
      const noCode = session({ aal: 'aal1', amr: [{ method: 'otp', timestamp: now }] });
      expect(await (await post({ action: 'status' }, { Authorization: 'Bearer ' + noCode })).json()).toEqual({ error: 'no_second_factor' });
      const old = session({ amr: [{ method: 'totp', timestamp: now - 25 * 3600 }] });
      expect(await (await post({ action: 'status' }, { Authorization: 'Bearer ' + old })).json()).toEqual({ error: 'second_factor_too_old' });
      const oldLink = session({ amr: [{ method: 'totp', timestamp: now - 60 }, { method: 'otp', timestamp: now - 25 * 3600 }] });
      expect(await (await post({ action: 'test', kind: 'L1' }, { Authorization: 'Bearer ' + oldLink })).json()).toEqual({ error: 'sign in first' });
    } finally { (globalThis as unknown as { fetch: unknown }).fetch = real; }
    expect(sentTo()).toEqual([]);
  });
});

describe('list-mail: status', () => {
  it('counts, every kind off, the stored names as present or missing, never a value', async () => {
    const out = await (await post({ action: 'status' })).json();
    expect(out).toMatchObject({ cap: 200, ready: { key: true, postal: true, links: true }, switch_on: false, sender: 'board@news.hitmasterzk.com', key_expires: '2027-12-18', key_reminder: null });
    expect(Object.values(out.on).some(Boolean)).toBe(false);
    const text = JSON.stringify(out);
    for (const secret of [ENV.LIST_MAIL_KEY, ENV.LIST_POSTAL_ADDRESS, ENV.LEAD_LINK_SECRET, ENV.ADMIN_OPS_KEY, 'service']) expect(text).not.toContain(secret);
  });
});

describe('list-mail: a run', () => {
  it('sends NOTHING while list mail is off, as shipped, so the list is not even read', async () => {
    for (const trigger of ['pro_post', 'evening_import', 'sunday_import']) {
      const out = await (await post({ action: 'run', trigger }, { 'X-Admin-Key': ENV.ADMIN_OPS_KEY })).json();
      expect(out).toEqual({ sent: 0, stopped: false, report: ['The list mail switch is off. Nothing was sent.'] });
    }
    expect(sentTo()).toEqual([]);
    expect(calls.filter(c => c.url.includes('list_mail_run_data'))).toEqual([]);
    expect((await post({ action: 'run', trigger: 'made_up' })).status).toBe(400);
  });
});

describe('list-mail: the test email', () => {
  it('goes to the signed-in operator\'s own address and to no other, whatever the call says', async () => {
    const out = await (await post({ action: 'test', kind: 'L1', email: 'someone@else.example', to: 'someone@else.example', address: 'someone@else.example' })).json();
    expect(out).toEqual({ sent: true, why: '', subject: "Today's six are scored. One is open." });
    expect(sentTo()).toHaveLength(1);
    const req = sentTo()[0]; const body = JSON.parse(String(req.init.body));
    expect((req.init.headers as Record<string, string>)['api-key']).toBe(ENV.LIST_MAIL_KEY);
    expect(body.to).toEqual([{ email: 'operator@example.com' }]);
    expect(JSON.stringify(body)).not.toContain('else.example');
    expect(body.sender).toEqual({ name: 'HitMaster ZK6', email: 'board@news.hitmasterzk.com' });
    expect(body.replyTo.email).toMatch(/@hitmasterzk\.com$/);
    expect(body.headers['List-Unsubscribe']).toBe('<https://proj.supabase.co/functions/v1/lead-unsubscribe?t=test>');
    expect(body.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
    for (const part of ['Unsubscribe', 'Email settings', ENV.LIST_POSTAL_ADDRESS, '18 and over.']) { expect(body.textContent).toContain(part); expect(body.htmlContent).toContain(part); }
    expect(body.textContent).toContain('1st: 418, ZK6 score 94');
    // counted under the cap before it is sent, and closed after
    const order = calls.map(c => /rpc\/([a-z_]+)$/.exec(c.url)?.[1] ?? (c.url.includes('brevo') ? 'SEND' : 'auth'));
    expect(order).toEqual(['auth', 'console_list_mail_self', 'list_mail_run_data', 'list_mail_tiles', 'list_mail_claim', 'SEND', 'list_mail_done']);
    expect(JSON.parse(String(calls.find(c => c.url.endsWith('list_mail_claim'))!.init.body))).toEqual({ p_lead: null, p_mail: 'L1', p_day: today, p_trigger: 'test' });
  });
  it('the Admin key alone cannot ask for a test (the address comes from the session); only the two kinds', async () => {
    expect((await post({ action: 'test', kind: 'L1' }, { 'X-Admin-Key': ENV.ADMIN_OPS_KEY })).status).toBe(401);
    expect((await post({ action: 'test', kind: 'B1' })).status).toBe(400);
    expect(sentTo()).toEqual([]);
  });
  it('nothing is sent at the cap, with no board, on a late board, or to an account that is not the operator', async () => {
    rpcs.list_mail_claim = () => 'cap';
    expect(await (await post({ action: 'test', kind: 'L1' })).json()).toEqual({ sent: false, why: "the day's 200 are used" });
    rpcs.list_mail_claim = () => 'ok:1'; rpcs.list_mail_run_data = () => runData({ board: null });
    expect(await (await post({ action: 'test', kind: 'L1' })).json()).toEqual({ sent: false, why: "today's board is required" });
    rpcs.list_mail_run_data = () => runData({ board_before: false });
    expect((await (await post({ action: 'test', kind: 'L1' })).json()).why).toBe("today's board was not up before the first draw");
    rpcs.list_mail_run_data = () => runData(); rpcs.console_list_mail_self = () => answer(400, { message: 'not the operator' });
    expect((await post({ action: 'test', kind: 'L1' })).status).toBe(403);
    expect(sentTo()).toEqual([]);
  });
  it('a refusal by the mail provider is reported and recorded as failed, without the address', async () => {
    provider = () => answer(400, { code: 'invalid_parameter', message: 'x' });
    expect(await (await post({ action: 'test', kind: 'F1' })).json()).toMatchObject({ sent: false, why: 'the mail provider answered 400 invalid_parameter' });
    expect(JSON.parse(String(calls.find(c => c.url.endsWith('list_mail_done'))!.init.body))).toEqual({ p_id: 55, p_ok: false, p_provider: '400 invalid_parameter' });
  });
  it('without a stored name it answers "not ready" and sends nothing', async () => {
    const key = ENV.LIST_MAIL_KEY; ENV.LIST_MAIL_KEY = '';
    jest.resetModules(); require('../supabase/functions/list-mail/index.ts');   // eslint-disable-line @typescript-eslint/no-require-imports
    expect(await (await post({ action: 'test', kind: 'L1' })).json()).toEqual({ error: 'not ready', ready: { key: false, postal: true, links: true } });
    expect(sentTo()).toEqual([]);
    ENV.LIST_MAIL_KEY = key; jest.resetModules(); require('../supabase/functions/list-mail/index.ts');   // eslint-disable-line @typescript-eslint/no-require-imports
  });
});

// MAIL-SWITCHES-1: list mail (R1, R2) and the two daily emails, each behind its own switch.
const switchedOn = (...on: string[]) => { rpcs.switch_on = (a: { p_key?: string }) => on.includes(String(a.p_key)); };
describe('list-mail: the operator\'s posts and imports, by switch', () => {
  const person = (lead: number, over: Record<string, unknown> = {}) => ({ ...runData().people[0], lead, email: `p${lead}@example.com`, ...over });
  // The board teaser's own door sends nothing at once (L1-DELAY-1, below); this is the send itself, the same for every trigger.
  const run = async (trigger = 'allday_post') => { const { off: _off, ...said } = (await mod.runDaily(trigger, today))! as { off?: boolean; report: string[] }; return said as never as { sent: number; stopped: boolean; why: Record<string, number>; report: string[] }; };

  it('list mail ON, L1 and F1 OFF: no post and no import sends anything, and nobody is even read', async () => {
    switchedOn('list_mail'); rpcs.list_mail_run_data = () => runData({ people: [person(1), person(2, { member: true }), person(3, { member: true, pro: true })] });
    for (const t of ['allday_post', 'pro_post', 'evening_import', 'sunday_import']) expect(await run(t)).toEqual({ sent: 0, stopped: false, report: ['Both daily emails are off. Nothing was sent.'] });
    expect(sentTo()).toEqual([]); expect(calls.filter(c => /list_mail_(run_data|claim)/.test(c.url))).toEqual([]);
  });
  it('L1 and F1 ON, list mail OFF: nothing', async () => {
    switchedOn('mail_l1', 'mail_f1'); expect(await run()).toEqual({ sent: 0, stopped: false, report: ['The list mail switch is off. Nothing was sent.'] }); expect(sentTo()).toEqual([]);
  });
  it('a switch that cannot be read is off', async () => {
    rpcs.switch_on = (a: { p_key?: string }) => (a.p_key === 'list_mail' ? true : answer(500, {})); expect((await run()).report[0]).toMatch(/Both daily emails are off/); expect(sentTo()).toEqual([]);
  });
  it('each switch opens its own email and no other: L2 to L7, D1, B, W, N1, P1 and P2 stay off with everything switched on', async () => {
    const people = [person(1), person(2, { member: true }), person(3, { next_l: 2, ever: 1 }), person(4, { next_l: 8, ever: 7 }), person(5, { member: true, pro: true }), person(6, { joined: '2026-01-01', last_click: null })];
    const to = async (trigger: string, ...on: string[]) => { calls.length = 0; switchedOn('list_mail', ...on); rpcs.list_mail_run_data = () => runData({ people }); await run(trigger); return sentTo().map(c => { const b = JSON.parse(String(c.init.body)); return `${b.to[0].email.split('@')[0]} ${b.tags[2]}`; }); };
    expect(await to('allday_post', 'mail_l1')).toEqual(['p1 L1']); expect(await to('allday_post', 'mail_f1')).toEqual(['p2 F1']); expect(await to('allday_post', 'mail_l1', 'mail_f1')).toEqual(['p1 L1', 'p2 F1']);
    for (const t of ['pro_post', 'evening_import', 'sunday_import']) expect(await to(t, 'mail_l1', 'mail_f1')).toEqual([]);
  });
  it('switch on: one email each to the people the database listed, each with their own signed links; nobody without a consent on file', async () => {
    switchedOn('list_mail', 'mail_l1');
    rpcs.list_mail_run_data = () => runData({ people: [person(7), person(8, { consent: 'unknown' }), person(9, { consent: 'site-2026-12-17a', ever: 1 }), person(10, { member: true })] });
    const out = await run();
    expect(out).toMatchObject({ sent: 1, failed: 0, stopped: false });
    expect(out.why).toEqual({ 'no consent sentence on file': 1, 'agreed to one board, and the daily email has not started': 1, 'F1 off': 1 });
    const bodies = sentTo().map(c => JSON.parse(String(c.init.body)));
    expect(bodies.map(b => b.to)).toEqual([[{ email: 'p7@example.com' }]]);
    expect(bodies[0].headers['List-Unsubscribe']).toMatch(/^<https:\/\/proj\.supabase\.co\/functions\/v1\/lead-unsubscribe\?t=7\.[A-Za-z0-9_-]{43}>$/);
    expect(bodies[0].htmlContent).toContain('&amp;p=settings'); expect(bodies[0].htmlContent).toContain('&amp;go=signIn');
    expect(JSON.stringify(out)).not.toContain('example.com');   // the answer holds counts, never an address
  });
  it('at the cap the run STOPS: nothing more is sent, each one left is put on record, nothing is queued', async () => {
    switchedOn('list_mail', 'mail_l1');
    rpcs.list_mail_run_data = () => runData({ people: [1, 2, 3, 4, 5].map(i => person(i)) });
    let n = 0; rpcs.list_mail_claim = () => (++n <= 2 ? `ok:${n}` : 'cap');
    const out = await run();
    expect(out).toMatchObject({ sent: 2, stopped: true, why: { 'list cap 200 reached': 3 } });
    expect(out.report.at(-1)).toBe('STOPPED at the list cap (200 a day). The rest are not sent, and not queued to tomorrow.');
    expect(sentTo()).toHaveLength(2); expect(n).toBe(5);
  });
  it('the database\'s other refusals send nothing: two today, already sent, said stop since the list was read', async () => {
    switchedOn('list_mail', 'mail_l1');
    rpcs.list_mail_run_data = () => runData({ people: [person(1), person(2), person(3)] });
    const said = ['two', 'dup', 'stopped']; rpcs.list_mail_claim = () => said.shift();
    expect(await run()).toMatchObject({ sent: 0, why: { 'two emails already today': 1, 'this email already sent today': 1, 'email settings: stop': 1 } });
    expect(sentTo()).toEqual([]);
  });
  it('a day that is not today, a late board, or no board: nothing', async () => {
    switchedOn('list_mail', 'mail_l1');
    rpcs.list_mail_run_data = () => ({ today, not_today: true });
    expect(((await mod.runDaily('allday_post', '2026-12-01'))!.report as string[])[0]).toMatch(/is not today .* never sent late/);
    rpcs.list_mail_run_data = () => runData({ board_before: false });
    expect(await run()).toMatchObject({ sent: 0, why: { "today's board was not up before the first draw": 1 } });
    rpcs.list_mail_run_data = () => runData({ board: null });
    expect(await run()).toMatchObject({ sent: 0, why: { "today's board is required": 1 } });
    expect(sentTo()).toEqual([]);
  });
});

// L1-DELAY-1: ten minutes after the first copy of the day. The database is played by `row`, with the rules that check.sh proves on the real SQL.
describe('the board teaser, ten minutes after the first copy', () => {
  const T = '11111111-2222-4333-8444-555555555555', person = (lead: number, over: Record<string, unknown> = {}) => ({ ...runData().people[0], lead, email: `p${lead}@example.com`, ...over });
  let row: { state: string; left: number; fails: number; some: boolean; why: string } | null, logs: string[], slept: number[], claimed: Set<number>, real: typeof setTimeout;
  const view = () => row && { state: row.state, due_at: `${today}T14:03:00Z`, sent_at: row.some ? `${today}T14:03:05Z` : null, again: row.state === 'waiting' && row.fails > 0, partly: false, why: row.why || null };
  beforeEach(() => {
    row = null; held = []; logs = []; slept = []; claimed = new Set(); real = globalThis.setTimeout;
    jest.spyOn(console, 'log').mockImplementation((...x) => { logs.push(x.join(' ')); });
    // Time passes at once: a sleep only takes its length off what is left.
    (globalThis as unknown as { setTimeout: unknown }).setTimeout = (f: () => void, ms = 0) => { slept.push(ms); if (row && row.left > 0) row.left = Math.max(0, row.left - ms / 1000); return real(f, 0); };
    Object.assign(rpcs, {
      list_mail_teaser_arm: () => { if (row) return { ticket: null, teaser: view() }; row = { state: 'waiting', left: 600, fails: 0, some: false, why: '' }; return { ticket: T, teaser: view() }; },
      list_mail_teaser_view: () => view(), list_mail_teaser_lost: () => null,
      list_mail_teaser_tick: (a: Record<string, unknown>) => { if (a.p_ticket !== T || !row || row.state !== 'waiting') return { do: 'stop' }; if (row.left > 0) return { do: 'wait', seconds: row.left }; row.state = 'sending'; return { do: 'send', day: today }; },
      list_mail_teaser_end: (a: Record<string, unknown>) => { row!.some ||= !!a.p_some; row!.why = String(a.p_why); if (a.p_result === 'more' || (a.p_result === 'failed' && a.p_again && row!.fails === 0)) { row!.state = 'waiting'; if (a.p_result === 'failed') { row!.fails++; row!.left = 60; } return true; } row!.state = row!.some ? 'sent' : a.p_result === 'failed' ? 'failed' : 'none'; return false; },
      list_mail_claim: (a: Record<string, unknown>) => { const n = Number(a.p_lead); if (claimed.has(n)) return 'dup'; claimed.add(n); return `ok:${n}`; },
      list_mail_done: (a: Record<string, unknown>) => { if (!a.p_ok) claimed.delete(Number(a.p_id)); return null; },
    });
    switchedOn('list_mail', 'mail_l1'); rpcs.list_mail_run_data = () => runData({ people: [person(1), person(2)] });
  });
  afterEach(() => { (globalThis as unknown as { setTimeout: unknown }).setTimeout = real; jest.restoreAllMocks(); });
  const copy = async () => (await post({ action: 'run', trigger: 'allday_post' })).json(), settle = async () => { for (let i = 0; i < held.length; i++) await held[i]; };

  it('the copy itself sends nothing and says when; ten minutes of waiting, then one send, and the page need not be open', async () => {
    const said = await copy(); expect(said).toMatchObject({ sent: 0, teaser: { state: 'waiting' } }); expect(sentTo()).toEqual([]);
    await settle(); expect(sentTo()).toHaveLength(2); expect(row!.state).toBe('sent');
    expect(slept.filter(ms => ms <= 90_000).reduce((n, ms) => n + ms, 0)).toBeGreaterThanOrEqual(600_000); expect(slept.filter(ms => ms > 90_000)).toEqual([]);   // no link sleeps longer than one call may live
  });
  it('copied again, by two pages, before and after: still one email each', async () => {
    await copy(); await copy(); await copy(); await settle(); await copy(); await settle(); expect(sentTo()).toHaveLength(2);
  });
  it('the switch is read at the moment of sending: off by then, nothing goes; on by then, it goes', async () => {
    await copy(); switchedOn('list_mail'); await settle(); expect(sentTo()).toEqual([]); expect(row).toMatchObject({ state: 'none', why: 'off' });
    row = null; held = []; switchedOn(); await copy(); switchedOn('list_mail', 'mail_l1'); await settle(); expect(sentTo()).toHaveLength(2);
  });
  it('a switch that cannot be read is a failure, not "off": one more try, then it stops for good', async () => {
    await copy(); rpcs.switch_on = () => answer(500, {}); await settle(); expect(sentTo()).toEqual([]); expect(row).toMatchObject({ state: 'failed', fails: 1 }); expect(logs.filter(l => /not read/.test(l))).toHaveLength(2);
  });
  it('the caps are the database\'s, asked for each person as before', async () => {
    rpcs.list_mail_run_data = () => runData({ people: [1, 2, 3, 4].map(i => person(i)) }); let n = 0; rpcs.list_mail_claim = () => (++n === 1 ? 'two' : n === 2 ? 'ok:2' : 'cap'); await copy(); await settle();
    expect(sentTo()).toHaveLength(1); expect(JSON.parse(String(calls.find(c => c.url.endsWith('list_mail_claim'))!.init.body))).toMatchObject({ p_mail: 'L1', p_day: today, p_trigger: 'allday_post' });
  });
  it('the provider refuses: one more try, never a third', async () => { provider = () => answer(400, { code: 'x' }); await copy(); await settle(); expect(sentTo()).toHaveLength(4); expect(row!.state).toBe('failed'); });
  it('one refused: the second try goes to that one alone', async () => {
    let n = 0; provider = () => (++n === 2 ? answer(400, {}) : answer(201, { messageId: 'm' })); await copy(); await settle(); expect(sentTo().map(c => JSON.parse(String(c.init.body)).to[0].email)).toEqual(['p1@example.com', 'p2@example.com', 'p2@example.com']); expect(row!.state).toBe('sent');
  });
  it('no clear answer from the provider: it may have gone, so it is never sent again', async () => { provider = () => answer(502, {}); await copy(); await settle(); expect(sentTo()).toHaveLength(2); expect(row).toMatchObject({ state: 'failed', why: 'no answer' }); });
  it('only the ticket opens the wait, and only its own day\'s send; a look reads and sends nothing', async () => {
    const tick = (ticket: unknown) => post({ action: 'teaser_link', ticket }, {}); expect((await tick('x')).status).toBe(400); expect((await tick('99999999-2222-4333-8444-555555555555')).status).toBe(202); await settle(); expect(sentTo()).toEqual([]);
    expect((await post({ action: 'teaser' }, {})).status).toBe(401); expect(await (await post({ action: 'teaser' })).json()).toEqual({ teaser: null });
  });
  it('a wait that went quiet is taken up by the next look', async () => { row = { state: 'waiting', left: 0, fails: 0, some: false, why: '' }; rpcs.list_mail_teaser_lost = () => T; await post({ action: 'teaser' }); await settle(); expect(sentTo()).toHaveLength(2); });
  it('the log has no address and no count', async () => { await copy(); await settle(); expect(logs.length).toBeGreaterThan(0); for (const l of logs) expect(l).not.toMatch(/@|\b2\b sent|p\d|\d+ (sent|failed)/); });
});

// OPEN-TIMES-1 section 4. Who is Pro, turned on, not stopped and under the caps is the database's (scripts/mail2/p1_checks.sql); here: what leaves, to whom, and how often.
describe('P1: the 18 to the Pro members who turned it on', () => {
  const T = '22222222-2222-4333-8444-555555555555', three = (a: string) => sampleScores(['1', '2', '3', '4', '5', '6'].map(x => a + x));
  const tiles = { allday: three('10'), midday: three('20'), evening: three('30') }, key = { 'X-Admin-Key': ENV.ADMIN_OPS_KEY };
  let state: string, fails: number, why: string, people: { who: string; email: string }[], id: number, real: typeof setTimeout;
  beforeEach(() => {
    state = 'none yet'; fails = 0; why = ''; id = 70; held = []; people = [{ who: 'a', email: 'pa@example.com' }, { who: 'b', email: 'pb@example.com' }];
    real = globalThis.setTimeout; (globalThis as unknown as { setTimeout: unknown }).setTimeout = (f: () => void) => real(f, 0); jest.spyOn(console, 'log').mockImplementation(() => undefined);
    Object.assign(rpcs, {
      switch_on: (a: Record<string, unknown>) => ['list_mail', 'mail_p1'].includes(String(a.p_key)),
      list_mail_p1_arm: () => { if (state !== 'none yet') return { ticket: null }; state = 'waiting'; return { ticket: T }; }, list_mail_teaser_lost: () => null,
      list_mail_teaser_tick: (a: Record<string, unknown>) => { if (a.p_ticket !== T || state !== 'waiting') return { do: 'stop' }; state = 'sending'; return { do: 'send', day: today, mail: 'P1' }; },
      list_mail_teaser_end: (a: Record<string, unknown>) => { why = String(a.p_why); if (a.p_again && fails === 0) { fails++; state = 'waiting'; return true; } state = String(a.p_result); return false; },
      list_mail_p1_data: () => tiles, list_mail_p1_people: () => people, list_mail_p1_claim: () => `ok:${++id}`,
    });
  });
  afterEach(() => { (globalThis as unknown as { setTimeout: unknown }).setTimeout = real; jest.restoreAllMocks(); });
  const workflow = () => post({ action: 'run', trigger: 'workflow' }, key), settle = async () => { for (let i = 0; i < held.length; i++) await held[i]; };
  const mails = () => sentTo().map(c => JSON.parse(String(c.init.body)) as { to: { email: string }[]; subject: string; htmlContent: string; textContent: string; headers: Record<string, string> });

  it('the workflow\'s end sends to each once, all 18 with scores, a plain sign-in button, and an unsubscribe', async () => {
    await workflow(); await workflow(); await settle(); expect(mails().map(m => m.to[0].email)).toEqual(['pa@example.com', 'pb@example.com']); expect(state).toBe('sent');
    const m = mails()[0]; for (const b of Object.values(tiles)) for (const x of b) expect(m.textContent).toContain(`${x.n}, ZK6 score`);
    expect(m.textContent).toContain('https://app.hitmasterzk.com/sign-in'); expect(m.htmlContent).toMatch(/href="https:\/\/app\.hitmasterzk\.com\/sign-in\?src=email&amp;m=P1"[^>]*>\s*Open them in the app/);
    expect(m.headers['List-Unsubscribe']).toMatch(/^<https:/); expect(m.textContent).not.toMatch(/\b[1-6](st|nd|rd|th)\b|daily, weekly|pa@example/);
    expect(mails()[1].headers['List-Unsubscribe']).not.toBe(m.headers['List-Unsubscribe']);
  });
  it('before the boards are open the database gives none, and nothing leaves; the test email waits too', async () => {
    rpcs.list_mail_p1_data = () => null; await workflow(); await settle(); expect(sentTo()).toEqual([]);
    const r = await post({ action: 'test', kind: 'P1' }); expect(await r.json()).toEqual({ sent: false, why: "today's three boards are not open to Pro yet" }); expect(sentTo()).toEqual([]);
  });
  it('the test goes to the operator alone', async () => { expect((await post({ action: 'test', kind: 'P1' })).status).toBe(200); expect(mails().map(m => m.to[0].email)).toEqual(['operator@example.com']); });
  it('switch off at the send: nothing; no answer from the provider: never a second one', async () => {
    const on = rpcs.switch_on; rpcs.switch_on = a => a.p_key === 'list_mail'; await workflow(); await settle(); expect(sentTo()).toEqual([]); expect(why).toBe('off');
    rpcs.switch_on = on; state = 'none yet'; held = []; provider = () => answer(502, {}); await workflow(); await settle(); expect(sentTo()).toHaveLength(2); expect(why).toBe('no answer');
  });
  it('the cap stops it; the operator key or session is needed', async () => {
    rpcs.list_mail_p1_claim = () => 'cap'; await workflow(); await settle(); expect(sentTo()).toEqual([]); expect(why).toBe('cap'); expect((await post({ action: 'run', trigger: 'workflow' }, {})).status).toBe(401);
  });
});
