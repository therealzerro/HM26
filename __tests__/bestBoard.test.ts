/** BEST-BOARD-1 (Ledger 12/19 1:00 AM ET; item 4 dropped 1:02 AM): the rule, and what each reader may see before a Pro board opens to Free. */
process.env.SITE_TURNSTILE_SITE_KEY = process.env.JOIN_TURNSTILE_SITE_KEY = process.env.JOIN_LOGIN_TURNSTILE_SITE_KEY = 'sample000000000000000000';
import { readFileSync } from 'fs';
import { buildSite } from '../site/build';
import { visibleText } from '../site/lint';
import { buildJoin } from '../join/build';
import { bestBoard, bestDay, hadLine } from '../lib/bestBoard';
import { BEST_COPY as B } from '../constants/bestBoardCopy';
import { RECORD_COUNT_WORDS } from '../constants/recordCopy';
import { GA_EVENTS, TAG_JS } from '../constants/analytics';
import { STREAMS } from '../site/streams';
import type { BoardRow, MatchRow, ResultRow, Scope } from '../lib/memberData';
import { EXACT, PRO_SIX, recordSampleFile } from '../scripts/record-sample';

const t = (straight: number, box: number) => ({ straight, box });
describe('the rule', () => {
  it('the real tallies of 2026-12-18 pick Evening (two exact); read from the record as counts only', () => expect(bestBoard({ allday: t(0, 1), midday: t(0, 1), evening: t(2, 0) })).toBe('evening'));
  it('exact first, then any order, then All-Day', () => {
    expect(bestBoard({ allday: t(0, 5), midday: t(1, 0), evening: t(0, 4) })).toBe('midday'); expect(bestBoard({ allday: t(1, 0), midday: t(1, 1), evening: t(1, 2) })).toBe('evening');
    expect(bestBoard({ allday: t(1, 1), midday: t(1, 1), evening: t(1, 1) })).toBe('allday'); expect(bestBoard({ allday: t(0, 0), midday: t(0, 0), evening: t(0, 0) })).toBe('allday');
  });
  it('Midday and Evening tied ahead of All-Day: never "best: All-Day", which would be untrue', () => expect(bestBoard({ allday: t(0, 0), midday: t(0, 1), evening: t(0, 1) })).toBe('midday'));
  it('one function: nobody else weighs the boards', () => { for (const f of ['components/member/HomeGraded.tsx', 'site/recordSlate.ts', 'site/render.ts', 'join/render.ts']) expect([f, /\.straight\s*[-><]/.test(readFileSync(f, 'utf8'))]).toEqual([f, false]); });
});

const TODAY = '2026-12-18', D = '2026-12-17', NUM = { allday: ['861', '830', '905', '338', '160', '729'], ...PRO_SIX };
const rows = (scope: Scope) => NUM[scope].map((n, i) => ({ slate_date: D, scope, rank: i + 1, posted_order: n, energy_score: 90 - i })) as unknown as BoardRow[];
const m = (scope: Scope, rank: number | null, n: string, jurisdiction: string, match_type: 'straight' | 'box') => ({ slate_date: D, scope, rank, posted_order: n, jurisdiction, session: 'evening', result_digits: n, match_type }) as unknown as MatchRow;
const res = ['midday', 'evening'].map(session => ({ date_et: D, session })) as unknown as ResultRow[];
const at = (hhmm: string) => Date.parse(`${TODAY}T${hhmm}:00-05:00`);
describe('in the app', () => {
  const ev = (rank: boolean) => [m('evening', rank ? 3 : null, '639', 'MI', 'straight'), m('evening', rank ? 5 : null, '856', 'NJ', 'straight'), m('evening', rank ? 5 : null, '856', 'OH', 'box')];
  const base = { boards: [...rows('allday'), ...rows('midday')], results: res };
  it('Free before 9:30 AM: Evening is best, its tiles covered, only Straight or Box said, no digit, state or draw anywhere in what is drawn', () => {
    for (const boards of [base.boards, [...base.boards, ...rows('evening')]]) {   // even if its rows were sent early by mistake
      const d = bestDay(D, TODAY, { ...base, boards, matches: ev(false) }, [], { pro: false, now: at('09:29') })!, e = d.boards.evening!;
      expect([d.best, e.covered, e.pro]).toEqual(['evening', true, true]); expect(e.tiles).toHaveLength(6);
      expect(e.tiles.slice(0, 3).map(x => [x.type, x.place, x.more])).toEqual([['straight', 'Straight', 0], ['straight', 'Straight', 0], [null, null, 0]]);
      expect(e.tiles.every(x => x.digits === '' && x.score === null)).toBe(true); for (const n of NUM.evening) expect(JSON.stringify(e)).not.toContain(n); expect(JSON.stringify(e.tiles)).not.toMatch(/Michigan|Jersey|Ohio|MI |NJ |OH |evening/i);
    }
  });
  it('Free from 9:30 AM, and Pro at any time: the digits', () => {
    for (const who of [{ pro: false, now: at('09:30') }, { pro: true, now: at('06:00') }]) { const e = bestDay(D, TODAY, { ...base, boards: [...base.boards, ...rows('evening')], matches: ev(true) }, [], who)!.boards.evening!; expect([e.covered, e.tiles.map(x => x.digits)]).toEqual([false, NUM.evening]); expect(e.sub).toContain('evening draw'); }
  });
  it('a late board can win and says nothing about before the draw', () => {
    const late = [{ slate_date: D, scope: 'evening', after_draw: true, late_draws: [] }] as never;
    const d = bestDay(D, TODAY, { ...base, boards: [...base.boards, ...rows('evening')], matches: ev(true) }, late, { pro: true, now: at('09:00') })!;
    expect(d.best).toBe('evening'); expect(hadLine(d.boards.evening!, true)).toBeNull(); expect(d.boards.evening!.sub).not.toMatch(/before/i);
  });
  it('"You had these six" only for a member who was Pro that day', () => { expect(hadLine({ pro: true, onTime: true }, true)).toBe(B.youHad); expect(hadLine({ pro: true, onTime: true }, false)).toBe(B.proHad); expect(hadLine({ pro: false, onTime: true }, true)).toBeNull(); });
  it('not shown until the whole day is graded', () => expect(bestDay(D, TODAY, { ...base, results: res.slice(0, 1), matches: [] }, [], { pro: true, now: at('09:00') })).toBeNull());
  it('the events: the board and Pro or not, nothing else', () => { expect(GA_EVENTS).toContain('best_get_pro'); expect(TAG_JS).toContain("['from','mode','board','pro','tier','min']"); });
});

describe('in public', () => {
  const file = recordSampleFile({ best: true }), built = (hhmm: string, f = file) => buildSite({ now: new Date(at(hhmm)), fixtures: f, index: true });
  const open = built('08:40'), shut = built('07:50'), home = (r: typeof open) => r.pages.find(p => p.path === '/')!.html;
  const card = (h: string) => h.slice(h.indexOf('data-best='), h.indexOf('See Pro'));
  it('before 8:30 AM no digit of the Evening board is in any page or file, and no state or draw of its matches: only Straight or Box', () => {
    expect(shut.findings).toEqual([]);
    const c = card(home(shut)); expect(c).toContain(`data-best="evening:${EXACT}"`); expect([...c.matchAll(/<u>(?:<svg[\s\S]*?<\/svg>)?([^<]*)<\/u>/g)].map(x => x[1])).toEqual(expect.arrayContaining(['Straight', B.coveredTile])); for (const s of STREAMS) expect([s.name, visibleText(c).includes(s.name)]).toEqual([s.name, false]); expect(visibleText(c)).not.toMatch(/\+\d|and more|(?:Straight|Box) ·/); expect(c.match(/class="tl cv/g)).toHaveLength(6); expect(c).not.toMatch(/<b>\d{3}<\/b>/);
    for (const p of shut.pages) for (const n of ['Evening board', 'evening:']) if (p.html.includes(`${n === 'evening:' ? `data-board="evening:${EXACT}"` : 'data-never'}`)) throw new Error(p.path);
    const j = JSON.parse(shut.files['proof.json']); expect([j.b, j.c, j.n]).toEqual(['evening', 1, 1]); expect(j.t.map((x: string[]) => x[0])).toEqual(['', '', '', '', '', '']); expect(j.s).toBe(''); for (const x of j.t) expect(['Straight', 'Box', '']).toContain(x[3]);
    for (const f of ['proof.json']) for (const n of PRO_SIX.evening) expect(shut.files[f]).not.toContain(n);
    for (const n of PRO_SIX.evening) expect(c).not.toContain(n);
  });
  it('from 8:30 AM: the digits, the gold frame, the choice said plainly, the ask and See Pro; no count', () => {
    expect(open.findings).toEqual([]); const c = card(home(open));
    for (const x of ['Evening board · a Pro board', B.of3, B.proHad, B.six, '?src=best_board', ...PRO_SIX.evening.map(n => `<b>${n}</b>`)]) expect(c).toContain(x);
    expect(home(open)).toContain('class="bcard bb pf"'); expect(visibleText(c).match(RECORD_COUNT_WORDS)).toBeNull(); expect(home(open)).toContain('href="/pro/">See Pro'); expect(home(open)).not.toMatch(/Two of the six did not|misses\b/);
    const j = JSON.parse(open.files['proof.json']); expect([j.b, j.c, j.t.map((x: string[]) => x[0])]).toEqual(['evening', 0, [...PRO_SIX.evening]]);
  });
  it('a late Evening board wins without "before the draw"', () => { const c = card(home(built('08:40', recordSampleFile({ best: true, lateEvening: true })))); expect(c).toContain('evening:'); expect(c).not.toMatch(/before the/i); });
  it('/record/ stays the All-Day board', () => { for (const p of open.pages.filter(x => x.path.startsWith('/record/'))) expect([p.path, /data-board="(midday|evening):/.test(p.html)]).toEqual([p.path, false]); });
  it('the view not there yet: the All-Day board, and no claim about three', () => {
    const { publicBest } = require('../site/recordSlate'); expect(publicBest({ ...open.data, covered: undefined }, TODAY, () => true)).toBeNull();
  });
  it('the join page has the words, the frame and one ask; it never links to the site or the app', () => { const J = buildJoin({ proWeek: true }); expect(J.findings).toEqual([]); const h = J.files['index.html']; for (const x of [B.of3, B.proHad, B.six, 'Evening board · a Pro board']) expect(h).toContain(x); });
});
