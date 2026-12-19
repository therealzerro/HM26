// OPS-ALERTS-1: emails to the operator. The database's rules (once each, the burst, the 30 a day, member mail first) are checked in scripts/ops_alerts/checks.sql.
import { readFileSync } from 'fs';
import { join } from 'path';
import { ALERT_KINDS, alertBody, composeAlert, sampleAlert, type AlertItem } from '../lib/opsAlerts';
import { ALERT_TIMES } from '../constants/openTimes';
import { COPY as C } from '../console/copy';

const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');
const NOW = '2026-12-19T14:31:00Z', O = { console: 'https://desk.example' };
const item = (x: Partial<AlertItem> = {}): AlertItem => ({ at: NOW, email: 'jane.doe@example.com', states: ['GA'], code: 'afw1219', ...x });

describe('OPS-ALERTS-1, the words', () => {
  it('the order\'s own example, to the letter', () => expect(composeAlert('member', [item({ pro: false })], null, O)!.subject).toBe('HitMaster · New member · GA · from afw1219'));
  it.each(ALERT_KINDS)('%s: a subject with no address, name or note; the console link; the kind named in the console', kind => {
    const s = sampleAlert(kind, NOW), m = composeAlert(kind, s.items.map(i => ({ ...i, email: i.email && 'jane.doe@example.com' })), s.digest, O)!;
    expect(m.subject).not.toMatch(/@|jane|doe|friend/i); expect(m.subject).toMatch(/^HitMaster · /); expect(m.subject.length).toBeLessThan(80);
    expect(m.text).toContain('Open in the console:\nhttps://desk.example'); expect(m.html).toContain('href="https://desk.example"');
    expect(m.text + m.html).not.toMatch(/undefined|NaN|Invalid Date|\[object/); expect(C.alerts.kind[kind]).toBeTruthy();
    expect(composeAlert(kind, s.items, s.digest, { ...O, test: true })!.subject).toContain('Test · ');
  });
  it('the address is in the body of a member alert and nowhere in the digest', () => {
    expect(composeAlert('member', [item()], null, O)!.text).toContain('jane.doe@example.com');
    const s = sampleAlert('digest', NOW), m = composeAlert('digest', s.items, s.digest, O)!; expect((m.text + m.html).replace(/@media/g, '')).not.toContain('@');
    expect(m.subject).toBe('HitMaster · Saturday, Dec 19 · 4 new members, 1 new Pro'); expect(m.text).toContain('Pro: 20 (3 paying, 2 given by you, 15 on a free week or month)'); expect(m.text).toContain('Flash sale spots left: 2 of 5');
  });
  it('a burst is one email with every one inside', () => {
    const m = composeAlert('member', Array.from({ length: 6 }, (_, i) => item({ at: new Date(Date.parse(NOW) + i * 6 * 60_000).toISOString(), email: `m${i}@example.com` })), null, O)!;
    expect(m.subject).toBe('HitMaster · 6 new members in 30 min, details inside'); for (let i = 0; i < 6; i++) expect(m.text).toContain(`m${i}@example.com`);
  });
  it('nothing odd can get into a subject, and nothing is built without the console address', () => {
    expect(composeAlert('member', [item({ code: 'a@b.com', states: ['jane@x.com'] })], null, O)!.subject).toBe('HitMaster · New member');
    expect(composeAlert('member', [item()], null, { console: '' })).toBeNull(); expect(composeAlert('digest', [], null, O)).toBeNull();
    expect(composeAlert('gift', [item({ note: '<b>x</b>', given: 7 })], null, O)!.html).toContain('&lt;b&gt;');
  });
  it('a new paying Pro says the path and the flash sale; a return says so', () => {
    const p = { source: 'facebook', how: 'roster match at sign-in', joined_days: [{ day: '2026-12-18', price: null, n: 3 }] };
    expect(composeAlert('pro', [item(p)], null, O)!.subject).toBe('HitMaster · New paying Pro · Facebook · flash sale 3 of 5'); expect(composeAlert('pro', [item({ ...p, back: true })], null, O)!.subject).toContain('Pro is back');
  });
  it('paying means paying: no trial, gift, invite or hand-given days', () => expect(readFileSync(join(__dirname, '../supabase/migrations/2026_12_19_ops_alerts.sql'), 'utf8')).toContain("p_source IN ('facebook', 'pass', 'iap', 'crypto')"));
  it('goes to one address, as an alert', () => expect(alertBody(composeAlert('lead', [item()], null, O)!, 'owner@example.com', 'lead')).toMatchObject({ to: [{ email: 'owner@example.com' }], tags: ['ops-lead'] }));
});
describe('OPS-ALERTS-1, the send', () => {
  const list = read('supabase/functions/list-mail/index.ts'), part = list.slice(list.indexOf('async function sendAlerts'), list.indexOf('interface Teaser {')), test = list.slice(list.indexOf("if (body?.action === 'alert_test')"), list.indexOf('// ── GIFT-PRO-1 ──'));
  it('no address, subject or answer of the database is logged', () => { for (const l of (part + test).match(/console\.\w+\([^\n]*/g) ?? []) expect(l).not.toMatch(/\.to\b|subject|items|digest|email/); expect((part + test).match(/console\.log/g)).toHaveLength(2); });
  it('the test needs the console session, and no address is read from the call', () => { expect(test).toContain('if (!operator) return json(401'); expect(test).not.toMatch(/body\.(email|to|address)/); });
  it('one scheduled job, for alerts alone, at the times of the one clock file', () => {
    const sql = read('supabase/migrations/2026_12_19_ops_alerts.sql'); expect(sql.match(/cron\.schedule\(/g)).toHaveLength(1); expect(sql).toContain("cron.schedule('ops-alerts', '*/10 * * * *', 'SELECT public.ops_alerts_cron()')");
    const job = /FUNCTION public\.ops_alerts_cron[\s\S]*?END \$f\$;/.exec(sql)![0]; expect(job.match(/net\.http_\w+/g)).toEqual(['net.http_get']); expect(job).toContain('/functions/v1/site-board?wake=1'); expect(sql).not.toMatch(/compute-slate|reel-run|rebuild-/);
    for (const [k, t] of Object.entries(ALERT_TIMES)) expect(sql).toContain(`WHEN '${k}' THEN time '${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}'`); expect(read('constants/openTimes.ts')).toBe(read('supabase/functions/_shared/openTimes.ts'));
  });
  it('the console address is not written down', () => {
    for (const f of ['lib/opsAlerts.ts', 'supabase/functions/list-mail/index.ts', 'supabase/functions/_shared/mailWake.ts']) expect(read(f)).not.toMatch(/pages\.dev/);
  });
  it('every page call, run end and workflow step asks', () => { for (const f of ['site-board', 'reel-gate', 'console-pro']) expect(read(`supabase/functions/${f}/index.ts`)).toMatch(/afterAnswer\(wakeAlerts\(/); });
  it('the database and the words know the same kinds', () => { const sql = read('supabase/migrations/2026_12_19_ops_alerts.sql'); for (const k of ALERT_KINDS) expect(sql).toMatch(new RegExp(`\\('${k}', \\d+, (true|false)\\)`)); });
});

// The function itself, with a pretend network: nothing leaves the test.
describe('OPS-ALERTS-1, list-mail run here', () => {
  const ENV: Record<string, string> = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service', LIST_MAIL_KEY: 'k', CONSOLE_ORIGIN: 'https://desk.example' };
  let handler: (r: Request) => Promise<Response>, sent: any[] = [], done: any[] = [], queue: unknown[] = [], provider: () => Response | Promise<Response>, logs: string[] = [], work: Promise<unknown>[] = [];
  const answer = (status: number, b: unknown) => new Response(JSON.stringify(b), { status });
  const T = '11111111-2222-4333-8444-555555555555', link = async () => { const r = await handler(new Request('https://proj.supabase.co/x', { method: 'POST', body: JSON.stringify({ action: 'alert_link', ticket: T }) })); await Promise.all(work); return r; };
  const mail = (id: number) => ({ do: 'send', id, to: 'owner@example.com', kind: 'member', items: [item()] });
  beforeAll(() => {
    (globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: typeof handler) => { handler = h; } }; (globalThis as any).EdgeRuntime = { waitUntil: (p: Promise<unknown>) => { work.push(p); } };
    (globalThis as any).fetch = async (url: string, init: RequestInit) => {
      const b = JSON.parse(String(init.body)); if (url.endsWith('/ops_alerts_next')) return answer(200, queue.shift() ?? { do: 'stop' }); if (url.endsWith('/ops_alerts_done')) { done.push(b); return answer(200, null); }
      if (url === 'https://api.brevo.com/v3/smtp/email') { sent.push(b); return provider(); } throw new Error('unexpected ' + url);
    };
    for (const k of ['log', 'error', 'warn'] as const) jest.spyOn(console, k).mockImplementation((...a) => { logs.push(a.join(' ')); });
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('../supabase/functions/list-mail/index.ts');
  });
  afterAll(() => { delete (globalThis as any).EdgeRuntime; jest.restoreAllMocks(); });
  beforeEach(() => { sent = []; done = []; logs = []; work = []; provider = () => answer(201, { messageId: '<1@relay>' }); });
  it('sends what the database hands over, one by one, and logs no address', async () => {
    queue = [mail(1), mail(2)]; expect((await link()).status).toBe(202); expect(sent).toHaveLength(2); expect(done.map(d => [d.p_mail, d.p_ok])).toEqual([[1, true], [2, true]]);
    expect(sent[0].to).toEqual([{ email: 'owner@example.com' }]); expect(sent[0].textContent).toContain('https://desk.example'); expect(logs.join()).not.toMatch(/@|GA|afw/);
  });
  it('a refusal may be tried once more; no answer at all never is', async () => {
    queue = [mail(1)]; provider = () => answer(500, { code: 'x' }); await link(); expect(done[0]).toMatchObject({ p_ok: false, p_again: true });
    queue = [mail(2)]; provider = () => { throw new Error('gone'); }; await link(); expect(done[1]).toMatchObject({ p_ok: false, p_again: false });
  });
  it('a bad ticket is refused, and his test needs the sign-in', async () => {
    const ask = (b: unknown) => handler(new Request('https://proj.supabase.co/x', { method: 'POST', body: JSON.stringify(b) }));
    expect((await ask({ action: 'alert_link', ticket: 'x' })).status).toBe(400); expect((await ask({ action: 'alert_test', kind: 'member' })).status).toBe(401); expect(sent).toHaveLength(0);
  });
});
describe('ALERTS-PREVIEW-1: what the inbox shows beside the subject', () => {
  const made = (k: (typeof ALERT_KINDS)[number], n = 1, test = false) => { const s = sampleAlert(k, '2026-12-19T15:37:00Z'); return composeAlert(k, Array.from({ length: n }, () => s.items[0]), s.digest, { console: 'https://c.example', test })!; };
  it.each(ALERT_KINDS.flatMap(k => [[k, 1, false], [k, 1, true], [k, 3, false]] as const))('%s (%s, test %s): the set line first in both parts, no link, picture, address or bracket near it', (k, n, test) => {
    const m = made(k, n, test), body = m.html.slice(m.html.indexOf('<body'));
    expect(m.text.startsWith(m.preheader + '\n')).toBe(true); expect(m.text.slice(0, 90)).toMatch(/^[A-Za-z0-9]/); expect(m.text.slice(0, 200)).not.toMatch(/https?:|\[|<img/i); expect(m.preheader).not.toMatch(/@|sample\.member|for a friend|undefined|null/); expect(m.preheader.length).toBeLessThanOrEqual(90);
    const first = /^<body[^>]*><div style="(display:none;[^"]*)">([^<]+)<\/div><div aria-hidden="true" style="display:none;[^"]*">((?:&#847;&zwnj;&nbsp;){100,})<\/div>/.exec(body)!; expect(first[2].replace(/&amp;/g, '&').replace(/&quot;/g, '"')).toBe(m.preheader); expect(m.html).not.toMatch(/<img/);
  });
  it('word for word', () => { expect(made('member').preheader).toBe('GA · Free · from afw1219 · 10:37 AM'); expect(made('digest').preheader).toBe('4 new · 1 Pro · 0 ended · mail 16/300'); });
});
