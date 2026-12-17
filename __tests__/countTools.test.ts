/** CTA-2 item 10: counts of past draws. Every figure is checked against a plain count of the same rows. */
import { readFileSync } from 'fs';
import { join } from 'path';
import { ALL_DOUBLES, ALL_TRIPLES, COUNT_LABEL, countTools, daysApart } from '../lib/countTools';
import { HOME_COPY as C } from '../constants/memberHomeCopy';
import { lintText } from '../site/lint';

type R = { date_et: string; session: 'midday' | 'evening'; result_digits: string };
const r = (date_et: string, session: R['session'], result_digits: string): R => ({ date_et, session, result_digits });
const ROWS = [r('2026-04-09', 'evening', '112'), r('2026-04-10', 'midday', '345'), r('2026-06-01', 'midday', '211'), r('2026-06-01', 'midday', '777'), r('2026-06-01', 'evening', '908'),
  r('2026-12-16', 'midday', '346'), r('2026-12-16', 'evening', '121')];

describe('count tools', () => {
  const c = countTools([...ROWS].reverse(), '2026-12-17');
  it('the record window and the last 30 days', () => {
    expect([c.from, c.to, c.draws, c.pairDraws]).toEqual(['2026-04-09', '2026-12-16', 7, 2]);
    expect([c.pairs[1][2], c.pairs[1][1], c.pairs[3][4], c.pairs[0][8]]).toEqual([1, 1, 1, 0]);
  });
  it('90 doubles and 10 triples, any order, in number order', () => {
    expect([ALL_DOUBLES.length, new Set(ALL_DOUBLES).size, ALL_TRIPLES.length]).toEqual([90, 90, 10]);
    expect([c.doubles.drawn, c.doubles.not.length, c.triples.drawn]).toEqual([1, 89, 1]);
    expect(c.doubles.not).toEqual([...c.doubles.not].sort()); expect(c.triples.not).not.toContain('777');
  });
  it('what came after: every earlier time in any order, newest first, with the next part of the day on record', () => {
    expect(c.last).toEqual({ date: '2026-12-16', session: 'evening', digits: ['121'] });
    expect(c.after).toHaveLength(1);
    expect(c.after[0].times.map(t => [t.at.date, t.at.digits, t.next.session, t.next.digits])).toEqual([['2026-06-01', ['211', '777'], 'evening', ['908']], ['2026-04-09', ['112'], 'midday', ['345']]]);
  });
  it('the day each digit was last drawn', () => {
    expect(c.digitLast).toEqual(['2026-06-01', '2026-12-16', '2026-12-16', '2026-12-16', '2026-12-16', '2026-04-10', '2026-12-16', '2026-06-01', '2026-06-01', '2026-06-01']);
    expect([daysApart('2026-12-16', '2026-12-17'), daysApart('2026-06-01', '2026-12-17')]).toEqual([1, 199]);
  });
  it('this date in past years: none in the first year, then the same month and day', () => {
    expect(c.thisDate).toEqual([]);
    expect(countTools(ROWS, '2027-06-01').thisDate.map(p => p.digits)).toEqual([['908'], ['211', '777']]);
  });
  it('no rows, bad rows and later rows are safe', () => {
    expect(countTools([], '2026-12-17')).toMatchObject({ last: null, from: null, draws: 0, after: [] });
    expect(countTools([r('2026-12-18', 'midday', '123'), r('2026-12-16', 'midday', '12')], '2026-12-17').draws).toBe(0);
  });
});

it('words: no forecast, no ranking, nothing sorted by count; Pro only in the app', () => {
  expect(COUNT_LABEL).toBe('Counts of past draws. Not a forecast.');
  for (const t of Object.values(C.counts)) expect([t, lintText('/', 'body', t)]).toEqual([t, []]);
  expect(Object.values(C.counts).join(' ')).not.toMatch(/\b(hot|cold|overdue|due|likely|likelier|trend|chance|odds)\b/i);
  const src = readFileSync(join(__dirname, '..', 'components/member/MemberPatterns.tsx'), 'utf8');
  expect(src.indexOf('covered ?')).toBeLessThan(src.indexOf('<MemberCounts />'));
});
