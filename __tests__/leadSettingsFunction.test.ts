/** MAIL-2: the email-settings page, the click note and the test link, run here with a pretend database. Nothing leaves the test. */
import { leadToken } from '../supabase/functions/_shared/leadLink';

const SECRET = 's'.repeat(40);
const ENV: Record<string, string> = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'service', LEAD_LINK_SECRET: SECRET };
let handler: (req: Request) => Promise<Response>;
let rpcs: { fn: string; args: Record<string, unknown> }[] = [];
let setting = 'daily';
const BASE = 'https://proj.supabase.co/functions/v1/lead-unsubscribe';

beforeAll(() => {
  (globalThis as unknown as { Deno: unknown }).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: typeof handler) => { handler = h; } };
  (globalThis as unknown as { fetch: unknown }).fetch = async (url: string, init: RequestInit = {}) => {
    const fn = /\/rest\/v1\/rpc\/([a-z_]+)$/.exec(url)![1]; const args = JSON.parse(String(init.body));
    rpcs.push({ fn, args });
    if (fn === 'web_lead_cadence') setting = args.p_cadence;
    return new Response(JSON.stringify(fn === 'web_lead_setting' ? setting : 'done'), { status: 200 });
  };
  require('../supabase/functions/lead-unsubscribe/index.ts');   // eslint-disable-line @typescript-eslint/no-require-imports
});
beforeEach(() => { rpcs = []; setting = 'daily'; });
const get = (q: string) => handler(new Request(`${BASE}?${q}`, { redirect: 'manual' }));
const post = (q: string, body: string) => handler(new Request(`${BASE}?${q}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body }));

it('the settings page: a GET shows the three choices and the current one, and changes nothing', async () => {
  const t = await leadToken(42, SECRET);
  const res = await get(`t=${t}&p=settings`); const html = await res.text();
  expect(res.status).toBe(200); expect(html).toContain('Now: every day.');
  for (const w of ['Every day', 'Sundays only', 'Stop all email']) expect(html).toContain(w);
  expect(rpcs).toEqual([{ fn: 'web_lead_setting', args: { p_id: 42 } }]);
  expect(res.headers.get('Content-Security-Policy')).toContain("form-action 'self'");
});
it('a POST sets daily, weekly or stop for the row the link names, and for no other word', async () => {
  const t = await leadToken(42, SECRET);
  for (const s of ['weekly', 'stop', 'daily']) {
    rpcs = [];
    const res = await post(`t=${t}&p=settings`, `setting=${s}`);
    expect(res.status).toBe(200); expect(rpcs).toEqual([{ fn: 'web_lead_cadence', args: { p_id: 42, p_cadence: s } }]);
  }
  expect(await (await post(`t=${t}&p=settings`, 'setting=stop')).text()).toContain('No more email will be sent to this address.');
  rpcs = [];
  expect((await post(`t=${t}&p=settings`, 'setting=hourly')).status).toBe(400); expect(rpcs).toEqual([]);
});
it('a forged or missing link gets the same answer and touches nothing', async () => {
  for (const q of ['p=settings', 't=42.forged&p=settings', `t=${(await leadToken(42, 'x'.repeat(40)))}&p=settings`, 't=16.' + 'a'.repeat(43) + '&go=signIn']) expect((await get(q)).status).toBe(400);
  expect(rpcs).toEqual([]);
});
it('a click: the day is noted, then on to the named door and nowhere else', async () => {
  const t = await leadToken(42, SECRET);
  const res = await get(`t=${t}&go=signIn&src=email&m=L1`);
  expect(res.status).toBe(302); expect(res.headers.get('Location')).toBe('https://app.hitmasterzk.com/sign-in?src=email&m=L1');
  expect(rpcs).toEqual([{ fn: 'web_lead_clicked', args: { p_id: 42 } }]);
  rpcs = [];
  for (const door of ['https%3A%2F%2Fevil.example', 'nowhere', '__proto__']) expect((await get(`t=${t}&go=${door}`)).status).toBe(400);
  expect((await post(`t=${t}&go=signIn`, '')).status).toBe(400);
  expect(rpcs).toEqual([]);
});
it('a test email\'s links: the doors open, the settings and unsubscribe links say it was a test, and the database is never touched', async () => {
  expect((await get('t=test&go=app&m=F1')).headers.get('location')).toBe('https://app.hitmasterzk.com/home?src=email&m=F1');
  for (const res of [await get('t=test'), await get('t=test&p=settings'), await post('t=test', 'List-Unsubscribe=One-Click'), await post('t=test&p=settings', 'setting=stop')]) {
    expect(res.status).toBe(200); expect(await res.text()).toContain('This was a test email.');
  }
  expect(rpcs).toEqual([]);
});
it('the mail app\'s own one-click button still unsubscribes (unchanged)', async () => {
  const t = await leadToken(42, SECRET);
  expect((await post(`t=${t}`, 'List-Unsubscribe=One-Click')).status).toBe(200);
  expect(rpcs).toEqual([{ fn: 'web_lead_unsubscribe', args: { p_id: 42 } }]);
  rpcs = []; expect((await get(`t=${t}`)).status).toBe(200); expect(rpcs).toEqual([]);
});
