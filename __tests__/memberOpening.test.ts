/** OPEN-TIMES-1 part A: what a member sees before a board opens, and the moment it does. */
import fs from 'fs';
import path from 'path';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { opensAt } from '@/constants/openTimes';
import { boardState, type BoardRow, type BoardState, type Scope } from '@/lib/memberData';
import { agoMinutes, countdown, firstOpening, nextOpening, showsOpening } from '@/lib/memberOpening';
import { coveredScores, openBoards, tripleAnswer, type TrackRow } from '@/lib/phoneMemberRows';
import { tickerLines } from '@/lib/memberTicker';

const D = '2026-12-20', at = (t: string, d = D) => Date.parse(`${d}T${t}:00-05:00`), read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const covered: BoardState = { kind: 'covered' }, S: Scope[] = ['allday', 'midday', 'evening'];
const rows = (scope: Scope): TrackRow[] => [1, 2, 3, 4, 5, 6].map(r => ({ slate_date: D, scope, rank: r, posted_order: `78${r}`, combo_set: '', created_at: `${D}T06:00:00Z`, energy_score: 90 + r }));
const all = S.flatMap(rows);

it('the words are Ledger\'s, the times the clock file\'s', () => {
  expect([C.opening.free, C.opening.pro, C.opening.both]).toEqual(["Today's boards open at 9:30 AM in the app.", "Today's boards open at 8:30 AM in the app.", 'Pro: 8:30 AM · Free: 9:30 AM']);
  expect(C.learn.find(x => x.h === 'When each board opens')!.p[0]).toBe('Pro: all three boards at 8:30 AM. Free: the All-Day board at 9:30 AM.');
  expect(JSON.stringify([C.opening, C.learn])).not.toMatch(/8:45|4:30 PM|\b(edge|due|hot|cold|lucky|win)/i);
});
it('the countdown stands for a closed board until it opens: every board for Pro, the All-Day board for Free', () => {
  for (const s of S) expect([s, showsOpening(covered, 'before', s, true, D, at('08:29')), showsOpening(covered, 'before', s, false, D, at('09:29'))]).toEqual([s, true, s === 'allday']);
  expect(showsOpening(covered, 'notYet', 'allday', false, D, at('07:00'))).toBe(true);      // nothing stored yet: the time is still the time
  expect(showsOpening(covered, 'notYet', 'allday', false, D, at('09:31'))).toBe(false);     // past the time and still not stored: "not posted yet"
  expect(showsOpening(covered, 'before', 'allday', false, D, at('09:31'))).toBe(true);      // stored, the read is on its way: "Opening now"
  expect(showsOpening(covered, 'noBoard', 'allday', false, D, at('07:00'))).toBe(false);
  expect(showsOpening({ kind: 'open', picks: [] }, null, 'allday', true, D, at('07:00'))).toBe(false);
});
it('it runs to the opening and the page looks again then', () => {
  expect(firstOpening(false, D)).toBe(at('09:30')); expect(firstOpening(true, D)).toBe(at('08:30'));
  expect(nextOpening(false, at('09:00'))).toBe(at('09:30')); expect(nextOpening(false, at('09:30'))).toBe(at('17:00')); expect(nextOpening(false, at('17:00'))).toBe(at('09:30', '2026-12-21'));
  expect(nextOpening(true, at('12:00'))).toBe(at('08:30', '2026-12-21'));
  expect([countdown(3_729_000), countdown(725_000), countdown(8_001), countdown(-5)]).toEqual(['1:02:09', '12:05', '0:09', '0:00']);
  for (const f of ['MemberHome', 'MemberSlates', 'MemberResultsAll']) expect([f, read(`components/member/${f}.tsx`).includes('useBoardClock(state ? !!state.access.pro : null')]).toEqual([f, true]);
});
it('the count: tier, board, whole minutes since it opened; never before, never another day', () => {
  expect([agoMinutes(false, D, 'allday', at('09:29')), agoMinutes(false, D, 'allday', at('09:42')), agoMinutes(true, D, 'evening', at('08:30')), agoMinutes(true, '2026-12-19', 'allday', at('09:42'))]).toEqual([null, 12, 0, null]);
  expect(read('components/member/Opening.tsx')).toContain("countVisitEvent('board_open_view', { tier: tierOf(pro), board: scope, min: String(min) })");
});
it('the phone app answers as the server does: one minute before and after each opening, scores only while closed', () => {
  const pick = (pro: boolean, s: Scope, ms: number) => [openBoards(all, pro, ms).filter(b => b.scope === s).length, coveredScores(all, pro, D, ms).filter(b => b.scope === s).length];
  for (const pro of [true, false]) for (const s of S) { const t = opensAt(pro ? 'pro' : 'free', D, s); expect([pro, s, pick(pro, s, t - 60_000), pick(pro, s, t + 60_000)]).toEqual([pro, s, [0, 6], [6, 0]]); }
  expect(JSON.stringify(coveredScores(all, false, D, at('07:00')))).not.toContain('78');
  expect(coveredScores(all, false, D, at('07:00')).filter(x => x.scope === 'allday').map(x => x.energy_score)).toEqual([91, 92, 93, 94, 95, 96]);
  expect(tripleAnswer(all, true, D, at('08:29'))).toEqual({ n: null }); expect(tripleAnswer(all, true, D, at('08:31')).n).toBe(6);
});
it('no line says Pro has a board before Pro has it', () => {
  const m = ['FL', 'GA', 'OH'].map(jurisdiction => ({ slate_date: '2026-12-19', scope: 'allday', rank: 1, posted_order: '123', jurisdiction, session: 'midday', result_digits: '123', match_type: 'straight' })) as never;
  const l = (now: number) => tickerLines({ pro: false, today: D, now, matches: m, boards: [], times: [], states: [], results: [], triples: [], written: { midday: 'written' } }).filter(x => x.tone === 'board').length;
  expect([l(at('08:29')), l(at('08:31'))]).toEqual([0, 1]);
  expect(boardState('allday', D, [] as BoardRow[], true, at('08:29'))).toEqual({ kind: 'covered' });
});
