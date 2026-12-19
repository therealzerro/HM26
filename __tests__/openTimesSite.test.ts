/** OPEN-TIMES-1 part B (Ledger 12/19 5:25 AM): the public site and the join card. Nothing of a closed board is in any built file; each board opens on its minute with no publish. */
process.env.SITE_TURNSTILE_SITE_KEY = process.env.JOIN_TURNSTILE_SITE_KEY = process.env.JOIN_LOGIN_TURNSTILE_SITE_KEY = 'sample000000000000000000';
import { readFileSync, writeFileSync } from 'fs';
import vm from 'vm';
import { buildSite } from '../site/build';
import { buildJoin } from '../join/build';
import { OPEN_JS } from '../site/openBoard';
import { onRequestGet } from '../join/functions/board';
import { FREE_TIME, PRO_TIME } from '../constants/openTimes';
import { EXACT, PRO_SIX, TODAY, recordSampleFile } from '../scripts/record-sample';

const ms = (hhmm: string) => Date.parse(`${TODAY}T${hhmm}:00-05:00`);
type Row = { slate_date: string; scope: string; rank: number; posted_order: string; energy: number; board_set_at?: string };
type Find = { slate_date: string; scope: string; rank: number; posted_order: string; jurisdiction: string; session: string; match_type: string };
type Raw = { boards: Row[]; matches: Find[] };
const file = recordSampleFile({ best: true }), raw = JSON.parse(readFileSync(file, 'utf8')) as Raw;
for (const scope of ['midday', 'evening']) PRO_SIX.evening.forEach((n, i) => raw.boards.push({ slate_date: TODAY, scope, rank: i + 1, posted_order: n, energy: 90, board_set_at: `${TODAY}T12:31:00+00:00` }));
writeFileSync(file, JSON.stringify(raw));
/** The same file with every number of the given boards changed. If one of them reached a page, the two builds would differ. */
const changed = (...boards: string[]) => {
  const f = recordSampleFile({ best: true }), hit = (x: { slate_date: string; scope: string }) => boards.includes(`${x.scope}:${x.slate_date}`);
  const turn = (n: string) => [...n].map(c => String((+c + 3) % 10)).join('');
  writeFileSync(f, JSON.stringify({ ...raw, boards: raw.boards.map(b => (hit(b) ? { ...b, posted_order: turn(b.posted_order) } : b)), matches: raw.matches.map(m => (hit(m) ? { ...m, posted_order: turn(m.posted_order) } : m)) })); return f;
};
const build = (hhmm: string, f = file) => buildSite({ now: new Date(ms(hhmm)), fixtures: f, index: true });
const differ = (a: ReturnType<typeof build>, b: ReturnType<typeof build>) => Object.keys(a.files).filter(k => a.files[k] !== b.files[k]);
const shut = build('09:29'), open = build('09:31');

describe('no digit of a closed board is in any built file (the same build with those numbers changed is the same, byte for byte)', () => {
  const closed = [`allday:${TODAY}`, `midday:${TODAY}`, `evening:${TODAY}`, `evening:${EXACT}`];
  it('9:29 AM: today\'s three boards and yesterday\'s Evening', () => { expect(shut.findings).toEqual([]); expect(Object.keys(shut.files).length).toBeGreaterThan(1000); expect(differ(shut, build('09:29', changed(...closed)))).toEqual([]); });
  it('9:31 AM: today\'s All-Day first number and yesterday\'s Evening are in; today\'s Midday and Evening are not', () => {
    expect(open.findings).toEqual([]); const d = differ(open, build('09:31', changed(...closed))); for (const f of ['index.html', 'today/index.html', 'proof.json']) expect(d).toContain(f);
    expect(differ(open, build('09:31', changed(`midday:${TODAY}`, `evening:${TODAY}`)))).toEqual([]);
    const six = raw.boards.filter(b => b.slate_date === TODAY && b.scope === 'allday').map(b => b.posted_order), card = open.files['index.html'].split('data-tiles ')[1].split('data-stamp')[0];
    expect(card).toContain(`<b>${six[0]}</b>`); for (const n of six.slice(1)) expect(card).not.toContain(`<b>${n}</b>`);
  });
  it('4:59 PM and 5:01 PM: today\'s Midday board', () => { expect(differ(build('16:59'), build('16:59', changed(`midday:${TODAY}`, `evening:${TODAY}`)))).toEqual([]); expect(differ(build('17:01'), build('17:01', changed(`evening:${TODAY}`)))).toEqual([]); });
});

describe('a page built before the time opens on its minute, with no publish', () => {
  const j = JSON.parse(shut.files['proof.json']), fresh = JSON.parse(open.files['proof.json']);
  const board = { date: EXACT, scope: 'evening', rows: raw.boards.filter(b => b.slate_date === EXACT && b.scope === 'evening').map(b => ({ rank: b.rank, n: b.posted_order, e: b.energy })),
    finds: raw.matches.filter(m => m.slate_date === EXACT && m.scope === 'evening').map(m => [m.rank, m.jurisdiction, m.session, m.match_type]) };
  const run = async (now: number, reply: unknown) => {
    const asked: string[] = []; const ctx = vm.createContext({ Date: Object.assign(function () {}, { now: () => now }), fetch: async (u: string) => { asked.push(u); return { ok: !!reply, json: async () => reply }; }, Promise, Object, Math });
    vm.runInContext(OPEN_JS, ctx); const got = await new Promise<Record<string, unknown>>(r => { (ctx as { hmOpen: (j: unknown, u: string, f: (x: never) => void) => void }).hmOpen(j, '/board', x => r(x)); }); return { got: JSON.parse(JSON.stringify(got)), asked };
  };
  it('the file says when, and hints at no state: every stream is in its word list', () => { expect(new Date(j.o).toISOString()).toBe(new Date(ms('09:30')).toISOString()); expect(Object.keys(j.L).length).toBeGreaterThan(35); expect(fresh.L).toBeUndefined(); });
  it('one minute before: it does not even ask; one minute after: exactly what a fresh build says', async () => {
    const a = await run(ms('09:29'), board); expect([a.asked, a.got.c]).toEqual([[], 1]);
    const b = await run(ms('09:31'), board); expect(b.asked).toEqual(['/board?best=evening']); expect(b.got).toEqual(fresh);
  });
  it('no answer, another day, or a broken number: the covers stay', async () => { for (const bad of [null, { ...board, date: TODAY }, { ...board, rows: board.rows.slice(1) }, { ...board, rows: board.rows.map(r => ({ ...r, n: '<b>' })) }]) expect((await run(ms('09:31'), bad)).got.c).toBe(1); });
  it('home carries the minute and the reader only while the board is closed; the join page asks its own host', () => {
    expect(shut.files['index.html']).toContain(`data-bo="${ms('09:30')}"`); expect(open.files['index.html']).not.toContain('data-bo='); expect(shut.files['index.html']).toContain(`data-rel="${ms('09:30')}"`); expect(shut.files['index.html']).toContain(`data-day="${TODAY}"`);
    const J = buildJoin({}); expect(J.findings).toEqual([]); expect(J.files['index.html']).toContain("hmOpen(j,'/board',draw)");
  });
});

describe("the join host's /board", () => {
  const real = globalThis.fetch; afterEach(() => { globalThis.fetch = real; });
  const ask = (q: string, env = { LEAD_ENDPOINT: 'https://fn.local/functions/v1/web-lead' }) => onRequestGet({ request: new Request(`https://join.local/board${q}`), env });
  it('passes on the one question and nothing else', async () => {
    const seen: unknown[][] = []; globalThis.fetch = (async (...a: unknown[]) => { seen.push(a); return new Response('{"date":"x"}', { status: 200 }); }) as never;
    const r = await ask('?best=evening'); expect([r.status, r.headers.get('cache-control')]).toEqual([200, 'public, max-age=300']); expect(seen).toEqual([['https://fn.local/functions/v1/site-board?best=evening']]);
    for (const q of ['', '?best=allday', '?best=x', '?mark=1']) expect((await ask(q)).status).toBe(404); expect((await ask('?best=evening', {} as never)).status).toBe(404); expect(seen).toHaveLength(1);
    globalThis.fetch = (async () => new Response('{"error":"none"}', { status: 404 })) as never; expect([(await ask('?best=evening')).status]).toEqual([404]);
  });
});

it("Pro's value line, word for word, on the home page and /pro/", () => { for (const f of ['index.html', 'pro/index.html']) expect(open.files[f]).toContain(`Pro: all three boards at ${PRO_TIME}. Free: the All-Day board at ${FREE_TIME.allday}.`); });
