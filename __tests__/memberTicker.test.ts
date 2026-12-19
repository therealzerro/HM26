/** WEB-2 section 3: the ticker's lines (lib/memberTicker.ts). Made-up rows only. */
import fs from 'fs';
import path from 'path';
import { TICKER_COPY, tickerLines, type TickerAsk } from '@/lib/memberTicker';
import type { MatchRow } from '@/lib/memberData';

const today = '2026-12-16', y = '2026-12-15';
const at = (h: number, m = 0) => Date.parse(`${today}T${String(h + 5).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`);   // Eastern, December
const mt = (o: Partial<MatchRow>): MatchRow => ({ slate_date: today, scope: 'allday', rank: 2, posted_order: '123', jurisdiction: 'FL', session: 'midday', result_digits: '123', match_type: 'straight', ...o } as MatchRow);
const board = (scope: 'midday' | 'evening' | 'allday') => [1, 2, 3, 4, 5, 6].map(rank => ({ slate_date: today, scope, rank, posted_order: '000', combo_set: '000', board_set_at: `${today}T12:50:00Z` }) as never);
const ask = (o: Partial<TickerAsk> = {}): TickerAsk => ({ pro: false, today, now: at(12), matches: [], boards: [...board('allday'), ...board('midday'), ...board('evening')], times: [], states: [], results: [], triples: [], ...o });

describe('the ticker', () => {
  it('fewer than three real lines: no ticker at all', () => {
    expect(tickerLines(ask({ boards: [], times: null }))).toEqual([]);
  });
  it('straight matches in gold with the draw, the date and the number; the member\'s state first', () => {
    const l = tickerLines(ask({ states: ['GA'], matches: [mt({ jurisdiction: 'FL' }), mt({ jurisdiction: 'GA', result_digits: '321', posted_order: '321' })] }));
    const m = l.filter(x => x.tone === 'straight');
    expect(m[0]).toMatchObject({ lead: 'STRAIGHT MATCH', mine: true, door: { to: `/results/all?date=${today}` } });
    expect(m[0].text).toBe('Georgia Midday · Dec 16 · 321');
    expect(m[1].mine).toBe(false);
  });
  it('any-order lines are fewer than the straight ones', () => {
    const boxes = ['TX', 'OH', 'NJ', 'PA'].map(j => mt({ jurisdiction: j, match_type: 'box', result_digits: '312' }));
    expect(tickerLines(ask({ matches: [mt({}), mt({ jurisdiction: 'GA' }), ...boxes] })).filter(x => x.tone === 'box')).toHaveLength(1);
    expect(tickerLines(ask({ matches: boxes })).filter(x => x.tone === 'box')).toHaveLength(2);
  });
  it('the same draw on two boards is one line', () => {
    expect(tickerLines(ask({ matches: [mt({ scope: 'allday' }), mt({ scope: 'midday' })] })).filter(x => x.tone === 'straight')).toHaveLength(1);
  });
  it('board lines: only boards on time for every draw and not yet open to Free, with no clock time for Pro; Free taps open the Pro sheet', () => {
    const l = tickerLines(ask({ matches: [mt({})] }));
    expect(l.filter(x => x.tone === 'board').map(x => x.text)).toEqual(['Midday board · posted to Pro before the draws · opens to Free 4:30 PM', 'Evening board · posted to Pro before the draws · opens to Free 8:30 AM tomorrow']);
    expect(l.find(x => x.tone === 'board')!.door).toEqual({ pro: 'board' });
    const late = tickerLines(ask({ matches: [mt({}), mt({ jurisdiction: 'GA' })], times: [{ slate_date: today, scope: 'midday', board_set_at: `${today}T14:00:00Z`, after_draw: false, late_draws: ['FL|midday'] }] as never }));
    expect(late.filter(x => x.tone === 'board').map(x => x.key)).toEqual(['b|evening']);
    expect(tickerLines(ask({ matches: [mt({}), mt({ jurisdiction: 'GA' })], now: at(17) })).filter(x => x.tone === 'board').map(x => x.key)).toEqual(['b|evening']);
  });
  it('the Triple line: Pro sees the number, Free sees it covered and taps to the Pro sheet', () => {
    expect(tickerLines(ask({ pro: true, triples: ['573'], matches: [mt({})] })).find(x => x.tone === 'triple')!.text).toContain('573');
    expect(tickerLines(ask({ triples: [], matches: [mt({}), mt({ jurisdiction: 'GA' })] })).some(x => x.tone === 'triple')).toBe(false);
    const f = tickerLines(ask({ triples: [], triplesCovered: 1, matches: [mt({})] })).find(x => x.tone === 'triple')!;
    expect(f.text).not.toContain('573'); expect(f.door).toEqual({ pro: 'triple' });
  });
  it('Free is told a board is written without its rows: the board line still shows', () => {
    const l = tickerLines(ask({ boards: [], written: { midday: 'written' }, matches: [mt({}), mt({ jurisdiction: 'GA' })] }));
    expect(l.filter(x => x.tone === 'board').map(x => x.key)).toEqual(['b|midday']);
  });
  it('a number drawn in two or more places yesterday, from results alone', () => {
    const r = (j: string, d: string) => ({ date_et: y, jurisdiction: j, game: null, session: 'evening' as const, result_digits: d, comboset_sorted: '' });
    const l = tickerLines(ask({ matches: [mt({})], results: [r('FL', '447'), r('GA', '447'), r('TX', '447'), r('OH', '118'), r('NJ', '118')] }));
    expect(l.find(x => x.key.startsWith('d|'))!.text).toBe('447 drawn in 3 states yesterday');
  });
  it('Free: matches mixed with the board and Triple lines. Pro: matches first', () => {
    const ms = [mt({}), mt({ jurisdiction: 'GA' })];
    expect(tickerLines(ask({ matches: ms, triplesCovered: 1 })).map(x => x.tone).slice(0, 4)).toEqual(['straight', 'triple', 'straight', 'board']);
    expect(tickerLines(ask({ pro: true, matches: ms, triples: ['573'] })).map(x => x.tone).slice(0, 3)).toEqual(['straight', 'straight', 'triple']);
  });
  it('never a total, rate, money or an R-B word, and never a made-up row', () => {
    const words = JSON.stringify(TICKER_COPY);
    expect(words).not.toMatch(/\b(total|rate|percent|%|\$|win|hot|cold|due|overdue|edge|trend|streak|lucky|jackpot|guarantee)/i);
    const src = fs.readFileSync(path.join(__dirname, '..', 'lib/memberTicker.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(src).not.toMatch(/'\d{3}'/);   // no number written into the code
    for (const f of ['lib/memberTicker.ts', 'components/member/Ticker.tsx', 'components/member/MemberHome.tsx']) expect(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).not.toMatch(/member-sample/);
  });
});
