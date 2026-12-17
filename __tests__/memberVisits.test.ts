/** P5 (Ledger 2026-12-15 4:26 PM): first visit and return. */
import fs from 'fs';
import path from 'path';
import { gradedSince, nextVisits, parseVisits, showFirstLine, showHomeLine } from '@/lib/memberVisits';
import { HOME_COPY } from '@/constants/memberHomeCopy';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const board = (slate_date: string, scope: 'allday' | 'midday' | 'evening') => Array.from({ length: 6 }, () => ({ slate_date, scope }));

it('one visit a day; a morning is a day opened before noon', () => {
  const a = nextVisits(null, '2026-12-15', 20 * 60); expect(a).toMatchObject({ days: 1, mornings: 0, prev: null });
  expect(nextVisits(a, '2026-12-15', 21 * 60)).toBe(a);
  const b = nextVisits(a, '2026-12-17', 9 * 60); expect(b).toMatchObject({ days: 2, mornings: 1, prev: '2026-12-15' });
  expect(nextVisits(b, '2026-12-17', 10 * 60)).toBe(b); expect(nextVisits(b, '2026-12-17', 15 * 60)).toBe(b);
  expect(nextVisits(b, '2026-12-16', 9 * 60)).toBe(b); // a clock that went back changes nothing
});
it('a damaged store is a first visit, never an error', () => { for (const r of [null, '', '{', '[]', '{"day":"x"}', '{"day":"2026-12-15","prev":null,"days":-1,"mornings":0}']) expect(parseVisits(r)).toBeNull(); });
it('boards graded: from the last day here to yesterday, whole boards, never today', () => {
  const rows = [...board('2026-12-14', 'allday'), ...board('2026-12-15', 'allday'), ...board('2026-12-15', 'evening'), ...board('2026-12-16', 'allday'), ...board('2026-12-17', 'allday')];
  expect(gradedSince(rows, '2026-12-15', '2026-12-17', '2026-11-18')).toBe(3);
  expect(gradedSince(rows, null, '2026-12-17', '2026-11-18')).toBeNull();
  expect(gradedSince(rows, '2026-10-01', '2026-12-17', '2026-11-18')).toBeNull(); // longer than what is loaded: say nothing
  expect(gradedSince([], '2026-12-15', '2026-12-17', '2026-11-18')).toBeNull();
});
it('the lines show only when they are true', () => {
  const one = nextVisits(null, '2026-12-15', 540), two = nextVisits(one, '2026-12-16', 540);
  expect([showFirstLine(one, 'allday', false), showFirstLine(one, 'evening', false), showFirstLine(one, 'midday', false), showFirstLine(one, 'allday', true), showFirstLine(two, 'allday', false)]).toEqual([true, true, false, false, false]);
  expect([showHomeLine(one, true, false), showHomeLine(two, true, false), showHomeLine(two, false, false), showHomeLine(two, true, true), showHomeLine({ ...two, homeLineGone: true }, true, false)]).toEqual([false, true, false, false, false]);
});
it('Ledger\'s words; Mornings is on Account only; nothing about a streak or losing it', () => {
  expect(HOME_COPY.visit).toMatchObject({ first: "We grade these after tonight's draws.", homeScreen: 'Add HitMaster to your home screen', since: 'Since you were last here: {n} boards graded.', mornings: 'Mornings: {n}' });
  expect(read('components/member/MemberAccount.tsx')).toContain('visit.mornings'); expect(read('components/member/MemberHome.tsx')).not.toContain('visit.mornings');
  expect(JSON.stringify(HOME_COPY.visit)).not.toMatch(/streak|lose|freeze|keep it|🔥/i);
  expect(read('lib/memberVisits.ts')).not.toMatch(/fetch\(|rpc/);
});
it('first sign-in goes to the state picker, then Home', () => {
  expect(read('lib/memberSignedIn.ts')).toContain("router.replace('/my-account?first=1'");   // 8c: the after-sign-in steps moved here, shared with the typed code expect(read('components/member/MemberAccount.tsx')).toContain("if (first === '1') { router.replace(MEMBER_HOME");
});
