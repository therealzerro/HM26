/**
 * ROSTER-MAIL-1 (Ledger 12/18 12:58 PM ET): the email to Facebook Pro subscribers who have not signed in. The two server functions run here
 * with a pretend network: nothing leaves the test. The database's own rules are checked by scripts/mail2/check.sh.
 */
import { readFileSync } from 'fs';
import { composePress, firstName } from '../lib/listMail';
import { leadToken, readLeadToken, readRosterToken, rosterPage, rosterToken } from '../supabase/functions/_shared/leadLink';

const OPERATOR = '00000000-0000-0000-0000-000000000001', SECRET = 's'.repeat(40), POSTAL = '100 Sample Street, Sample City, ST 00000';
const ENV: Record<string, string> = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service', ADMIN_OPS_KEY: 'k'.repeat(24), LEAD_LINK_SECRET: SECRET, LIST_MAIL_KEY: 'provider-key-value', LIST_POSTAL_ADDRESS: POSTAL };
const now = Math.floor(Date.now() / 1000), b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const SESSION = `${b64({ alg: 'x' })}.${b64({ sub: OPERATOR, aal: 'aal2', amr: [{ method: 'totp', timestamp: now - 60 }, { method: 'otp', timestamp: now - 600 }] })}.sig`;
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
type H = (req: Request) => Promise<Response>;
const handlers: H[] = []; let calls: { url: string; init: RequestInit }[] = []; let rpcs: Record<string, (a: Record<string, unknown>) => unknown>; let logs: string[] = [];
const people = [{ week: false, who: 'a', email: 'ann@example.com', name: 'ann Lee', stand: 'go' }, { week: false, who: 'b', email: 'bo@example.com', name: 'B.', stand: 'go' }, { week: false, who: 'c', email: 'cy@example.com', name: 'Cy', stand: 'wait' }];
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
  rpcs = { console_list_mail: () => ({ cap: 200 }), console_list_mail_self: () => 'operator@example.com', switch_on: () => true, pro_week_window: () => ({ open: true }), console_press_mail: () => ({ R1: { tested: true }, R2: { tested: true } }),
    press_mail_people: () => people, press_mail_claim: () => 'ok:' + ++n, list_mail_claim: () => 'ok:55', list_mail_done: () => null, press_mail_address: () => 'ann@example.com', press_mail_stop: () => 'done', console_press_mail_reset: () => null };
});
const post = (body: unknown, headers: Record<string, string> = { Authorization: 'Bearer ' + SESSION }) => handlers[0](new Request('https://proj.supabase.co/functions/v1/list-mail', { method: 'POST', headers, body: JSON.stringify(body) })).then(r => r.json());
const link = (q: string, init: RequestInit = {}) => handlers[1](new Request('https://proj.supabase.co/functions/v1/lead-unsubscribe' + q, init));
const mails = () => calls.filter(c => c.url.includes('brevo')).map(c => JSON.parse(String(c.init.body)));
const did = (fn: string) => calls.filter(c => c.url.endsWith('/rpc/' + fn)).length;

it('the email: the name or "Hi there,", the whole foot, no price, and the steps under the button', () => {
  const L = { unsubscribe: 'https://x.example/u?t=R.1', settings: 'https://x.example/u?t=R.1&p=settings', go: (d: string) => 'https://x.example/u?t=R.1&go=' + d };
  const m = composePress('R1', { name: 'ann Lee', week: false }, '2026-12-18', L, POSTAL); if (!('mail' in m)) throw new Error(m.refusal);
  expect(m.mail.subject).toBe('Your HitMaster Pro now works in the app'); expect(m.mail.text).toContain('Hi Ann,'); expect(m.mail.html).toContain('go=signIn');
  for (const s of ['Every board graded', 'It stays on Facebook.', POSTAL, '18 and over.', 'Unsubscribe', 'Choose yours and it comes first', 'When boards show up. In the Facebook group: When it is posted. In the app with your Pro: The moment it is stored.']) expect(m.mail.text).toContain(s);
  expect(m.mail.text).not.toMatch(/\$|daily|every morning|where to play|overdue|likel|"\s*\{first/i);
  expect(m.mail.text.indexOf('If you see Free')).toBeGreaterThan(m.mail.text.lastIndexOf('Open my Pro:')); expect(m.mail.text.split('Open my Pro:')).toHaveLength(3);
  for (const [a, b] of [['Zoë Q', 'Zoë'], ["D'Angelo X", "D'Angelo"], ['B.', null], ['', null], [null, null], ['x@y.com', null], ['The Shop', null], ['<b>', null]] as const) expect(firstName(a)).toBe(b);
  expect('refusal' in composePress('R1', { name: 'Ann', week: false }, '2026-12-18', L, '')).toBe(true);
  for (const id of ['R1', 'R2'] as const) { const x = composePress(id, { name: null, week: true }, '2026-12-18', L, POSTAL); if (!('mail' in x)) throw new Error(x.refusal); expect(x.mail.html).not.toMatch(/Free group|Pro room/); expect(x.mail.html.match(/class="btn"/g)).toHaveLength(2); expect(x.mail.html).toContain('.ink a.btn{color:#15132E !important}'); }
});
it('only the operator, with the code: the Admin key cannot start it', async () => {
  for (const h of [{ 'X-Admin-Key': ENV.ADMIN_OPS_KEY }, { Authorization: 'Bearer anon' }]) for (const action of ['press_send', 'press_test', 'press_reset']) expect((await post({ kind: 'R1', action, expect: 5 }, h as any)).error).toBe('sign in first');
  expect(mails()).toEqual([]);
});
it('nothing goes out with the switch off, without a test first, or without a confirmed number', async () => {
  rpcs.switch_on = () => false; expect((await post({ kind: 'R1', action: 'press_send', expect: 2 })).report[0]).toMatch(/switch is off/);
  rpcs.switch_on = () => true; rpcs.console_press_mail = () => ({ R1: { tested: false }, R2: { tested: true } }); expect((await post({ kind: 'R1', action: 'press_send', expect: 2 })).report[0]).toMatch(/test first/);
  for (const expect_ of [undefined, 0, -1, 1.5, '2']) expect((await post({ kind: 'R1', action: 'press_send', expect: expect_ })).error).toBe('expect');
  expect(mails()).toEqual([]); expect(did('press_mail_claim')).toBe(0);
});
it('sends to those who stand at "go", one address an email, never more than confirmed', async () => {
  expect(await post({ kind: 'R1', action: 'press_send', expect: 9 })).toMatchObject({ sent: 2, failed: 0, stopped: false });
  expect(mails().map(m => m.to)).toEqual([[{ email: 'ann@example.com' }], [{ email: 'bo@example.com' }]]);
  expect(mails()[0].textContent).toContain('Hi Ann,'); expect(mails()[1].textContent).toContain('Hi there,');
  for (const m of mails()) { expect(m.headers['List-Unsubscribe']).toMatch(/\?t=R\./); expect(m.htmlContent + m.textContent).not.toMatch(/(ann|bo)(@|%40)example/); }
  expect(logs.join(' ')).not.toMatch(/@example/);
  calls = []; expect((await post({ kind: 'R1', action: 'press_send', expect: 1 })).sent).toBe(1);
});
it('a person who signed in or stopped since is passed over; the cap stops the run', async () => {
  rpcs.press_mail_claim = a => (a.p_who === 'a' ? 'no' : 'ok:9'); expect(await post({ kind: 'R1', action: 'press_send', expect: 2 })).toMatchObject({ sent: 1 });
  calls = []; rpcs.press_mail_claim = () => 'cap'; expect(await post({ kind: 'R1', action: 'press_send', expect: 2 })).toMatchObject({ sent: 0, stopped: true }); expect(mails()).toEqual([]);
});
it('the test goes to the operator\'s own address only', async () => {
  expect(await post({ kind: 'R1', action: 'press_test', email: 'x@else.example' })).toMatchObject({ sent: true }); expect(mails()[0].to).toEqual([{ email: 'operator@example.com' }]); expect(did('press_mail_people')).toBe(0);
});
it('the links: their own signing, no address in them, a GET changes nothing', async () => {
  const t = await rosterToken(71, SECRET);
  expect(await readRosterToken(t, SECRET)).toBe(71); expect(await readLeadToken(t, SECRET)).toBeNull();
  const lead = await leadToken(71, SECRET); expect(await readRosterToken(lead, SECRET)).toBeNull(); expect(await readRosterToken('R.' + lead, SECRET)).toBeNull();
  const go = await link(`?t=${t}&go=signIn&src=email&m=R1`); expect(go.status).toBe(302);
  expect(go.headers.get('location')).toBe(`https://app.hitmasterzk.com/sign-in?src=email&m=R1&mode=signin#r=${t}`);
  expect((await link(`?t=${t}&go=proSheet`)).status).toBe(400);
  for (const q of ['', '&p=settings']) { const page = await (await link(`?t=${t}${q}`)).text(); expect(page).toContain('Your Pro subscription does not change.'); expect(page).not.toContain('Delete my address'); }
  expect(did('press_mail_stop')).toBe(0);
  expect(await (await link(`?t=${t}`, { method: 'POST', body: 'List-Unsubscribe=One-Click' })).text()).toContain('You are unsubscribed.'); expect(did('press_mail_stop')).toBe(1);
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
  expect(readFileSync('scripts/member-first-view.ts', 'utf8')).toContain("if(p==='/sign-in'&&(l.hash||'').indexOf('#r=')===0){window.__hmf=l.hash;history.replaceState(null,'',l.pathname+l.search)}");
});
it('R2: no name, the free-week line only for a person who can still start it, its own words on the stop page', async () => {
  const L = { unsubscribe: 'https://x.example/u?t=R.1', settings: 'https://x.example/u?t=R.1&p=settings', go: (d: string) => 'https://x.example/u?t=R.1&go=' + d };
  const text = (week: boolean) => { const m = composePress('R2', { name: 'Ann', week }, '2026-12-18', L, POSTAL); if (!('mail' in m)) throw new Error(m.refusal); return m.mail.subject + '\n' + m.mail.text; };
  expect(text(true)).toContain('Then start 7 days of Pro free: Midday and Evening before the draws, all 18 signals. No card. Ends by itself.'); expect(text(false)).not.toMatch(/Pro free|No card/);
  for (const s of ['Finish signing in to HitMaster', 'Your board is waiting', "didn't get used", 'Send my sign-in link:', 'Check Promotions or Spam', 'Unsubscribe', '18 and over.', POSTAL]) expect(text(false)).toContain(s);
  expect(text(true)).not.toMatch(/§|\$|Ann/); expect('refusal' in composePress('L1', { name: null, week: false }, '2026-12-18', L, POSTAL)).toBe(true);
  rpcs.press_mail_people = a => (a.p_mail === 'R2' ? [{ who: 'u', email: 'late@example.com', name: null, stand: 'go', week: true }, { who: 'v', email: 'used@example.com', name: null, stand: 'go', week: false }] : []);
  expect(await post({ action: 'press_send', kind: 'R2', expect: 5 })).toMatchObject({ sent: 2 });
  expect(mails().map(m => /Pro free/.test(m.textContent))).toEqual([true, false]); expect(mails()[0].subject).toBe('Finish signing in to HitMaster');
  for (const kind of [undefined, 'L1', 'R3']) expect((await post({ action: 'press_send', kind, expect: 5 })).error).toBe('kind');
  const t = await rosterToken(71, SECRET); expect(await (await link(`?t=${t}&m=R2`)).text()).toContain('You can still sign in any time.');
  expect((await link(`?t=${t}&go=signIn&m=R2`)).headers.get('location')).toContain('m=R2&mode=signin#r=');
});
