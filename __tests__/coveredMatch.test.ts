/** THE COVERED RULE (Ledger 12/19 3:25 AM; replaces M5-R2 3b): before a Pro board opens to Free, no app screen, ticker line or label holds a digit of it, its state or its draw. */
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import { coverMatches } from '@/lib/coveredMatch';
import { getMatches, type BoardRow, type MatchRow, type ResultRow } from '@/lib/memberData';
import { bestOf, coveredFinds, sawTiles, stripOrder } from '@/lib/memberMatch';
import { bestDay } from '@/lib/bestBoard';
import { boardPicture } from '@/lib/boardImage';
import { toPickItem } from '@/lib/memberBoardView';
import { matchOf, matchedCount } from '@/lib/memberResultsView';
import { recordRow } from '@/lib/recordRows';
import { tickerLines } from '@/lib/memberTicker';
import { MatchCard, MatchLabel, MatchStrip } from '@/components/member/Match';
import { CoveredBoard } from '@/components/member/ProCovered';
import { SawCard, SawWeek } from '@/components/member/ProSaw';

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useLocalSearchParams: () => ({}) }));
jest.mock('@/components/member/boardTimes', () => ({ useBoardTimes: () => null }));
const root = join(__dirname, '..'), read = (f: string) => readFileSync(join(root, f), 'utf8');
const D = '2026-12-18', T = '2026-12-19', now = Date.parse(`${T}T12:00:00Z`);   // 7:00 AM Eastern: yesterday's Evening board has not opened to Free
/** What the server sends TODAY (before the migration): the number, the state, the draw and the result, the place alone left out. */
const old = (o: Partial<MatchRow> = {}): MatchRow => ({ slate_date: D, scope: 'evening', rank: null, posted_order: '905', jurisdiction: 'GA', session: 'evening', result_digits: '590', match_type: 'box', ...o });
const raw: MatchRow[] = [old(), old({ jurisdiction: 'TX', result_digits: '905', match_type: 'straight' }), old({ posted_order: '338', jurisdiction: 'OH', result_digits: '833' }),
  { slate_date: D, scope: 'allday', rank: 2, posted_order: '274', jurisdiction: 'FL', session: 'midday', result_digits: '274', match_type: 'straight' }];
/** What it sends after it. */
const fresh: MatchRow[] = [{ ...old(), posted_order: '##', jurisdiction: '', result_digits: '', match_type: 'straight' }, { ...old(), posted_order: '#', jurisdiction: '', result_digits: '' }, raw[3]];
const allday: BoardRow[] = ['512', '274', '661', '140', '160', '729'].map((n, i) => ({ slate_date: D, scope: 'allday' as const, rank: i + 1, posted_order: n, combo_set: n, board_set_at: `${D}T06:00:00Z` }));
const results: ResultRow[] = (['midday', 'evening'] as const).map(session => ({ date_et: D, jurisdiction: 'NY', game: null, session, result_digits: '111', comboset_sorted: '' }));
const SECRET = /905|590|9 0 5|5 9 0|338|833|3 3 8|8 3 3|Georgia|Texas|Ohio|\bGA\b|\bTX\b|\bOH\b/;
/** Everything drawn and everything read out. */
const shown = (el: Parameters<typeof create>[0]): string => { let t!: ReturnType<typeof create>; act(() => { t = create(el); }); return JSON.stringify(t.toJSON(), (k, v) => (typeof v === 'function' ? undefined : v)); };

describe.each([['as the server answers today', raw], ['as it answers after the migration', fresh]])('%s', (_, sent) => {
  const rows = coverMatches(sent), hid = rows.filter(m => m.rank == null);
  it('a covered board gives one row per number, exact first, and nothing but the type', () => {
    expect(hid.map(m => m.match_type)).toEqual(['straight', 'box']);
    for (const m of hid) expect(Object.entries(m).filter(([k]) => k !== 'slate_date').map(([, v]) => String(v)).join(' ')).not.toMatch(/\d/);
    expect(new Set(hid.map(m => m.posted_order)).size).toBe(2);
    expect(rows.filter(m => m.rank != null)).toEqual([raw[3]]);                // an open board's rows are untouched
    expect(coverMatches(rows)).toEqual(rows);
  });
  it('getMatches is the one way in, and it hides them before any screen has them', async () => {
    const d = { url: 'https://x.test', anonKey: 'k', now: () => now, storage: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} }, fetch: async () => new Response(JSON.stringify(sent), { status: 200 }) };
    const got = await getMatches({ access_token: 'a', refresh_token: 'r', expires_at: now / 1000 + 3600, user_id: 'u', email: '' } as never, D, D, d as never);
    expect(got).toHaveLength(3); expect(JSON.stringify(got)).not.toMatch(SECRET);
  });
  const saw = { boards: allday, matches: rows, results };
  const pieces: [string, () => string][] = [
    ['the covered board (Home, Slates, Wide, all states)', () => shown(createElement(CoveredBoard, { title: 't', line: 'l', origin: 'board', finds: coveredFinds(rows, 'evening', D) }))],
    ['a match card', () => hid.map(m => shown(createElement(MatchCard, { m, pro: false }))).join()],
    ['the stamp line', () => hid.map(m => shown(createElement(MatchLabel, { m, pro: false, art: true, replay: true }))).join()],
    ['the matches strip', () => shown(createElement(MatchStrip, { rows: stripOrder(rows), pro: false }))],
    ['As Pro saw it', () => shown(createElement(SawCard, { date: D, today: T, scopes: ['allday', 'evening'], rows: saw, now }))],
    ['the seven days', () => shown(createElement(SawWeek, { days: [D], today: T, rows: saw, now }))],
    ['the ticker', () => JSON.stringify(tickerLines({ pro: false, today: T, now, matches: rows, boards: allday, times: [], states: ['GA', 'TX', 'OH'], results: [], triples: [], written: { midday: 'written', evening: 'written' } }))],
    ['Yesterday\'s best', () => JSON.stringify(bestDay(D, T, { boards: allday, matches: rows, results }, [], { pro: false, now })!.boards.evening)],
    ['the colour of a drawn number in a results table', () => String(matchedCount(['905', '590', '833'].flatMap(n => ['GA', 'TX', 'OH'].map(j => ({ date_et: D, jurisdiction: j, game: null, session: 'evening' as const, result_digits: n, comboset_sorted: '' }))), rows))],
    ['the shared picture', () => String(boardPicture('evening', D, { ...saw, times: [] }, now))],
  ];
  it.each(pieces)('%s: no digit, no state, no draw', (_n, draw) => { const t = draw(); expect(t).not.toBe(''); expect(t).not.toMatch(SECRET); });
  it('what is shown instead is the type', () => {
    expect(pieces[0][1]()).toContain('Straight'); expect(pieces[1][1]()).toContain('BOX MATCH'); expect(pieces[4][1]()).toContain('STRAIGHT');
    expect(pieces[6][1]()).toContain('Evening board · Dec 18 · number covered'); expect(pieces[6][1]()).toContain('274');
    expect(sawTiles('evening', D, allday, rows).tiles.map(t => [t.digits, t.match?.match_type])).toEqual([[null, 'straight'], [null, 'box'], [null, undefined], [null, undefined], [null, undefined], [null, undefined]]);
  });
  it('no drawn number, state row or board tile is coloured by it', () => {
    expect(matchOf(rows, 'GA', D, 'evening', '590')).toBeUndefined();
    expect(JSON.stringify(recordRow(D, 'allday', allday, rows, ['GA', 'FL']))).not.toMatch(/Georgia|590/);
    expect(toPickItem(allday[0], rows, null).hitType).toBeUndefined(); expect(bestOf(rows)!.posted_order).not.toMatch(/905|338/);
  });
});

describe('no way round it', () => {
  it('only getMatches asks the server for matches, and the two who draw a match row themselves ask the rule', () => {
    const walk = (d: string): string[] => readdirSync(join(root, d), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(`${d}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${d}/${e.name}`] : []));
    // lib/phoneMember.ts is the phone app's own answer to the same call: getMatches still reads it through the rule.
    expect(['app', 'components', 'lib', 'hooks'].flatMap(walk).filter(f => /'member_matches'/.test(read(f)))).toEqual(['lib/memberData.ts', 'lib/phoneMember.ts']);
    expect(read('lib/memberData.ts')).toMatch(/'member_matches'.*\.then\(coverMatches\)/);
    for (const f of ['components/member/MemberRecord.tsx', 'components/member/Match.tsx', 'lib/memberTicker.ts']) expect([f, read(f).includes('isCoveredMatch(')]).toEqual([f, true]);
  });
  it('the server\'s draft leaves the number behind too, and keeps the columns', () => {
    const sql = read('supabase/migrations/2026_12_19_covered_matches_type_only.sql').replace(/--.*$/gm, '');
    expect(sql).toContain("RETURNS TABLE(slate_date date, scope text, rank integer, posted_order text, jurisdiction text, session text, result_digits text, match_type text)");
    expect(sql.slice(sql.indexOf('finds AS'))).not.toMatch(/FROM finds f[\s\S]*posted_order/);
    expect(sql).toContain('WHERE m.rank IS NOT NULL'); expect(sql).toContain('l.no_marks');
  });
});
