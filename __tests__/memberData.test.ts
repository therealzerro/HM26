/** MKT-108 M5 stage 3 — what the member home draws from what the server returned. */
import { readFileSync } from 'fs';
import { join } from 'path';
import { addDays, boardState, byDateDesc, clampDate, easternClock, fmtDay, freeReleased, frequencyRows, getPatternFrequency, latestByPart, proofMatch, numberPath, parseNumberAsk, readingPct, sortMatches, threeDigits, waitingLine, type BoardRow, type MatchRow } from '../lib/memberData';
import { HOME_COPY } from '../constants/memberHomeCopy';
import { BUDGET_COPY } from '../constants/memberBudgetCopy';
import { ACCOUNT_EXTRA_COPY } from '../constants/memberAccountCopy';
import { onlyStates, parseStates } from '../lib/myStates';
import { equalSplit, fmtMoney, parseMoney, totals } from '../lib/budgetPlan';
import { MAX_NUMBERS, addNumbers, drawsFor, parseList, removeNumber } from '../lib/myNumbers';
import { activityOf, parseLists } from '../lib/numberBook';

const at = (et: string) => Date.parse(`2026-12-14T${et}:00-05:00`);
const six = (scope: any, date = '2026-12-14'): BoardRow[] => [1, 2, 3, 4, 5, 6].map(rank => ({ slate_date: date, scope, rank, posted_order: `12${rank}`, combo_set: `{1,2,${rank}}`, board_set_at: `${date}T12:00:00Z` }));

describe('the Free release clock (display mirror of site_board_released)', () => {
  it('reads the Eastern clock', () => expect(easternClock(at('08:44'))).toEqual({ date: '2026-12-14', minutes: 8 * 60 + 44 }));
  it('All-Day 9:30 AM, Midday 5:00 PM, Evening 9:30 AM the next day', () => {
    expect(freeReleased('allday', '2026-12-14', at('09:29'))).toBe(false);
    expect(freeReleased('allday', '2026-12-14', at('09:30'))).toBe(true);
    expect(freeReleased('midday', '2026-12-14', at('16:59'))).toBe(false);
    expect(freeReleased('midday', '2026-12-14', at('17:00'))).toBe(true);
    expect(freeReleased('evening', '2026-12-14', at('23:59'))).toBe(false);
    expect(freeReleased('evening', '2026-12-14', Date.parse('2026-12-15T09:29:00-05:00'))).toBe(false);
    expect(freeReleased('evening', '2026-12-14', Date.parse('2026-12-15T09:30:00-05:00'))).toBe(true);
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
  it('OPEN-TIMES-1: Pro waits too; a few minutes after the opening an absent board is "not posted", not "covered"', () => {
    expect(boardState('midday', '2026-12-14', [], false, at('17:02'))).toEqual({ kind: 'covered' });   // the new read is on its way
    expect(boardState('midday', '2026-12-14', [], false, at('17:03'))).toEqual({ kind: 'none' });
    expect(boardState('evening', '2026-12-14', [], true, at('07:00'))).toEqual({ kind: 'covered' });
    expect(boardState('evening', '2026-12-14', [], true, at('08:33'))).toEqual({ kind: 'none' });
    expect(boardState('midday', '2026-12-14', six('midday'), true, at('08:31')).kind).toBe('open');
  });
});

describe('matches and copy', () => {
  it('orders matches by board, rank, stream', () => {
    const r = (scope: any, rank: number, j: string): MatchRow => ({ slate_date: '2026-12-14', scope, rank, posted_order: '123', jurisdiction: j, session: 'midday', result_digits: '123', match_type: 'straight' });
    expect(sortMatches([r('evening', 1, 'FL'), r('allday', 3, 'TX'), r('allday', 3, 'FL'), r('allday', 1, 'NY')]).map(x => `${x.scope}${x.rank}${x.jurisdiction}`)).toEqual(['allday1NY', 'allday3FL', 'allday3TX', 'evening1FL']);
  });
  it('the draft copy names only Free and Pro and makes no likelihood or count claim', () => {
    const flat = (o: any): string[] => (typeof o === 'string' ? [o] : Object.values(o).flatMap(flat));
    const all = flat(HOME_COPY).join(' | ');
    expect(all).not.toMatch(/Seeker|Oracle|Mystic/);
    expect(all).not.toMatch(/\bwin|lucky|jackpot|payout|\bbet\b|guarantee|\bhot\b|overdue|\bdue\b|optimal|\bbest\b/i);
    // "more likely to" appears only inside Ledger's denial (rulings item 8), never as a claim.
    expect(all.replace(/does not make (?:any combination|it) more likely to draw/gi, '')).not.toMatch(/more likely/i);
    expect(HOME_COPY.readings.dgc).toBe('Draw spacing'); // rulings item 9
    expect(all).not.toMatch(/one a day|1 a day|used today's check/i); // the limit was dropped for launch (Ledger ruling 3)
    expect(HOME_COPY.foot).toBe('Every combination is equally likely on every draw. A board is what we post, not a prediction.');
    expect(all.match(/predict/gi)).toHaveLength(1); // only Ledger's foot line, as a denial
    expect(all).not.toMatch(/\b(cold|pressure|streak|trend|odds|edge|favored|strong|weak|prime|lock|sure|top|winner|energy|verdict)\b/i); // wording rules B1–B3
    expect([...HOME_COPY.posted]).toEqual(['1st', '2nd', '3rd', '4th', '5th', '6th']); // B4
  });
});

describe('the waiting line for a board of today that is not on the screen (rulings item 1)', () => {
  it('Free: written and waiting says the release time; not written says not posted yet; too late says none', () => {
    expect(waitingLine({ kind: 'covered' }, 'written')).toBe('before');
    expect(waitingLine({ kind: 'covered' }, 'open')).toBe('notYet');
    expect(waitingLine({ kind: 'covered' }, 'closed')).toBe('noBoard');
    expect(waitingLine({ kind: 'covered' }, undefined)).toBe('before'); // older server: the release clock alone
  });
  it('after release, or for Pro: not posted yet only while one can still be posted', () => {
    expect(waitingLine({ kind: 'none' }, 'open')).toBe('notYet');
    expect(waitingLine({ kind: 'none' }, 'closed')).toBe('noBoard');
    expect(waitingLine({ kind: 'none' }, 'written')).toBe('noBoard');
    expect(waitingLine({ kind: 'none' }, undefined)).toBe('noBoard');
  });
});

describe("the home's Yesterday line and state card", () => {
  const r = (scope: any, rank: number, j: string, type: any, session: any = 'midday', date = '2026-12-13'): MatchRow => ({ slate_date: date, scope, rank, posted_order: '123', jurisdiction: j, session, result_digits: '123', match_type: type });
  it('follows the site proof-line rule: All-Day only, exact order first, then posted place, stream, part of day', () => {
    expect(proofMatch([r('allday', 1, 'TX', 'box'), r('allday', 4, 'NY', 'straight'), r('allday', 4, 'FL', 'straight'), r('midday', 1, 'AZ', 'straight')], '2026-12-13')).toMatchObject({ rank: 4, jurisdiction: 'FL' });
    expect(proofMatch([r('midday', 1, 'AZ', 'straight')], '2026-12-13')).toBeNull();
    expect(proofMatch([r('allday', 1, 'AZ', 'straight', 'midday', '2026-12-12')], '2026-12-13')).toBeNull();
  });
  it('takes the newest result of each part of the day', () => {
    const h = (date_et: string, session: any, d: string) => ({ date_et, jurisdiction: 'FL', game: 'Pick 3', session, result_digits: d, comboset_sorted: '' });
    const l = latestByPart([h('2026-12-12', 'midday', '111'), h('2026-12-13', 'midday', '222'), h('2026-12-12', 'evening', '333')]);
    expect(l.midday?.result_digits).toBe('222'); expect(l.evening?.result_digits).toBe('333');
  });
});

describe('dates and the history window', () => {
  it('steps days and keeps a requested date inside the window', () => {
    expect(addDays('2026-12-14', -1)).toBe('2026-12-13');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(clampDate('2026-11-20', '2026-10-30', '2026-12-14')).toBe('2026-11-20');
    expect(clampDate('2026-04-09', '2026-10-30', '2026-12-14')).toBe('2026-10-30'); // Free asking past its 45 days
    expect(clampDate('2027-01-01', '2026-10-30', '2026-12-14')).toBe('2026-12-14');
    for (const bad of [null, undefined, '', 'x', '2026-13-40', "2026-12-01'--"]) expect(clampDate(bad as any, '2026-10-30', '2026-12-14')).toBe('2026-12-14');
    expect(fmtDay('2026-12-14')).toBe('Dec 14, 2026');
  });
  it('groups rows by date, newest first', () => {
    expect(byDateDesc([{ d: '2026-12-01', n: 1 }, { d: '2026-12-03', n: 2 }, { d: '2026-12-01', n: 3 }], r => r.d).map(g => [g.date, g.rows.map(r => r.n)])).toEqual([['2026-12-03', [2]], ['2026-12-01', [1, 3]]]);
  });
});

describe('Check a number', () => {
  const root = join(__dirname, '..');
  it('sends only three digits', () => {
    expect(threeDigits(' 127 ')).toBe('127'); expect(threeDigits('007')).toBe('007');
    for (const bad of ['', '12', '1234', '12a', '1 2', "1'7"]) expect(threeDigits(bad)).toBeNull();
    expect(readingPct(0.426)).toBe(43); expect(readingPct(1)).toBe(100); expect(readingPct(87)).toBe(87); expect(readingPct(-1)).toBe(0);
  });
  it('carries the ruled lines, and no verdict or advice (rules B1, B2)', () => {
    expect(HOME_COPY.scoreLabel).toBe('ZK6 score');
    expect(HOME_COPY.scoreNote).toBe('A ZK6 score describes how a combination sits in past draws. It does not measure how likely it is to be drawn.');
    expect(HOME_COPY.onBoard).toBe("On today's {board} board");
    expect(HOME_COPY.notOnBoards).toBe('Not on a board open to you today.');
    const src = readFileSync(join(root, 'components/member/MemberCheck.tsx'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(src).not.toMatch(/verdict|recommend|consider|skip|keep|drop|times_drawn|draws_since/i);
  });
  it('the server speaks only about boards the member may see, and gives stored readings only for those', () => {
    const sql = readFileSync(join(root, 'supabase/migrations/2026_12_14_mkt108_m5c_member_signal_check.sql'), 'utf8');
    expect(sql).toContain('FROM public.member_boards(v_today, v_today) b WHERE b.combo_set = v_set');
    expect(sql).toMatch(/IF v_scope IS NOT NULL THEN\s+SELECT x\.signal_box/);
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.member_signal_check(text) FROM PUBLIC, anon;');
    expect(sql.indexOf('member_signal_check_use()')).toBeLessThan(sql.indexOf('FROM public.member_boards')); // counted before anything is read
  });
});

describe('My numbers', () => {
  const root = join(__dirname, '..');
  it('keeps only well-formed, unique entries from whatever was stored', () => {
    expect(parseList(null)).toEqual([]); expect(parseList('not json')).toEqual([]); expect(parseList('{"a":1}')).toEqual([]);
    expect(parseList(JSON.stringify([{ digits: '127', note: 'x', added: '2026-12-14' }, { digits: '127' }, { digits: '12' }, { digits: 'abc' }, null, { digits: '007', note: 5 }])))
      .toEqual([{ digits: '127', note: 'x', added: '2026-12-14' }, { digits: '007', note: '', added: '' }]);
    expect(parseList(JSON.stringify(Array.from({ length: 400 }, (_, i) => ({ digits: String(i).padStart(3, '0') }))))).toHaveLength(MAX_NUMBERS);
  });
  it('adds newest first, skips repeats and bad input, and removes', () => {
    const a = addNumbers([], ['482', '917', '482', '9x7'], '2026-12-14');
    expect(a.added).toBe(2); expect(a.list.map(x => x.digits)).toEqual(['482', '917']);
    const b = addNumbers(a.list, ['917', '305'], '2026-12-15', 'mine');
    expect(b.added).toBe(1); expect(b.list[0]).toEqual({ digits: '305', note: 'mine', added: '2026-12-15' });
    expect(removeNumber(b.list, '482').map(x => x.digits)).toEqual(['305', '917']);
  });
  it('finds a number among results in exact order or any order, newest first', () => {
    const h = (date_et: string, session: any, d: string) => ({ date_et, jurisdiction: 'FL', game: 'Pick 3', session, result_digits: d, comboset_sorted: '' });
    const r = drawsFor('127', [h('2026-12-10', 'midday', '712'), h('2026-12-12', 'evening', '127'), h('2026-12-12', 'midday', '128'), h('2026-12-13', 'midday', '271')]);
    expect(r.map(x => [x.row.date_et, x.exact])).toEqual([['2026-12-13', false], ['2026-12-12', true], ['2026-12-10', false]]);
  });
  it('named lists: only well-formed lists and numbers survive, and activity counts draws in any order', () => {
    const lists = parseLists(JSON.stringify([{ id: 'a', name: ' NY ', scope: 'evening', states: ['NY', 'ZZ'], combos: [{ combo: '127', starred: true, score: 88 }, { combo: '127' }, { combo: '9' }] }, { id: 'a', name: 'dup' }, { id: 'b', name: '' }, null, { id: 'c', name: 'x', scope: 'weird' }]), ['NY', 'FL']);
    expect(lists).toEqual([{ id: 'a', name: 'NY', scope: 'evening', states: ['NY'], combos: [{ combo: '127', note: '', starred: true, score: 88 }] }, { id: 'c', name: 'x', scope: 'allday', states: [], combos: [] }]);
    expect(parseLists('nope', [])).toEqual([]);
    const h = (date_et: string, session: any, d: string) => ({ date_et, jurisdiction: 'FL', game: null, session, result_digits: d, comboset_sorted: '' });
    const act = activityOf(['127', '305'], [h('2026-12-10', 'midday', '712'), h('2026-12-12', 'evening', '127'), h('2026-12-12', 'midday', '271'), h('2026-12-13', 'midday', '128')]);
    expect(act.get('127')!.count).toBe(3); expect(act.get('127')!.last!.session).toBe('evening'); expect(act.get('305')).toEqual({ count: 0, last: null });
  });
  it('"Add today\'s board" offers only boards the server served this member', () => {
    const src = readFileSync(join(root, 'components/member/MemberNumbers.tsx'), 'utf8');
    // Restore step 6: the button is "From Slate" on a list; it stops unless the server served that board today.
    expect(src).toMatch(/boardState\(sc, state\.access\.today_et, state\.data\.boards[\s\S]{0,120}if \(st\.kind !== 'open'\) \{ note\(B\.slateNone.{0,60}return; \}/);
    expect(readFileSync(join(root, 'lib/numberBook.ts'), 'utf8')).not.toMatch(/rest\/v1|fetch\(/);
    expect(readFileSync(join(root, 'lib/myNumbers.ts'), 'utf8')).not.toMatch(/rest\/v1|fetch\(/);
  });
});

describe('How to read a board', () => {
  const all = HOME_COPY.learn.flatMap(x => [x.h, ...x.p]).join(' ');
  it('carries the ruled lines word for word', () => {
    for (const line of ['Straight match: our number came up in the exact order drawn.', 'Box match: the same three digits came up in any order.',
      'Counts show what was drawn. They do not show what will be drawn.', HOME_COPY.scoreNote]) expect(all).toContain(line);
  });
  it('says the posted order is not a likelihood, and gives no advice, payouts or old tier names', () => {
    expect(all).toContain('Every combination is equally likely on every draw.');
    expect(all).not.toMatch(/\b(hot|cold|due|overdue|pressure|streak|trend|odds|edge|favored|strong|weak|prime|lock|sure|best|top|optimal|winner|win|pays?|payout|recommend|should|energy|verdict|Seeker|Oracle|Mystic)\b/i);
  });
});

describe('Pattern Explorer', () => {
  const root = join(__dirname, '..');
  const sql = readFileSync(join(root, 'supabase/migrations/2026_12_14_mkt108_m5d_member_pattern.sql'), 'utf8');
  const body = sql.slice(sql.indexOf('CREATE FUNCTION'));
  it('the server answers Pro only, before reading anything', () => {
    expect(body).toMatch(/IF auth\.uid\(\) IS NULL OR NOT public\.is_pro\(\) OR p_digits IS NULL OR p_digits !~ '\^\[0-9\]\{3\}\$' THEN\s+RETURN json_build_object\('allowed', false\);/);
    expect(body.indexOf('is_pro()')).toBeLessThan(body.indexOf('public.histories'));
    expect(body).toContain('REVOKE ALL ON FUNCTION public.member_pattern(text, integer) FROM PUBLIC, anon;');
  });
  it('board matches come from the record\'s own rule, and nothing but counts and past draws is returned (rule B6)', () => {
    expect(body).toContain('public.member_matches(');
    expect(body).not.toMatch(/expected|ratio|draws_since|ds_raw|energy|signal_|daily_intelligence|datasets_/i);
  });
  it('the screen carries the ruled past-draws note and covers itself for a Free member', () => {
    expect(HOME_COPY.pastNote).toBe('Counts show what was drawn. They do not show what will be drawn.');
    const src = readFileSync(join(root, 'components/member/MemberPatterns.tsx'), 'utf8');
    expect(src).toContain('C.pastNote');
    // Ledger 2026-12-15 3:59 PM: a Free member is no longer sent to the Pro page; the screen draws its covered state.
    expect(src).toContain('const covered = lost || (!!state && !state.access.pro);');
    expect(src).toContain('<ProCovered origin="patterns" what={COVER_COPY.patterns}');
    expect(src.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/expected|ratio|overdue|\bdue\b|longest gap|draws since/i);
  });
});

describe('Budget Planner (rule B5)', () => {
  const root = join(__dirname, '..');
  it('reads money typed by hand, in whole cents', () => {
    expect(parseMoney('20')).toBe(2000); expect(parseMoney('$12.5')).toBe(1250); expect(parseMoney('1,000.25')).toBe(100025); expect(parseMoney('0')).toBe(0);
    for (const bad of ['', 'abc', '-5', '1.234', '1e3', '99999999']) expect(parseMoney(bad)).toBeNull();
    expect(fmtMoney(333)).toBe('$3.33'); expect(fmtMoney(100000)).toBe('$1,000.00');
  });
  it('splits equally: every line the same, the remainder left unplanned, never given to one line', () => {
    expect(equalSplit(2000, 6)).toEqual([333, 333, 333, 333, 333, 333]);
    expect(totals(2000, equalSplit(2000, 6))).toEqual({ planned: 1998, left: 2, over: 0 });
    for (const [limit, n] of [[1, 6], [599, 6], [600, 6], [12345, 6], [1000000, 6], [50, 3]] as const) {
      const s = equalSplit(limit, n); expect(new Set(s).size).toBe(1); expect(totals(limit, s).over).toBe(0); expect(totals(limit, s).left).toBeLessThan(n);
    }
    expect(equalSplit(0, 6)).toEqual([0, 0, 0, 0, 0, 0]); expect(equalSplit(500, 0)).toEqual([]);
    expect(totals(1000, [600, 600])).toEqual({ planned: 1200, left: 0, over: 200 });
  });
  it('carries the two fixed lines word for word and shows both always', () => {
    expect(BUDGET_COPY.limitLine).toBe("Set a limit you can afford. Spending more does not change any combination's chance.");
    expect(BUDGET_COPY.helpLine).toBe('If gambling is a problem for you or someone you know, call 1-800-MY-RESET.');
    const src = readFileSync(join(root, 'components/member/MemberBudget.tsx'), 'utf8');
    expect(src).toContain('{B.limitLine}'); expect(src).toContain('{B.helpLine}');
    // both sit outside every condition except "the member is Pro and the page loaded"
    expect(src.indexOf('{B.limitLine}')).toBeLessThan(src.indexOf('open.length === 0 ?')); expect(src.indexOf('{B.helpLine}')).toBeGreaterThan(src.lastIndexOf('B.equalNote'));
  });
  it('has no weighting and no payout, projection or return, in copy or code', () => {
    const copy = Object.values(BUDGET_COPY).join(' | ');
    const code = ['lib/budgetPlan.ts', 'components/member/MemberBudget.tsx'].map(f => readFileSync(join(root, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')).join('\n').replace(/fontWeight|window/g, '');
    for (const t of [copy, code]) expect(t).not.toMatch(/\bpays?\b|payout|\bwin(s|ner|ning)?\b|winnings|\breturns? on\b|profit|project(ed|ion)|\bodds\b|straight|\bbox\b|per match|\brank\b|weight|energy|score/i);
    expect(copy).not.toMatch(/\b(hot|cold|due|overdue|pressure|streak|trend|edge|favored|strong|weak|prime|lock|sure|best|top|optimal|winner)\b/i);
    expect(code).toContain('if (!a.pro) return null;');                     // Free: nothing is fetched; the covered state is drawn (Ledger 3:59 PM)
    expect(code).toContain('<ProCovered origin="budget" what={COVER_COPY.budget}');
  });
});

describe('Account page additions (member build)', () => {
  const root = join(__dirname, '..');
  it('keeps only real streams in the list of states, and narrows results', () => {
    const known = ['FL', 'TX', 'NY'];
    expect(parseStates(null, known)).toEqual([]); expect(parseStates('x', known)).toEqual([]);
    expect(parseStates(JSON.stringify(['FL', 'ZZ', 'FL', 5, 'NY']), known)).toEqual(['FL', 'NY']);
    const rows = [{ jurisdiction: 'FL' }, { jurisdiction: 'TX' }, { jurisdiction: 'NY' }];
    expect(onlyStates(rows, [])).toEqual(rows); expect(onlyStates(rows, ['TX'])).toEqual([{ jurisdiction: 'TX' }]);
  });
  it('the word list carries the ruled lines and no banned word, advice, old tier name or old score word', () => {
    const all = ACCOUNT_EXTRA_COPY.words.map(w => `${w.t}: ${w.d}`).join(' | ') + ' | ' + Object.values(ACCOUNT_EXTRA_COPY).filter(v => typeof v === 'string').join(' | ');
    for (const line of ['Our number came up in the exact order drawn.', 'The same three digits came up in any order.', HOME_COPY.scoreNote]) expect(all).toContain(line);
    expect(all).not.toMatch(/\b(hot|cold|due|overdue|pressure|streak|trend|odds|edge|favored|strong|weak|prime|lock|sure|best|top|optimal|winner|win|energy|verdict|blazing|proprietary|Seeker|Oracle|Mystic|predict\w*)\b/i);
  });
  it('the ruled account page is one component; only the member route adds to it', () => {
    expect(readFileSync(join(root, 'app/my-account.tsx'), 'utf8')).toMatch(/export \{ default \} from '@\/components\/member\/MyAccount';\s*$/);
    const page = readFileSync(join(root, 'components/member/MyAccount.tsx'), 'utf8');
    expect(page).not.toMatch(/AccountExtras|memberAccountCopy|MemberNav/);
    // Restore step 9: the member build's Account is the same ruled lines and actions in the app's Profile form.
    expect(readFileSync(join(root, 'app/(member)/my-account.tsx'), 'utf8')).toMatch(/export \{ default \} from '@\/components\/member\/MemberAccount';\s*$/);
    const acct = readFileSync(join(root, 'components/member/MemberAccount.tsx'), 'utf8');
    for (const k of ['M.free', 'M.revoked', 'M.endedFacebook', 'M.endedDated', 'M.proFacebook', 'M.proDated', '<YourStates mine={mine}', 'M.pickTitle', 'M.pickSub', 'M.save']) expect(acct).toContain(k);
    expect(acct.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/\$\d|Seeker|Oracle|Subscribe|Restore|coming soon|Notification|streak|2,400|paywall/i);
  });
});

describe('Check a number and number detail read the same row', () => {
  const sql = readFileSync(join(__dirname, '..', 'supabase/migrations/2026_12_14_mkt108_m5e_signal_check_reads_board_row.sql'), 'utf8');
  const body = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION'), sql.indexOf('-- ROLLBACK'));
  it('the check takes score and readings from member_boards only, never from the other table', () => {
    expect(body).not.toMatch(/daily_intelligence|datasets_/);
    expect(body.match(/public\.member_boards\(v_today, v_today\)/g)).toHaveLength(2);
    expect(body).toContain('b.energy_score, b.signal_box, b.signal_pburst, b.signal_co, b.signal_burst');
    expect(body).toContain("'box', v_b, 'pburst', v_p, 'co', v_c, 'dgc', v_g"); // same answer shape as before
  });
  it('still counts before it reads, and keeps its grants', () => {
    expect(body.indexOf('member_signal_check_use()')).toBeLessThan(body.indexOf('FROM public.member_boards'));
    expect(body).toContain('REVOKE ALL ON FUNCTION public.member_signal_check(text) FROM PUBLIC, anon;');
    expect(body).toContain('GRANT EXECUTE ON FUNCTION public.member_signal_check(text) TO authenticated, service_role;');
  });
});

describe('Number detail', () => {
  const root = join(__dirname, '..');
  it('addresses one number on one board, and refuses a malformed address', () => {
    expect(numberPath({ slate_date: '2026-12-14', scope: 'allday', rank: 3 })).toBe('/number?date=2026-12-14&board=allday&n=3');
    expect(parseNumberAsk({ date: '2026-12-14', board: 'allday', n: '3' })).toEqual({ date: '2026-12-14', scope: 'allday', rank: 3 });
    for (const bad of [{}, { date: '12/14', board: 'allday', n: '3' }, { date: '2026-12-14', board: 'night', n: '3' }, { date: '2026-12-14', board: 'allday', n: '7' }, { date: '2026-12-14', board: 'allday', n: '0' }, { date: ['x'], board: 'allday', n: '3' }])
      expect(parseNumberAsk(bad as any)).toBeNull();
  });
  it('shows only a number on a board the server served, by the same board rule as every other screen', () => {
    const src = readFileSync(join(root, 'components/member/MemberNumber.tsx'), 'utf8');
    expect(src).toMatch(/const st = boardState\(ask\.scope, ask\.date, boards, a\.pro, Date\.now\(\)\);\s+const pick = st\.kind === 'open' \?/);
    expect(src).toContain('C.scoreNote');
    expect(src).not.toMatch(/rest\/v1|fetchFromSupabase/);
  });
  it('carries no score word, verdict, pay figure or pair commentary (rules B1 to B5)', () => {
    const src = readFileSync(join(root, 'components/member/MemberNumber.tsx'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    // Restore step 4 (operator ruling 2026-12-14): the app's PAIRS tab is back, so the word itself is allowed;
    // what stays out is any figure or comment on a pair until its server function is approved.
    expect(src).not.toMatch(/ON FIRE|BLAZING|\bHOT\b|WARM|COOL|verdict|\bbest\b|Pays|payout|\$\d|leads|quiet|percentile|fetchPairScores|pairUtils/i);
    const copy = Object.entries(HOME_COPY).filter(([k]) => k.startsWith('detail')).map(([, v]) => v).join(' | ') + ' | ' + JSON.stringify(HOME_COPY.sheet);
    expect(copy).not.toMatch(/\b(energy|hot|cold|due|overdue|pressure|streak|trend|odds|edge|favored|strong|weak|prime|lock|sure|best|top|optimal|winner|pays?)\b/i);
  });
});

describe('function D — Check a number, long history (applied 2026-12-15)', () => {
  const sql = readFileSync(join(__dirname, '..', 'supabase/migrations/2026_12_15_mkt108_m5i_signal_check_long_history.sql'), 'utf8');
  const body = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION'));
  it('is Pro only on the server, reads results and boards only, and keeps the grants', () => {
    expect(body).toMatch(/IF public\.is_pro\(\) THEN\s+v_from := public\.member_history_from\(\);/);
    expect(body.indexOf("RETURN json_build_object('allowed', false")).toBeLessThan(body.indexOf('FROM public.histories'));
    expect(body.match(/FROM public\.([a-z_]+)/g)!.filter((v, i, a) => a.indexOf(v) === i).sort()).toEqual(['FROM public.histories', 'FROM public.member_boards']);
    expect(body).not.toMatch(/datasets_box|datasets_pair|daily_intelligence|adaptive_tracking|app_config/);
    expect(body).toContain('REVOKE ALL ON FUNCTION public.member_signal_check(text) FROM PUBLIC, anon;');
    expect(body).toContain('GRANT EXECUTE ON FUNCTION public.member_signal_check(text) TO authenticated, service_role;');
    expect(body).not.toMatch(/INSERT|UPDATE |DELETE /);
  });
  it('the screen shows it only when the server sent it', () => {
    const src = readFileSync(join(__dirname, '..', 'components/member/MemberCheck.tsx'), 'utf8');
    expect(src).toMatch(/\{r\.long \? \(/);
    expect(src).not.toMatch(/res\.pro \? .*long/);
  });
});

describe('function C — Pattern Explorer, Frequency (applied 2026-12-15)', () => {
  const root = join(__dirname, '..');
  const sql = readFileSync(join(root, 'supabase/migrations/2026_12_15_mkt108_m5j_member_pattern_frequency.sql'), 'utf8');
  const body = sql.slice(sql.indexOf('CREATE FUNCTION'));
  it('the server answers Pro only, before reading anything, and reads the draw results only', () => {
    expect(body).toMatch(/IF auth\.uid\(\) IS NULL OR NOT public\.is_pro\(\) THEN\s+RETURN json_build_object\('allowed', false\);/);
    expect(body.indexOf('is_pro()')).toBeLessThan(body.indexOf('public.histories'));
    expect((body.match(/FROM public\.[a-z_]+/g) ?? []).filter((v, i, a) => a.indexOf(v) === i)).toEqual(['FROM public.histories']);
    expect(body).not.toMatch(/datasets_|daily_intelligence|adaptive_tracking|slate_snapshots|app_config|energy|signal_/i);
    expect(body).toContain('REVOKE ALL ON FUNCTION public.member_pattern_frequency(integer, text) FROM PUBLIC, anon;');
    expect(body).toContain('GRANT EXECUTE ON FUNCTION public.member_pattern_frequency(integer, text) TO authenticated, service_role;');
    expect(body).not.toMatch(/INSERT|UPDATE |DELETE /);
  });
  it('the window is the member one: 30, 90, or the full member record', () => {
    expect(body).toContain("WHEN p_days IN (30, 90) THEN GREATEST(v_to - p_days + 1, public.member_history_from())");
    expect(body).toContain('ELSE public.member_history_from() END');
  });
  const f = { allowed: true, draws: 1000,
    sets: [{ k: '058', n: 9, last: '2026-12-10', gap: 40 }, { k: '777', n: 2, last: '2026-12-01', gap: 300 }],
    any: [{ k: '05', n: 60, last: '2026-12-14', gap: 0 }], front: [{ k: '50', n: 12, last: '2026-12-13', gap: 20 }] };
  it('the table holds every pattern, drawn or not, with the app\'s arithmetic', () => {
    const sets = frequencyRows(f, 'sets', 'all', 'observed');
    expect(sets).toHaveLength(220);
    expect(sets[0]).toEqual({ key: '058', observed: 9, expected: 6, ratio: 1.5, last: '2026-12-10', gap: 40, mult: 'singles' });
    expect(sets[1]).toMatchObject({ key: '777', observed: 2, expected: 1, ratio: 2, mult: 'triples' });
    expect(sets[2]).toEqual({ key: '000', observed: 0, expected: 1, ratio: 0, last: null, gap: 1000, mult: 'triples' });
    expect(frequencyRows(f, 'sets', 'doubles', 'observed')).toHaveLength(90);
    expect(frequencyRows(f, 'sets', 'triples', 'ratio')[0].key).toBe('777');
    expect(frequencyRows(f, 'sets', 'singles', 'gap').slice(-1)[0].key).toBe('058');
    const any = frequencyRows(f, 'any', 'all', 'observed');
    expect(any).toHaveLength(55);
    expect(any[0]).toMatchObject({ key: '0•5', observed: 60, expected: 54 });
    expect(any.find(r => r.key === '7•7')!.expected).toBe(28);
    const front = frequencyRows(f, 'front', 'all', 'observed');
    expect(front).toHaveLength(100);
    expect(front[0]).toMatchObject({ key: '5•0', observed: 12, expected: 10 });
    expect(frequencyRows(f, 'back', 'all', 'observed').every(r => r.observed === 0 && r.gap === 1000)).toBe(true);
  });
  it('the tab asks the server, and counts nothing from a table itself', async () => {
    const calls: { url: string; body: unknown }[] = [];
    const d = { fetch: async (url: string, init?: { body?: unknown }) => { calls.push({ url, body: JSON.parse(String(init?.body ?? '{}')) }); return { ok: true, status: 200, json: async () => ({ allowed: false }) }; } };
    await getPatternFrequency({ access_token: 't' } as never, 90, 'midday', { ...d, url: 'https://x.test', anonKey: 'k' } as never);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toMatch(/\/rest\/v1\/rpc\/member_pattern_frequency$/);
    expect(calls[0].body).toEqual({ p_days: 90, p_session: 'midday' });
    const src = readFileSync(join(root, 'components/member/MemberFrequency.tsx'), 'utf8');
    expect(src).toContain('C.pastNote');
    expect(src).not.toMatch(/useDrawWindow|drawWindow|patternStats/);
  });
});

describe('the member screens in the build', () => {
  const root = join(__dirname, '..');
  it('no member screen or shared part reads a table directly, or uses a classic loader', () => {
    for (const f of ['MemberHome', 'MemberRecord', 'MemberResultsTab', 'MemberResultsAll', 'ResultsParts', 'MemberReplay', 'MemberCheck', 'MemberNumbers', 'MemberLearn', 'MemberPatterns', 'MemberFrequency', 'MemberBudget', 'MemberAccount', 'MemberNumber', 'MemberSlates', 'parts']) {
      const src = readFileSync(join(root, `components/member/${f}.tsx`), 'utf8');
      expect(src).not.toMatch(/fetchFromSupabase|rest\/v1|useSnapshot|useDataIngestion|useCoverage|useAuth|lib\/supabase/);
      // Restore (operator ruling 2026-12-14): the app's own parts are used again, so the Check button and the card's
      // internal `energy` field are allowed; what stays out is ruled out or held, and the word is never shown.
      expect(src).not.toMatch(/BudgetPlanner|TrialOffer|Onboarding|paywall|RegenConfirmation|PostingAlert|ENERGY|Energy\b/);
    }
    const data = readFileSync(join(root, 'lib/memberData.ts'), 'utf8');
    expect(data.match(/rest\/v1\/[a-z_/]+/g)).toEqual(['rest/v1/rpc/']);
  });
});
