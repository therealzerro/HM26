/** MKT-108 M5 stage 3 — what the member home draws from what the server returned. */
import { readFileSync } from 'fs';
import { join } from 'path';
import { boardState, easternClock, freeReleased, sortMatches, type BoardRow, type MatchRow } from '../lib/memberData';
import { HOME_COPY } from '../constants/memberHomeCopy';
import { MEMBER_BUILD_EXCLUDED_ROUTES, MEMBER_ONLY_ROUTES } from '../lib/webMember';

const at = (et: string) => Date.parse(`2026-12-14T${et}:00-05:00`);
const six = (scope: any, date = '2026-12-14'): BoardRow[] => [1, 2, 3, 4, 5, 6].map(rank => ({ slate_date: date, scope, rank, posted_order: `12${rank}`, combo_set: `{1,2,${rank}}`, board_set_at: `${date}T12:00:00Z` }));

describe('the Free release clock (display mirror of site_board_released)', () => {
  it('reads the Eastern clock', () => expect(easternClock(at('08:44'))).toEqual({ date: '2026-12-14', minutes: 8 * 60 + 44 }));
  it('All-Day 8:45 AM, Midday 4:30 PM, Evening 8:30 AM the next day', () => {
    expect(freeReleased('allday', '2026-12-14', at('08:44'))).toBe(false);
    expect(freeReleased('allday', '2026-12-14', at('08:45'))).toBe(true);
    expect(freeReleased('midday', '2026-12-14', at('16:29'))).toBe(false);
    expect(freeReleased('midday', '2026-12-14', at('16:30'))).toBe(true);
    expect(freeReleased('evening', '2026-12-14', at('23:59'))).toBe(false);
    expect(freeReleased('evening', '2026-12-14', Date.parse('2026-12-15T08:29:00-05:00'))).toBe(false);
    expect(freeReleased('evening', '2026-12-14', Date.parse('2026-12-15T08:30:00-05:00'))).toBe(true);
  });
});

describe('boardState', () => {
  it('draws a board only when the server sent all six, in rank order', () => {
    const st = boardState('allday', '2026-12-14', [...six('allday')].reverse(), false, at('09:00'));
    expect(st.kind).toBe('open');
    expect((st as any).picks.map((p: BoardRow) => p.rank)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(boardState('allday', '2026-12-14', six('allday').slice(0, 5), true, at('09:00')).kind).toBe('none');
  });
  it('Free: covered before release, never from rows of another board or day', () => {
    expect(boardState('midday', '2026-12-14', six('allday'), false, at('09:00'))).toEqual({ kind: 'covered' });
    expect(boardState('evening', '2026-12-14', six('allday'), false, at('20:00'))).toEqual({ kind: 'covered' });
    expect(boardState('allday', '2026-12-14', six('allday', '2026-12-13'), false, at('08:00'))).toEqual({ kind: 'covered' });
  });
  it('after release, or for Pro, an absent board is "not posted", not "covered"', () => {
    expect(boardState('midday', '2026-12-14', [], false, at('17:00'))).toEqual({ kind: 'none' });
    expect(boardState('evening', '2026-12-14', [], true, at('07:00'))).toEqual({ kind: 'none' });
    expect(boardState('midday', '2026-12-14', six('midday'), true, at('07:00')).kind).toBe('open');
  });
});

describe('matches and copy', () => {
  it('orders matches by board, rank, stream', () => {
    const r = (scope: any, rank: number, j: string): MatchRow => ({ slate_date: '2026-12-14', scope, rank, posted_order: '123', jurisdiction: j, session: 'midday', result_digits: '123', match_type: 'straight' });
    expect(sortMatches([r('evening', 1, 'FL'), r('allday', 3, 'TX'), r('allday', 3, 'FL'), r('allday', 1, 'NY')]).map(x => `${x.scope}${x.rank}${x.jurisdiction}`)).toEqual(['allday1NY', 'allday3FL', 'allday3TX', 'evening1FL']);
  });
  it('the draft copy names only Free and Pro and makes no likelihood or count claim', () => {
    const all = JSON.stringify(HOME_COPY);
    expect(all).not.toMatch(/Seeker|Oracle|Mystic/);
    expect(all).not.toMatch(/\bwin|lucky|jackpot|payout|\bbet\b|guarantee|predict|\bhot\b|overdue|\bdue\b|optimal|\bbest\b|more likely to/i);
    expect(HOME_COPY.equal).toContain('equally likely');
  });
});

describe('the member home in the build', () => {
  const root = join(__dirname, '..');
  it('replaces the classic Home and the Profile tab in the member build, and exists nowhere else', () => {
    expect(MEMBER_BUILD_EXCLUDED_ROUTES).toEqual(expect.arrayContaining(['app/(tabs)/index.tsx', 'app/(tabs)/account.tsx']));
    expect([...MEMBER_ONLY_ROUTES]).toEqual(['app/(tabs)/home.tsx']);
    const metro = readFileSync(join(root, 'metro.config.js'), 'utf8');
    expect(metro).toContain("const MEMBER_ONLY_ROUTES = ['app/(tabs)/home.tsx'];");
    expect(metro).toMatch(/EXPO_PUBLIC_WEB_MEMBER !== '1'\) \{\s*for \(const f of MEMBER_ONLY_ROUTES\)/);
  });
  it('reads boards and matches only through the member functions, with no direct table read', () => {
    const home = readFileSync(join(root, 'components/member/MemberHome.tsx'), 'utf8');
    const data = readFileSync(join(root, 'lib/memberData.ts'), 'utf8');
    expect(home).not.toMatch(/fetchFromSupabase|rest\/v1|useSnapshot|useAuth/);
    expect(data.match(/rest\/v1\/[a-z_/]+/g)).toEqual(['rest/v1/rpc/']);
    expect(home).not.toMatch(/BudgetPlanner|energy|TrialOffer|Onboarding/); // held for the wording review / ruled out
  });
});
