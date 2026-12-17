/** The phone app's Results and Track record are the web app's screens on the phone app's reads (operator, 2026-12-16). */
import fs from 'fs';
import path from 'path';
import { boardTimes, historyFrom, matchesFrom, openBoards, wholeBoards, type DrawRow, type TrackRow } from '@/lib/phoneMemberRows';
import { appGame, appPath, appWords, setLocalSource } from '@/lib/memberSource';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const D = '2026-12-08', NUM = ['012', '345', '678', '129', '456', '788'];
const set = (d: string) => `{${d.split('').sort().join(',')}}`;
const board = (scope: string, at: string, date = D): TrackRow[] => NUM.map((n, i) => ({ slate_date: date, scope, rank: i + 1, posted_order: n, combo_set: set(n), created_at: at }));
const draw = (jurisdiction: string, session: 'midday' | 'evening', result_digits: string, created_at = '2026-12-09T03:00:00Z'): DrawRow => ({ date_et: D, jurisdiction, game: null, session, result_digits, comboset_sorted: set(result_digits), created_at });
const ON_TIME = '2026-12-08T12:50:00Z', LATE = '2026-12-09T18:21:00Z', AFTER = Date.parse('2026-12-10T15:00:00Z');

describe('the phone app works the record out by the web rules', () => {
  test('exact order is straight, any order is box, and the same draw on two boards is two matches', () => {
    const m = matchesFrom([...board('allday', ON_TIME), ...board('midday', ON_TIME)], [draw('FL', 'midday', '345'), draw('GA', 'evening', '543')], true, AFTER);
    expect(m.map(x => `${x.scope} ${x.jurisdiction} ${x.match_type}`).sort()).toEqual(['allday FL straight', 'allday GA box', 'midday FL straight']);
  });
  test('two draws of one state in one part of the day are two matches', () => {
    expect(matchesFrom(board('allday', ON_TIME), [draw('TX', 'midday', '345'), draw('TX', 'midday', '453')], true, AFTER)).toHaveLength(2);
  });
  test('a late board counts and tells its time; a board there by 8:30 AM is not listed; with no answer from the rule nothing is said of it', () => {
    const draws = [draw('FL', 'midday', '345', '2026-12-09T18:19:00Z')];
    expect(matchesFrom(board('midday', LATE), draws, true, AFTER)).toHaveLength(1);
    expect(boardTimes(board('midday', LATE))).toEqual([{ slate_date: D, scope: 'midday', board_set_at: LATE }]);
    expect(boardTimes(board('midday', ON_TIME))).toEqual([]);
    const l = [{ slate_date: D, scope: 'midday', board_set_at: LATE, after_draw: true, late_draws: ['FL|midday'], no_marks: true }];
    expect(boardTimes(board('midday', LATE), l)[0]).toMatchObject({ after_draw: true, late_draws: ['FL|midday'], no_marks: true });
    expect(matchesFrom(board('midday', LATE), draws, true, AFTER, l)).toEqual([]);   // 1c: no mark at all
  });
  test('five places, or two orders in one place, are not a board', () => {
    expect(wholeBoards(board('midday', ON_TIME).slice(1))).toEqual([]);
    expect(wholeBoards([...board('midday', ON_TIME), { ...board('midday', ON_TIME)[0], posted_order: '210' }])).toEqual([]);
  });
  test('Free: a covered board gives its matched number without a place and nothing else', () => {
    const noon = Date.parse('2026-12-08T18:00:00Z');   // 1 PM: the Midday board opens to Free at 4:30 PM
    const rows = board('midday', ON_TIME), draws = [draw('FL', 'midday', '345')];
    expect(openBoards(rows, false, noon)).toEqual([]);
    expect(openBoards(rows, true, noon)).toHaveLength(6);
    const m = matchesFrom(rows, draws, false, noon);
    expect(m).toHaveLength(1); expect(m[0]).toMatchObject({ rank: null, posted_order: '345' });
  });
  test('Free holds 45 days, Pro the whole record', () => {
    expect(historyFrom(false, '2026-12-16')).toBe('2026-11-01'); expect(historyFrom(true, '2026-12-16')).toBe('2026-04-09');
  });
});

describe('one screen for both apps', () => {
  test('the phone app draws the web screens, and the member web build has neither the phone routes nor its table reads', () => {
    expect(read('app/(tabs)/results/index.tsx')).toContain("from '@/components/member/MemberResultsTab'");
    expect(read('app/track-record.tsx')).toContain("from '@/components/member/MemberRecord'");
    for (const f of ['app/number.tsx', 'app/draws.tsx']) { expect(read('metro.config.js')).toContain(`'${f}'`); expect(read('lib/webMember.ts')).toContain(`'${f}'`); }
    for (const f of fs.readdirSync(path.join(__dirname, '../components/member'))) expect(read('components/member/' + f)).not.toMatch(/phoneMember|PhoneMember/);
  });
  test('links land on the phone app’s own screens, and are untouched in the web app', () => {
    setLocalSource(null); expect(appPath('/slates')).toBe('/slates');
    setLocalSource({ session: {} as never, answer: async () => null, home: async () => null, setHome: async () => {} });
    expect([appPath('/slates'), appPath('/home'), appPath('/check?n=123'), appPath('/results/all')]).toEqual(['/(tabs)/explore', '/(tabs)', '/draws?n=123', '/results/all']);
    setLocalSource(null);
  });
  test('the phone app names no game and no lottery; the web app keeps its words', () => {
    const { RESULTS_COPY: R } = require('../constants/memberResultsCopy');
    expect(Object.values(R.phone).join(' ')).not.toMatch(/pick ?3|lotter|ticket|win/i);
    setLocalSource(null); expect(appGame('Pick 3')).toBe('Pick 3'); expect(appWords(R.title, R.phone.title)).toBe('Pick 3 Results');
    for (const f of ['MemberResultsTab.tsx', 'MemberResultsAll.tsx', 'ResultsParts.tsx']) expect(read('components/member/' + f).replace(/appGame\(stream\.game\)|appWords\([^)]*\)/g, '')).not.toMatch(/stream\.game|R\.title\b|R\.allH|R\.cols\.lottery|\{R\.foot\}/);
  });
  test('the verify reel reads the marks of the record screen, and the public cut proves every number tile masked', () => {
    const rig = read('scripts/render-verification-reel.ts'), screen = read('components/member/MemberRecord.tsx');
    for (const m of ['trDay', 'trRow', 'trNumber']) expect(screen).toContain(m);
    expect(rig).toContain('dataset.trDay'); expect(rig).toContain('dataset.trRow');
    expect(rig).toMatch(/if \(!held\.length\) bad\.push/); expect(rig).toContain("'number tile: ");
  });
});
