/** HOME-GRADED-1 (Ledger 12/18 3:20 PM ET): the graded card. RUN-ALL-1: on Home it is one slim button; the card opens in a sheet. */
import { readFileSync, readdirSync } from 'fs';
import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import { gradedCard, gradedCounts } from '@/lib/homeGraded';
import { GRADED_COPY as G } from '@/constants/homeGradedCopy';
import { YesterdayResults } from '@/components/member/HomeGraded';
import type { BoardRow, BoardTime, MatchRow, ResultRow } from '@/lib/memberData';

const TODAY = '2026-12-18', D = '2026-12-17', B4 = '2026-12-16';
const NUM = ['861', '830', '905', '338', '160', '729'];
const board = (date = D, scope: BoardRow['scope'] = 'allday'): BoardRow[] => NUM.map((n, i) => ({ slate_date: date, scope, rank: i + 1, posted_order: n, combo_set: n, board_set_at: `${date}T09:00:00Z`, energy_score: 92 - i }) as unknown as BoardRow);
const m = (rank: number, jurisdiction: string, session: 'midday' | 'evening', exact = false, date = D): MatchRow => ({ slate_date: date, scope: 'allday', rank, posted_order: NUM[rank - 1], jurisdiction, session, result_digits: exact ? NUM[rank - 1] : '000', match_type: exact ? 'straight' : 'box' });
const res = (date = D, parts: ('midday' | 'evening')[] = ['midday', 'evening']) => parts.map(session => ({ date_et: date, session, jurisdiction: 'FL', result_digits: '111' }) as unknown as ResultRow);
const card = (matches: MatchRow[], times: BoardTime[] | null = [], results = res()) => gradedCard(D, TODAY, { boards: board(), matches, results }, times);
const late = [{ slate_date: D, scope: 'allday', after_draw: true, late_draws: [] }] as unknown as BoardTime[];

const mockRows: { results: ResultRow[]; before: MatchRow[]; times: BoardTime[]; open: boolean } = { results: res(), before: [], times: [], open: true };
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useLocalSearchParams: () => ({}) }));
jest.mock('@/components/member/boardTimes', () => ({ readBoardTimes: () => Promise.resolve(mockRows.times), useBoardTimes: () => null }));
jest.mock('@/hooks/useScope', () => ({ useScope: () => ({ scope: 'allday', setScope: jest.fn() }) }));
jest.mock('@/lib/memberAuth', () => ({ ...jest.requireActual('@/lib/memberAuth'), getSession: () => Promise.resolve({ user_id: 'u' }), weekOpen: () => Promise.resolve(mockRows.open) }));
jest.mock('@/lib/memberData', () => ({ ...jest.requireActual('@/lib/memberData'), getResults: () => Promise.resolve(mockRows.results), getMatches: () => Promise.resolve(mockRows.before) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockCount = jest.fn(); jest.mock('@/lib/visitCount', () => ({ countVisitEvent: (...a: unknown[]) => mockCount(...a) }));
/** What Home shows; with `open`, what the sheet holds after the tap. */
const shown = async (p: { slim?: boolean; pro?: boolean; weekUsed?: boolean; matches?: MatchRow[]; boards?: BoardRow[] } = {}) => {
  let t!: ReturnType<typeof create>;
  await act(async () => { t = create(createElement(YesterdayResults, { today: TODAY, pro: !!p.pro, weekUsed: !!p.weekUsed, boards: p.boards ?? board(), matches: p.matches ?? [], now: Date.parse('2026-12-18T15:00:00Z') })); });
  const btn = t.root.findAll(n => n.props.testID === 'yesterday-results' && !!n.props.onPress)[0];
  if (!p.slim && btn) await act(async () => { btn.props.onPress(); });
  const out: string[] = []; const walk = (n: any) => { if (typeof n === 'string') out.push(n); else if (Array.isArray(n)) n.forEach(walk); else if (n) walk(n.children); };
  const sheet = !p.slim && btn ? t.root.findAll(n => n.props.testID === 'yesterday-sheet')[0] : null;
  if (sheet) { const deep = (n: any): void => { if (typeof n === 'string') out.push(n); else n.children.forEach(deep); }; deep(sheet); } else walk(t.toJSON()); const text = out.join(' ').replace(/\s+/g, ' '); await act(async () => t.unmount()); return text;
};
beforeEach(() => Object.assign(mockRows, { results: res(), before: [], times: [], open: true }));

describe('the strip under the tiles', () => {
  it('exact order: the first exact match by draw time, even when an any-order match ranks higher', () => {
    expect(card([m(1, 'TX', 'midday'), m(6, 'GA', 'evening', true), m(2, 'GA', 'evening', true), m(3, 'FL', 'midday', true)])!.spot).toBe('905 came in exact order in Florida Midday.');
    expect(card([m(1, 'TX', 'midday'), m(2, 'GA', 'evening', true)])!.spot).toBe('830 came in exact order in Georgia Evening.');
  });
  it('any order only: the highest-ranked', () => expect(card([m(4, 'FL', 'midday'), m(1, 'GA', 'evening')])!.spot).toBe('861 came in any order in Georgia Evening.'));
  it('no match: no strip', async () => { expect(card([])!.spot).toBeNull(); expect(await shown()).not.toMatch(/came in/); });
});
describe('the tiles', () => {
  it('place: exact before any order, then +1, +2 for other places; a score on every tile, misses too', () => {
    const t = card([m(2, 'TX', 'midday'), m(2, 'GA', 'evening', true), m(2, 'FL', 'evening')])!.tiles;
    expect(t[1]).toEqual({ digits: '830', score: 91, type: 'straight', place: 'Straight · Georgia Evening', more: 2, draw: 'GA evening' });
    expect(t[0]).toEqual({ digits: '861', score: 92, type: null, place: null, more: 0, draw: null });
  });
  it('a miss has no words', async () => { const x = await shown(); expect(x).not.toMatch(/no match|miss/i); expect(x.match(/ZK6 \d\d/g) ?? x.match(/ZK6\s+\d\d/g)).toHaveLength(6); });
});
describe('on time or late (ONTIME-1)', () => {
  it('on time: before the first draw, and the line under it', async () => { expect(card([])!.sub).toBe(G.subOn); expect(await shown()).toContain('Posted to Pro before the draws. The All-Day board opened to Free at 9:30 AM ET.'); });
  it('late, or not known: no such claim, no line', async () => {
    expect(card([], late)!.sub).toBe(G.subLate); expect(card([], null)!.sub).toBe(G.subLate);
    mockRows.times = late; const x = await shown(); expect(x).toContain(G.subLate); expect(x).not.toMatch(/before the (first )?draws?\. (Opened|Checked)/);
  });
});
describe('which day', () => {
  it('yesterday only when graded in full; until then the day before under its own name; else nothing', async () => {
    expect(card([], [], res(D, ['midday']))).toBeNull();
    mockRows.results = [...res(B4), ...res(D, ['midday'])]; mockRows.before = [m(2, 'GA', 'evening', true, B4)];
    const x = await shown({ boards: [...board(), ...board(B4)] }); expect(x).toContain("Wednesday's six, put to the test"); expect(x).not.toContain('Yesterday'); expect(x).toContain('830 came in exact order');
    mockRows.results = []; expect(await shown()).toBe('');
    expect(gradedCard(D, TODAY, { boards: board(D, 'midday'), matches: [], results: res() }, [])).toBeNull();
  });
});
describe('the button', () => {
  it('See the full record; for Free the free-week line only while it can be started', async () => {
    expect(await shown()).toContain(G.full); expect(await shown()).toContain(G.offer);
    expect(await shown({ weekUsed: true })).not.toContain(G.offer); mockRows.open = false; expect(await shown()).not.toContain(G.offer);
  });
  it('Pro: no offer', async () => { const x = await shown({ pro: true }); expect(x).toContain(G.full); expect(x).not.toContain(G.offer); expect(x).not.toContain("Open today's board"); });
});
describe('the slim button on Home (RUN-ALL-1)', () => {
  it('numbers matched, "+1" once, misses not counted; a day with no match says it was graded', async () => {
    const c = card([m(2, 'TX', 'midday'), m(2, 'GA', 'evening', true), m(2, 'FL', 'evening'), m(1, 'GA', 'evening'), m(4, 'FL', 'midday')])!;
    expect(gradedCounts(c)).toEqual({ box: 2, straight: 1 });
    const x = await shown({ slim: true, matches: [m(2, 'TX', 'midday'), m(2, 'GA', 'evening', true), m(1, 'GA', 'evening'), m(4, 'FL', 'midday')] });
    expect(x).toBe("Yesterday's best: All-Day 2 box 1 straight"); expect(await shown({ slim: true })).toBe("Yesterday's results · graded");
  });
  it('a tap opens the card under "Not random" and counts one open', async () => { mockCount.mockClear(); const x = await shown(); expect(mockCount.mock.calls).toEqual([['yesterday_open', { board: 'allday', pro: 'false' }]]); expect(x.replace(/\u00a0/g, ' ')).toContain('Not random. Each of the six is a HitMaster ZK6 pick'); });
  it('the count is read by the button and by nothing public', () => { for (const d of ['site', 'join', 'lib/social']) for (const f of readdirSync(d).filter(n => n.endsWith('.ts'))) expect([f, /gradedCounts|G\.button|GRADED_COPY\.button/.test(readFileSync(`${d}/${f}`, 'utf8'))]).toEqual([f, false]); });
});
it('the words: no count of matches, no likelihood, no banned word', async () => {
  const all = Object.values(G).flatMap(v => (typeof v === 'string' ? [v] : Object.values(v))).join(' | ') + await shown({ matches: [m(1, 'GA', 'evening'), m(2, 'FL', 'midday', true), m(3, 'FL', 'midday')] });
  expect(all).not.toMatch(/\b(\d|one|two|three|four|five|most) of\b|\bmatches\b|likely|likelier|formula|\bsystem\b|secret|guarantee|\bwin|lucky|overdue|\bhot\b/i);
  expect(all).not.toContain('Pick 3 draw in 4 ');
});
it('the member word rule: no "of 6" or "out of 6" anywhere a member reads', () => {
  const files = [...readdirSync('components/member').map(f => `components/member/${f}`), ...readdirSync('constants').filter(f => /^(member|home|pro|pay|triple|plain|ladder)/i.test(f)).map(f => `constants/${f}`), ...readdirSync('lib').filter(f => /^(member|home)/.test(f)).map(f => `lib/${f}`)].filter(f => /\.tsx?$/.test(f));
  expect(files.length).toBeGreaterThan(60);
  for (const f of files) { const c = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, ''); expect([f, c.match(/\b(?:out )?of (?:6|six)\b(?! numbers)/gi)]).toEqual([f, null]); }
});
