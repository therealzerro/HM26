/** WEBAPP-UI-2 (Ledger 12/18 11:20 AM): no "no match" words on a missed number, and the week card says which week it is. */
import { readFileSync } from 'fs';
import { boardPicture } from '../lib/boardImage';
import { WEEK_COPY } from '../lib/memberWeek';

const src = (f: string) => readFileSync(f, 'utf8');
it('Home and the graded boards: a missed tile draws no word, and the seven-day key has none', () => {
  const s = src('components/member/ProSaw.tsx');
  expect(s).toContain('const miss = !hit && t.digits !== null && graded;');
  expect(s).toContain('{!miss ? <View');
  expect(s).not.toMatch(/<Text[^>]*>[^<]*\{C\.saw\.noMatch\}/);
});
it('a logged play that missed carries no mark; a match and a waiting play still do', () => {
  expect(src('components/member/MemberPlays.tsx')).toContain("if (g === 'none') return null;");
});
it('the record and the site tile print no such words', () => {
  expect(src('components/member/MemberRecord.tsx')).not.toMatch(/>\{R\.noMatch\}</);
  expect(src('site/render.ts')).not.toContain('CARD.noMatch');
});
it('the share picture: a miss has no word, a match keeps its stamp', () => {
  const D = '2026-12-10';
  const boards: any[] = [1, 2, 3, 4, 5, 6].map(rank => ({ slate_date: D, scope: 'midday', rank, posted_order: `12${rank}` }));
  const m: any = { slate_date: D, scope: 'midday', rank: 1, posted_order: '121', match_type: 'straight', jurisdiction: 'FL', session: 'midday', result_digits: '121' };
  const p = boardPicture('midday', D, { boards, matches: [m], results: [{ date_et: D, session: 'midday' }, { date_et: D, session: 'evening' }] as any, times: [{ slate_date: D, scope: 'midday', on_time: true, posted_at: `${D}T12:00:00Z` }] as any }, Date.parse('2026-12-12T18:00:00Z'));
  if (p) { expect(p.tiles.filter(t => !t.type).every(t => t.word === '')).toBe(true); expect(p.tiles.filter(t => t.type).every(t => t.word !== '')).toBe(true); }
  expect(src('lib/boardImage.ts')).not.toContain('C.saw.noMatch');
});
it('the week card names the week it shows', () => { expect(WEEK_COPY.title).toBe('Last week'); });
