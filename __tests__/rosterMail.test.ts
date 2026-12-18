/**
 * ROSTER-MAIL-1 (Ledger 12/18 12:58 PM ET): the email to Facebook Pro subscribers who have not signed in. The two server functions run here
 * with a pretend network: nothing leaves the test. The database's own rules are checked by scripts/mail2/check.sh.
 */
import { readFileSync } from 'fs';
import { composeRoster, firstName } from '../lib/listMail';
import { leadToken, readLeadToken, readRosterToken, rosterPage, rosterToken } from '../supabase/functions/_shared/leadLink';

const OPERATOR = '00000000-0000-0000-0000-000000000001', SECRET = 's'.repeat(40), POSTAL = '100 Sample Street, Sample City, ST 00000';
const ENV: Record<string, string> = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service', ADMIN_OPS_KEY: 'k'.repeat(24), LEAD_LINK_SECRET: SECRET, LIST_MAIL_KEY: 'provider-key-value', LIST_POSTAL_ADDRESS: POSTAL };
const now = Math.floor(Date.now() / 1000), b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const SESSION = `${b64({ alg: 'x' })}.${b64({ sub: OPERATOR, aal: 'aal2', amr: [{ method: 'totp', timestamp: now - 60 }, { method: 'otp', timestamp: now - 600 }] })}.sig`;
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
type H = (req: Request) => Promise<Response>;
const handlers: H[] = []; let calls: { url: string; init: RequestInit }[] = []; let rpcs: Record<string, (a: Record<string, unknown>) => unknown>; let logs: string[] = [];
const people = [{ roster_id: 'a', email: 'ann@example.com', name: 'ann Lee', stand: 'go' }, { roster_id: 'b', email: 'bo@example.com', name: 'B.', stand: 'go' }, { roster_id: 'c', email: 'cy@example.com', name: 'Cy', stand: 'wait' }];
beforeAll(() => {
  (globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: H) => { handlers.push(h); } };
  (globalThis as any).fetch = async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    if (url.endsWith('/auth/v1/user')) return (init.headers as any).Authorization === 'Bearer ' + SESSION ? answer(200, { id: OPERATOR }) : answer(401, {});
    const fn = /\/rest\/v1\/rpc\/([a-z_]+)$/.exec(url)?.[1];
    if (fn) return rpcs[fn] ? answer(200, rpcs[fn](JSON.parse(String(init.body)))) : answer(404, {});
    if (url === 'https://api.brevo.com/v3/smtp/email') return answer(201, { messageId: '<1@relay>' });
    throw new Error('unexpected request: ' + url);
  };
  for (const k of ['log', 'error'] as const) jest.spyOn(console, k).mockImplementation((...a) => { logs.push(a.join(' ')); });
  /* eslint-disable @typescript-eslint/no-require-imports */
  require('../supabase/functions/list-mail/index.ts'); require('../supabase/functions/lead-unsubscribe/index.ts');
});
let n = 0;
beforeEach(() => {
  calls = []; logs = []; n = 70;
  rpcs = { console_list_mail: () => ({ cap: 200 }), console_list_mail_self: () => 'operator@example.com', switch_on: () => true, console_roster_mail: () => ({ go: 2, wait: 1, done: 0, left_today: 200, last_at: null, tested: true }),
    roster_mail_people: () => people, roster_mail_claim: () => 'ok:' + ++n, list_mail_claim: () => 'ok:55', list_mail_done: () => null, roster_mail_address: () => 'ann@example.com', roster_mail_stop: () => 'done', console_roster_mail_reset: () => null };
});
const post = (body: unknown, headers: Record<string, string> = { Authorization: 'Bearer ' + SESSION }) => handlers[0](new Request('https://proj.supabase.co/functions/v1/list-mail', { method: 'POST', headers, body: JSON.stringify(body) })).then(r => r.json());
const link = (q: string, init: RequestInit = {}) => handlers[1](new Request('https://proj.supabase.co/functions/v1/lead-unsubscribe' + q, init));
const mails = () => calls.filter(c => c.url.includes('brevo')).map(c => JSON.parse(String(c.init.body)));
const did = (fn: string) => calls.filter(c => c.url.endsWith('/rpc/' + fn)).length;

it('the email: the name or "Hi there,", the whole foot, no price, and the steps under the button', () => {
  const L = { unsubscribe: 'https://x.example/u?t=R.1', settings: 'https://x.example/u?t=R.1&p=settings', go: (d: string) => 'https://x.example/u?t=R.1&go=' + d };
  const m = composeRoster('ann Lee', '2026-12-18', L, POSTAL); if (!('mail' in m)) throw new Error(m.refusal);
  expect(m.mail.subject).toBe('Your HitMaster Pro now works in the app'); expect(m.mail.text).toContain('Hi Ann,'); expect(m.mail.html).toContain('go=signIn');
  for (const s of ['Every board graded', 'It stays on Facebook.', POSTAL, '18 and over.', 'Unsubscribe', 'Choose your state and it comes first.']) expect(m.mail.text).toContain(s);
  expect(m.mail.text).not.toMatch(/\$|daily|every morning|where to play|overdue|likel|"\s*\{first/i);
  expect(m.mail.text.indexOf('If you see Free')).toBeGreaterThan(m.mail.text.indexOf('Open the app:'));
  for (const [a, b] of [['Zoë Q', 'Zoë'], ["D'Angelo X", "D'Angelo"], ['B.', null], ['', null], [null, null], ['x@y.com', null], ['The Shop', null], ['<b>', null]] as const) expect(firstName(a)).toBe(b);
  expect('refusal' in composeRoster('Ann', '2026-12-18', L, '')).toBe(true);
});
it('only the operator, with the code: the Admin key cannot start it', async () => {
  for (const h of [{ 'X-Admin-Key': ENV.ADMIN_OPS_KEY }, { Authorization: 'Bearer anon' }]) for (const action of ['roster_send', 'roster_test', 'roster_reset']) expect((await post({ action, expect: 5 }, h as any)).error).toBe('sign in first');
  expect(mails()).toEqual([]);
});
it('nothing goes out with the switch off, without a test first, or without a confirmed number', async () => {
  rpcs.switch_on = () => false; expect((await post({ action: 'roster_send', expect: 2 })).report[0]).toMatch(/switch is off/);
  rpcs.switch_on = () => true; rpcs.console_roster_mail = () => ({ tested: false }); expect((await post({ action: 'roster_send', expect: 2 })).report[0]).toMatch(/test first/);
  for (const expect_ of [undefined, 0, -1, 1.5, '2']) expect((await post({ action: 'roster_send', expect: expect_ })).error).toBe('expect');
  expect(mails()).toEqual([]); expect(did('roster_mail_claim')).toBe(0);
});
it('sends to those who stand at "go", one address an email, never more than confirmed', async () => {
  expect(await post({ action: 'roster_send', expect: 9 })).toMatchObject({ sent: 2, failed: 0, stopped: false });
  expect(mails().map(m => m.to)).toEqual([[{ email: 'ann@example.com' }], [{ email: 'bo@example.com' }]]);
  expect(mails()[0].textContent).toContain('Hi Ann,'); expect(mails()[1].textContent).toContain('Hi there,');
  for (const m of mails()) { expect(m.headers['List-Unsubscribe']).toMatch(/\?t=R\./); expect(m.htmlContent + m.textContent).not.toMatch(/(ann|bo)(@|%40)example/); }
  expect(logs.join(' ')).not.toMatch(/@example/);
  calls = []; expect((await post({ action: 'roster_send', expect: 1 })).sent).toBe(1);
});
it('a person who signed in or stopped since is passed over; the cap stops the run', async () => {
  rpcs.roster_mail_claim = a => (a.p_roster === 'a' ? 'no' : 'ok:9'); expect(await post({ action: 'roster_send', expect: 2 })).toMatchObject({ sent: 1 });
  calls = []; rpcs.roster_mail_claim = () => 'cap'; expect(await post({ action: 'roster_send', expect: 2 })).toMatchObject({ sent: 0, stopped: true }); expect(mails()).toEqual([]);
});
it('the test goes to the operator\'s own address only', async () => {
  expect(await post({ action: 'roster_test', email: 'x@else.example' })).toMatchObject({ sent: true }); expect(mails()[0].to).toEqual([{ email: 'operator@example.com' }]); expect(did('roster_mail_people')).toBe(0);
});
it('the links: their own signing, no address in them, a GET changes nothing', async () => {
  const t = await rosterToken(71, SECRET);
  expect(await readRosterToken(t, SECRET)).toBe(71); expect(await readLeadToken(t, SECRET)).toBeNull();
  const lead = await leadToken(71, SECRET); expect(await readRosterToken(lead, SECRET)).toBeNull(); expect(await readRosterToken('R.' + lead, SECRET)).toBeNull();
  const go = await link(`?t=${t}&go=signIn&src=email&m=R1`); expect(go.status).toBe(302);
  expect(go.headers.get('location')).toBe(`https://app.hitmasterzk.com/sign-in?src=email&m=R1&mode=signin#r=${t}`);
  expect((await link(`?t=${t}&go=proSheet`)).status).toBe(400);
  for (const q of ['', '&p=settings']) { const page = await (await link(`?t=${t}${q}`)).text(); expect(page).toContain('Your Pro subscription does not change.'); expect(page).not.toContain('Delete my address'); }
  expect(did('roster_mail_stop')).toBe(0);
  expect(await (await link(`?t=${t}`, { method: 'POST', body: 'List-Unsubscribe=One-Click' })).text()).toContain('You are unsubscribed.'); expect(did('roster_mail_stop')).toBe(1);
  expect((await link(`?t=${t.slice(0, -2)}xx`, { method: 'POST' })).status).toBe(400); expect(rosterPage('unsubscribed', t)).not.toContain('value="delete"');
});
it('the address is given only to the app\'s own sign-in page, by POST', async () => {
  const t = await rosterToken(71, SECRET), app = { origin: 'https://app.hitmasterzk.com' };
  const ok = await link(`?t=${t}&p=address`, { method: 'POST', headers: app }); expect(await ok.json()).toEqual({ email: 'ann@example.com' }); expect(ok.headers.get('access-control-allow-origin')).toBe(app.origin);
  for (const [q, init] of [[`?t=${t}&p=address`, { headers: app }], [`?t=${t}&p=address`, { method: 'POST', headers: { origin: 'https://else.example' } }], ['?t=R.1.bad&p=address', { method: 'POST', headers: app }]] as const) { const r = await link(q, init as RequestInit); expect(await r.json()).toEqual({ email: null }); expect(r.headers.get('access-control-allow-origin')).not.toBe('https://else.example'); }
  expect(logs.join(' ')).not.toMatch(/@example/);
});
it('the sign-in page takes the token off its address first and never replaces what was typed', () => {
  const s = readFileSync('app/sign-in.tsx', 'utf8'); expect(s).toContain('setEmail(now => now || a)'); expect(s).toContain('WEB_MEMBER ? takeRosterToken() : null');
  const f = readFileSync('lib/rosterFill.ts', 'utf8'); expect(f).not.toContain('location.hash');
  // The early script, before the router: the token leaves the address, the query stays.
  expect(readFileSync('scripts/member-first-view.ts', 'utf8')).toContain("if(p==='/sign-in'&&l.hash.indexOf('#r=')===0){window.__hmf=l.hash;history.replaceState(null,'',l.pathname+l.search)}");
});
