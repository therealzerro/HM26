/** CTA-2 item 11: the member's own week. Counts only, no money; Free is sent nothing about a match. */
import { readFileSync } from 'fs';
import { join } from 'path';
import { WEEK_COPY as W, weekShows, type MemberWeek } from '../lib/memberWeek';
import { LADDER } from '../constants/ladder';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');
const PRO: MemberWeek = { pro: true, from: '2026-12-07', to: '2026-12-13', plays: 6, state: 'FL', straight: 1, any_order: 2, waiting: 1, tracked: 3, draws: [{ tracked: '580', date: '2026-12-11', stream: 'FL', session: 'evening', digits: '058' }] };

it('the words, with their own counts', () => {
  expect(W.plays(PRO)).toBe('6 plays logged in Florida'); expect(W.plays({ ...PRO, plays: 1, state: null })).toBe('1 play logged'); expect(W.plays({ ...PRO, plays: 0 })).toBe('0 plays logged');
  expect([W.straight(1), W.any(2), W.waiting(1), W.waiting(2)]).toEqual(['1 straight match', '2 any-order matches', '1 play waits for a result.', '2 plays wait for a result.']);
  expect([W.tracked(0), W.tracked(1), W.tracked(3)]).toEqual(['None of your tracked numbers was drawn.', 'Your tracked numbers were drawn once:', 'Your tracked numbers were drawn 3 times:']);
  expect(W.draw(PRO.draws![0])).toBe('580: Florida Evening drew 058, Fri, Dec 11');
  const all = [W.title, W.note, W.locked, W.tracked(2), W.waiting(2)].join(' ');
  expect(all).not.toMatch(/\$|\b(spent|won|win|cost|paid|bet|lucky|due|likelier)\b/i);
});
it('no card when there is nothing to say; Free only with plays of their own', () => {
  expect([weekShows(null), weekShows({ ...PRO, plays: 0, tracked: 0 }), weekShows({ ...PRO, plays: 0 }), weekShows(PRO)]).toEqual([false, false, true, true]);
  expect([weekShows({ pro: false, from: PRO.from, to: PRO.to, plays: 0, state: null }), weekShows({ pro: false, from: PRO.from, to: PRO.to, plays: 2, state: 'FL' })]).toEqual([false, true]);
});
it('the server sends Free no grade and no tracked draw; no money anywhere; the member only', () => {
  const sql = read('supabase/migrations/2026_12_17_cta2_week.sql'), free = sql.slice(sql.indexOf('IF NOT v_pro THEN'), sql.indexOf('END IF;', sql.indexOf('IF NOT v_pro THEN')));
  expect(free).not.toMatch(/straight|any_order|waiting|draws|tracked/);
  expect(sql).toContain('REVOKE ALL ON FUNCTION public.member_week() FROM PUBLIC, anon;');
  expect(sql.match(/FROM public\.member_plays p WHERE p\.user_id = me/g)).toHaveLength(2);
  expect(LADDER.logDays).toBe(7);
});
it('at the top of My Numbers all week, on Home on Mondays', () => {
  expect(read('components/member/MemberNumbers.tsx')).toContain('<WeekCard />'); expect(read('components/member/MemberHome.tsx')).toContain('<WeekCard mondayOnly />');
});
