/** SEO order part 3 (Ledger 2026-12-15 8:06 PM, section 2): draw times as the lotteries write them, and the app's "Next drawing". */
import * as fs from 'fs';
import * as path from 'path';
import { DRAW_TIMES, NO_TIME, READ_ON, nextDraw, timeAnswer } from '@/site/drawTimes';
import { STREAMS, allDraws } from '@/site/streams';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const next = (code: string, iso: string) => nextDraw({ code }, new Date(iso));

it('every stream has a time or a stated reason for none, never both', () => {
  expect([...Object.keys(DRAW_TIMES), ...Object.keys(NO_TIME)].sort()).toEqual(STREAMS.map(s => s.code).sort());
  expect(Object.keys(DRAW_TIMES)).toHaveLength(21); expect(READ_ON).toBe('2026-12-15');
});
it('the draw names are the stream table\'s own, in its order; the hidden minute agrees with the printed time', () => {
  for (const [code, x] of Object.entries(DRAW_TIMES)) {
    const held = allDraws(STREAMS.find(s => s.code === code)!);
    const names = held.length ? held : ['Daily draw'];
    expect(`${code} ${names.filter(n => !x.untimed?.includes(n)).join()}`).toBe(`${code} ${x.draws.map(d => d.name).join()}`);
    for (const d of x.draws) {
      const m = /^(\d{1,2})(?::(\d\d))?\s?([ap])\.?m\.?$/i.exec(d.at)!;
      expect(`${code} ${d.name} ${(Number(m[1]) % 12 + (m[3].toLowerCase() === 'p' ? 12 : 0)) * 60 + Number(m[2] ?? 0)}`).toBe(`${code} ${d.name} ${d.min}`);
    }
  }
});
it('a zone only where the lottery writes one; "about" only where it calls the time approximate', () => {
  expect(Object.keys(DRAW_TIMES).filter(c => DRAW_TIMES[c].zone).sort()).toEqual(['FL', 'GA', 'ID', 'IN', 'KY', 'ME,NH,VT', 'NM', 'SC', 'TX', 'VA', 'WA']);
  expect(Object.keys(DRAW_TIMES).filter(c => DRAW_TIMES[c].about).sort()).toEqual(['AR', 'IN', 'KY', 'NJ', 'NM']);
  for (const c of ['OH', 'PA', 'MI', 'DC']) expect(timeAnswer(c)).not.toMatch(/\bE[SD]?T\b|Eastern/);
});
it('the answers, word for word', () => {
  expect(timeAnswer('AR')).toBe('Midday: about 12:59 p.m., Monday to Saturday. Evening: about 6:59 p.m., daily.');
  expect(timeAnswer('FL')).toBe('Midday: 1:30 p.m. ET. Evening: 9:45 p.m. ET.');
  expect(timeAnswer('WA')).toBe('8 p.m. Pacific Time, every night.');
  expect(timeAnswer('OH')).toBe('Midday: 12:29 pm. Evening: 7:29 pm; Saturday, between 7:30 p.m. and 8:00 p.m.');
  expect(timeAnswer('IN')).toBe('Evening: around 11:00 PM ET, daily.');
  expect(timeAnswer('ME,NH,VT')).toBe('Day: 1:10 PM ET, daily.');
  for (const c of Object.keys(NO_TIME)) expect(timeAnswer(c)).toBe('');
});
it('next drawing: today, then tomorrow, by the clock where the draw is held', () => {
  expect(next('FL', '2026-12-16T17:00:00Z')).toEqual({ name: 'Midday', at: '1:30 p.m. ET', when: null });     // noon Eastern, Wednesday
  expect(next('FL', '2026-12-16T18:30:00Z')).toEqual({ name: 'Evening', at: '9:45 p.m. ET', when: null });    // 1:30 exactly: the draw is being held
  expect(next('FL', '2026-12-17T03:00:00Z')).toEqual({ name: 'Midday', at: '1:30 p.m. ET', when: 'Thursday' });
  expect(next('WA', '2026-12-17T03:00:00Z')).toEqual({ name: 'Daily draw', at: '8 p.m. Pacific Time', when: null }); // 7 PM Pacific
});
it('next drawing: no Sunday draw, no Christmas midday, Ohio\'s Saturday evening', () => {
  expect(next('TX', '2026-12-20T18:00:00Z')).toEqual({ name: 'Morning', at: '10:00 a.m. CT', when: 'Monday' });      // Sunday
  expect(next('SC', '2026-12-20T15:00:00Z')).toEqual({ name: 'Evening', at: '6:59 p.m. Eastern Standard Time', when: null });
  expect(next('SC', '2026-12-25T15:00:00Z')?.name).toBe('Evening');
  expect(next('OH', '2026-12-19T20:00:00Z')).toEqual({ name: 'Evening', at: 'between 7:30 p.m. and 8:00 p.m.', when: null });
});
it('no "next" where one of the draws has no time, or none is shown', () => {
  for (const c of ['IN', 'ME,NH,VT', ...Object.keys(NO_TIME)]) expect(next(c, '2026-12-16T17:00:00Z')).toBeNull();
});
it('no build, page or screen calls a lottery site; no timer behind the line', () => {
  expect(read('site/drawTimes.ts')).not.toMatch(/fetch\(|https?:\/\/|execFile|setInterval/);
  expect(read('components/member/MemberResultsTab.tsx')).not.toMatch(/setInterval/);
});
