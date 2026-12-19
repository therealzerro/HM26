/** RECORD-2 (Ledger 12/18 10:55 PM) and RUN-ALL-1 Batch 2: the one compact row, the archive pages, the ways in, the explainer's words. */
import { readFileSync } from 'fs';
process.env.SITE_TURNSTILE_SITE_KEY = process.env.JOIN_TURNSTILE_SITE_KEY = process.env.JOIN_LOGIN_TURNSTILE_SITE_KEY = 'sample000000000000000000';
import { buildSite } from '../site/build';
import { lintText, visibleText } from '../site/lint';
import { buildJoin } from '../join/build';
import { ROW, ROW_COPY, dayRows, recordItems, recordRow, waitingNote } from '../lib/recordRows';
import { RECORD_PATHS, readRecordPath, recordOpen } from '../lib/recordPath';
import { ZK30_COPY } from '../constants/zk30Copy';
import { RECORD_COUNT_WORDS } from '../constants/recordCopy';
import { GA_EVENTS } from '../constants/analytics';
import type { BoardRow, MatchRow, Scope } from '../lib/memberData';
import { NOW, TODAY, ago, recordSampleFile } from '../scripts/record-sample';

const read = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const D = (n: number) => `2026-12-${String(n).padStart(2, '0')}`, NUM = ['861', '830', '905', '338', '160', '729'];
const six = (d: string, scope: Scope = 'allday') => NUM.map((n, i) => ({ slate_date: d, scope, rank: i + 1, posted_order: n, energy_score: 90 })) as unknown as BoardRow[];
const hit = (d: string, rank: number, jurisdiction: string, match_type: 'box' | 'straight' = 'box', scope: Scope = 'allday') => ({ slate_date: d, scope, rank, posted_order: NUM[rank - 1], jurisdiction, session: 'evening', result_digits: '000', match_type }) as unknown as MatchRow;

describe('the one row', () => {
  it('only a match in the chosen state(s) lights a number, with its draw under it', () => {
    const r = recordRow(D(12), 'allday', six(D(12)), [hit(D(12), 2, 'MI'), hit(D(12), 4, 'FL', 'straight'), hit(D(12), 5, 'GA')], ['MI', 'FL']);
    expect(r.tiles!.map(t => [t.type, t.draw])).toEqual([[null, null], ['box', 'MI evening'], [null, null], ['straight', 'FL evening'], [null, null], [null, null]]);
  });
  it('days next to each other with no match close up into one line; a day without a board, or still waiting, never joins them', () => {
    const row = (n: number, m: MatchRow[] = [], note?: string) => recordRow(D(n), 'allday', six(D(n)), m, ['MI'], note);
    const it0 = recordItems([row(17, [], ROW_COPY.waiting), row(16, [hit(D(16), 1, 'MI')]), row(15), row(14), recordRow(D(13), 'allday', [], [], ['MI']), row(12)], 'Michigan');
    expect(it0.map(i => (i.kind === 'quiet' ? i.line : i.row.note ?? 'lit'))).toEqual(['Not graded yet', 'lit', 'Dec 14 – 15 · no Michigan match', 'No board was posted this day.', 'Dec 12 · no Michigan match']);
  });
  it('a row that waits says which part it waits for; with nothing in, only that it is not graded yet', () => {
    const r = (...x: string[]) => x.map(session => ({ date_et: D(17), session })) as never;
    expect(waitingNote('allday', D(17), r('midday'))).toBe('Evening not graded yet.'); expect(waitingNote('allday', D(17), r('evening'))).toBe('Midday not graded yet.');
    expect(waitingNote('allday', D(17), r())).toBe('Not graded yet'); expect(waitingNote('allday', D(17), null)).toBe('Not graded yet'); expect(waitingNote('evening', D(17), r('midday'))).toBe('Not graded yet');
    expect(waitingNote('allday', D(17), r('midday', 'evening'))).toBeUndefined(); expect(waitingNote('midday', D(17), r('midday'))).toBeUndefined();
  });
  it('several boards in view: a day with a match on any of them is not also called quiet', () => {
    const r = (scope: Scope, m: MatchRow[]) => recordRow(D(12), scope, six(D(12), scope), m, ['MI']);
    const day = dayRows([r('allday', []), r('midday', []), r('evening', [hit(D(12), 1, 'MI', 'box', 'evening')])]); expect(day.map(x => x.board)).toEqual(['evening']);
    expect(dayRows([r('allday', []), r('midday', [])]).map(x => x.board)).toEqual(['allday']);
  });
  it('the app and the site both draw from it, and neither works out a row, a line or a size of its own', () => {
    for (const f of ['components/member/RecordRows.tsx', 'site/recordSlate.ts']) { const s = read(f); expect([f, /from '(@|\.\.)\/lib\/recordRows'/.test(s), /ROW\.height/.test(s), /no match in your|· no |\bshortDraw\b|function (daySpan|isQuiet|recordRow|recordItems)/.test(s)]).toEqual([f, true, true, false]); }
    expect(read('components/member/MemberRecord.tsx')).toContain('recordItems(rows'); expect(ROW.load).toBe(30);
  });
});

describe('the public state pages', () => {
  const b = buildSite({ now: NOW, fixtures: recordSampleFile(), index: true }), J = buildJoin({ proWeek: true }), page = (p: string) => b.pages.find(x => x.path === p);
  const dated = (h: string) => [...new Set([...h.matchAll(/data-board="allday:([\d-]+)"/g)].map(m => m[1]))];
  it('thirty days a page, every earlier day on a page of its own, one way on and one way back, no script needed', () => {
    expect(b.findings).toEqual([]); const seen: string[] = [];
    for (let n = 1; n <= 4; n++) { const h = page(`/record/michigan/${n === 1 ? '' : `${n}/`}`)!.html, d = dated(h); seen.push(...d); expect(d.length).toBeLessThanOrEqual(30); expect(h.includes('Older')).toBe(n < 4); expect(h.includes('Newer')).toBe(n > 1); }
    expect(page('/record/michigan/5/')).toBeUndefined(); expect(new Set(seen).size).toBe(seen.length); expect(seen[0]).toBe(ago(1)); expect(seen).not.toContain(TODAY); expect(seen[seen.length - 1]).toBe(ago(120)); expect(seen).toHaveLength(119);
    expect(page('/record/michigan/')!.html).toContain('href="/record/michigan/2/"');
  });
  it('each archive page is in the sitemap with its own date, and its newest day is the date on it', () => {
    const map = b.files['sitemap-pages.xml'];
    for (let n = 2; n <= 4; n++) { const row = map.split('<url>').find(x => x.includes(`/record/michigan/${n}/</loc>`)); expect(row).toMatch(/<lastmod>\d{4}-\d{2}-\d{2}/); }
  });
  it('no count on any of them; one ZK30 stamp on every page of the site and one on the join page', () => {
    for (const x of b.pages.filter(y => y.path.startsWith('/record/'))) expect([x.path, visibleText(x.html).match(RECORD_COUNT_WORDS)]).toEqual([x.path, null]);
    for (const x of b.pages) expect([x.path, x.html.match(/data-zk=/g)?.length]).toEqual([x.path, 1]);
    const h = J.files['index.html']; expect(h.match(/data-zk=/g)).toHaveLength(1); expect(h.indexOf('class="btn" data-acc')).toBeLessThan(h.indexOf('data-zk=')); expect(h.indexOf('class="pf"')).toBeLessThan(h.indexOf('data-zk='));
  });
});

describe('the explainer', () => {
  it('says what Ledger wrote and nothing more: no price, no date, no promise', () => {
    expect([ZK30_COPY.title, ZK30_COPY.line, ZK30_COPY.soon]).toEqual(['ZK30 State Mode', "One state at a time. Thirty signals a day, each scored only on that state's own Pick 3 draws.", 'Coming soon.']);
    const words = Object.values(ZK30_COPY).join(' | '); expect(lintText('/x/', 'body', words)).toEqual([]);
    expect(words).not.toMatch(/\$|20\d\d|\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w* \d|guarantee|\bwin|predict|better|likel|accura|system|secret|formula/i);
  });
  it('reads nothing of the ZK30 engine', () => { for (const f of ['components/member/Zk30Explainer.tsx', 'constants/zk30Copy.ts']) expect(read(f)).not.toMatch(/engines\/zk30|fetchFromSupabase|getBoards/); });
});

describe('the ways in', () => {
  it('each lands on its row of the table', () => {
    const v = (p: string) => { const { from, mode, period, board, day, number } = readRecordPath(Object.fromEntries(new URL(p, 'http://x').searchParams)); return [from, mode, period, board, day, number]; };
    expect(v(RECORD_PATHS.hero())).toEqual(['hero', 'all', 30, 'allday', null, null]);
    expect(v(RECORD_PATHS.yesterday(D(17)))).toEqual(['yesterday', 'all', 30, 'allday', D(17), null]);
    expect(v(RECORD_PATHS.tile(D(17), '046'))).toEqual(['tile', 'all', 30, 'allday', D(17), '046']);
    expect(v(RECORD_PATHS.marquee())).toEqual(['marquee', 'all', 7, 'all', null, null]);
    expect(v(RECORD_PATHS.row(['MI']))).toEqual(['row', 'state', 30, 'all', null, null]); expect(v(RECORD_PATHS.row([]))).toEqual(['row', 'all', 30, 'all', null, null]);
  });
  it('an address made by hand opens the screen as usual; the count carries two set words only', () => {
    expect(readRecordPath({ from: 'x', mode: 'y', period: '9999', board: 'z', day: 'today', n: '12' })).toEqual({ from: null, mode: 'all', period: 30, board: 'all', day: null, number: null });
    expect(recordOpen({ from: 'hero' }, 'all')).toEqual({ from: 'hero', mode: 'all' }); for (const e of ['record_open', 'yesterday_open', 'zk30_explainer_open', 'zk30_explainer_cta']) expect(GA_EVENTS).toContain(e);
  });
  it('Free never past the window: days are made from `since` on, and the covered row stands at the end', () => {
    const s = read('components/member/MemberRecord.tsx'); expect(s).toContain('x >= since; x = addDays(x, -1)'); expect(s).toContain('upto >= days.length && !pro ? <CoveredRow origin="record"'); expect(s).toMatch(/const span = period === 'all' \|\| daysAgo\(period\)|history_from/);
  });
});
