/** M5-R2 (match colours, the reveal rule) and LAUNCH-1 section 4 (the graded board). */
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import { darkColors, lightColors } from '@/lib/theme/palettes';
import { MATCH_WORDS, bestOf, coveredFinds, gradedOn, matchLook, onTime, postedClock, proBoardLine, sawDays, sawLine, sawTiles, slateDay, stripOrder } from '@/lib/memberMatch';
import { allStatesTable, matchOf, matchedCount, onlyMatched } from '@/lib/memberResultsView';
import type { BoardRow, MatchRow, ResultRow } from '@/lib/memberData';
import { Num } from '@/components/member/ResultsParts';
import { MatchCard, MatchLabel, MatchStrip, MatchTiles, StampArt } from '@/components/member/Match';
import { SawCard } from '@/components/member/ProSaw';
import { CoveredBoard } from '@/components/member/ProCovered';
import { HOME_COPY } from '@/constants/memberHomeCopy';
import { RESULTS_COPY } from '@/constants/memberResultsCopy';

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useLocalSearchParams: () => ({}) }));
const root = join(__dirname, '..');
const read = (f: string) => readFileSync(join(root, f), 'utf8');
const D = '2026-12-15';
const mk = (o: Partial<MatchRow> = {}): MatchRow => ({ slate_date: D, scope: 'allday', rank: 2, posted_order: '274', jurisdiction: 'FL', session: 'midday', result_digits: '274', match_type: 'straight', ...o });
const board = (scope: BoardRow['scope'], date = D): BoardRow[] => ['512', '274', '905', '338', '160', '729'].map((n, i) => ({ slate_date: date, scope, rank: i + 1, posted_order: n, combo_set: n, board_set_at: `${date}T09:00:00Z` }));
const res = (session: 'midday' | 'evening', digits = '111', jurisdiction = 'FL'): ResultRow => ({ date_et: D, jurisdiction, game: null, session, result_digits: digits, comboset_sorted: '' });
const GOLD = darkColors.gold, GREEN = darkColors.success;
/** Every background painted by an element. */
const fills = (el: Parameters<typeof create>[0]): string[] => {
  let t!: ReturnType<typeof create>; act(() => { t = create(el); });
  const out: string[] = [];
  const walk = (n: unknown) => { if (!n || typeof n === 'string') return; if (Array.isArray(n)) { n.forEach(walk); return; } const x = n as { props: { style?: unknown }; children?: unknown }; const st = Object.assign({}, ...[x.props.style].flat(9).filter(Boolean)) as { backgroundColor?: string }; if (st.backgroundColor) out.push(st.backgroundColor); walk(x.children); };
  walk(t.toJSON()); return out;
};
const textOf = (el: Parameters<typeof create>[0]): string => { let t!: ReturnType<typeof create>; act(() => { t = create(el); }); const out: string[] = []; const walk = (n: unknown) => { if (typeof n === 'string') out.push(n); else if (Array.isArray(n)) n.forEach(walk); else if (n) walk((n as { children?: unknown }).children); }; walk(t.toJSON()); return out.join(' '); };

jest.mock('@/components/member/boardTimes', () => ({ useBoardTimes: () => null }));   // no read in a unit test

describe('one rule for the two colours', () => {
  const noop = () => {};
  const pieces: [string, (m: MatchRow) => Parameters<typeof create>[0]][] = [
    ['a number in a table, a strip or past results', m => createElement(Num, { digits: m.result_digits, sorted: false, trace: null, match: m, onTap: noop })],
    ['the same number, sorted and traced', m => createElement(Num, { digits: m.result_digits, sorted: true, trace: { digits: m.result_digits }, match: m, onTap: noop })],
    ['state page tiles', m => createElement(MatchTiles, { digits: m.result_digits, type: m.match_type })],
    ['the stamp line', m => createElement(MatchLabel, { m, pro: true })],
    ['the straight stamp art', m => createElement(StampArt, { type: m.match_type })],
    ['a match card', m => createElement(MatchCard, { m, pro: false })],
    ['the matches strip', m => createElement(MatchStrip, { rows: [m], pro: false })],
    ['a covered board with the match open', m => createElement(CoveredBoard, { title: 't', line: 'l', origin: 'board', finds: [m] })],
    ['the graded board', m => createElement(SawCard, { date: D, today: '2026-12-16', scopes: ['allday'], now: Date.parse('2026-12-16T15:00:00Z'), rows: { boards: board('allday'), matches: [m], results: [res('midday'), res('evening')] } })],
  ];
  it.each(pieces)('%s: exact order is gold and never green, any order is green and never gold', (_, el) => {
    const s = fills(el(mk())), b = fills(el(mk({ result_digits: '472', match_type: 'box' })));
    expect(s).toContain(GOLD); expect(s).not.toContain(GREEN);
    expect(b).toContain(GREEN); expect(b).not.toContain(GOLD);
  });
  it('they are the classic app\'s own tokens, with a shape and words beside the colour', () => {
    expect(matchLook('straight', darkColors)).toMatchObject({ fill: GOLD, mark: 'star', stamp: 'STRAIGHT MATCH', under: 'exact order' });
    expect(matchLook('box', darkColors)).toMatchObject({ fill: GREEN, mark: 'target', stamp: 'BOX MATCH', under: 'any order' });
    expect(read('components/SlatePosterCard.tsx')).toContain("const stampColor = isStraightHit ? colors.gold : colors.success;");
  });
  it('text on the fills passes AA in both themes', () => {
    const lum = (h: string) => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    for (const [c, scheme] of [[darkColors, 'dark'], [lightColors, 'light']] as const) for (const t of ['straight', 'box'] as const) { const l = matchLook(t, c, scheme); expect(ratio(l.fill, l.ink)).toBeGreaterThanOrEqual(4.5); }
  });
  it('no member screen chooses a match colour itself', () => {
    const dir = join(root, 'components/member');
    for (const f of (readdirSync(dir) as string[]).filter(x => x.endsWith('.tsx'))) {
      const src = read(`components/member/${f}`);
      expect([f, src.match(/(match_type|matchType|hitType)\s*===\s*'(straight|box)'\s*\?\s*(colors|D)\./g) ?? []]).toEqual([f, []]);
      if (/^(MemberResults|ResultsParts|Match\.)/.test(f)) expect([f, /colors\.(gold|success)/.test(src.replace(/R\.mine\}|borderLeftColor: colors\.gold|color: date === first \? colors\.gold|borderColor: colors\.gold, borderRadius: 8|color: colors\.gold \}\}>\{R\.(graded|cols)/g, '')) && /match.{0,60}colors\.(gold|success)/i.test(src)]).toEqual([f, false]);
    }
  });
});

describe('which match colours a number', () => {
  const box = mk({ scope: 'midday', match_type: 'box', posted_order: '472' }), straight = mk({ scope: 'evening' });
  it('an exact-order match is never hidden behind another board\'s any-order match', () => {
    expect(matchOf([box, mk()], 'FL', D, 'midday', '274')!.match_type).toBe('straight');
    expect(bestOf([box, straight])!.match_type).toBe('straight'); expect(bestOf([])).toBeUndefined();
  });
  it('straight first, then box, then by state', () => {
    expect(stripOrder([mk({ match_type: 'box', jurisdiction: 'FL' }), mk({ jurisdiction: 'TX' }), mk({ match_type: 'box', jurisdiction: 'AZ' }), mk({ jurisdiction: 'GA' })]).map(m => m.match_type[0] + m.jurisdiction)).toEqual(['sGA', 'sTX', 'bAZ', 'bFL']);
  });
  it('the Matches chip counts drawn numbers that hold a match and leaves only their rows', () => {
    const rows = [res('midday', '274'), res('midday', '999', 'GA'), res('evening', '100')];
    const ms = [mk(), mk({ scope: 'midday' })];                              // two boards hold the same drawn number: one number
    expect(matchedCount(rows, ms)).toBe(1);
    expect(onlyMatched(allStatesTable(rows, { us: true, canada: true, mine: [] }), ms, D).map(r => r.stream.code)).toEqual(['FL']);
  });
});

describe('3b: a board still covered for this member', () => {
  const hidden = mk({ scope: 'evening', rank: null, posted_order: '905', result_digits: '590', match_type: 'box' });
  it('gives six blank tiles, the matched one with its type (the rule: coveredMatch.test.ts)', () => {
    const { open, tiles } = sawTiles('evening', D, [], [hidden]);
    expect(open).toBe(false); expect(tiles.map(t => [t.digits, t.match?.match_type])).toEqual([[null, 'box'], ...Array(5).fill([null, undefined])]);
    expect(coveredFinds([hidden, { ...hidden, jurisdiction: 'GA' }, mk({ scope: 'evening' })], 'evening', D)).toHaveLength(1);   // one number, once; a match with a place is not a covered one
  });
  it('the function returns no place, score, reading or time for it, only after a result exists, and asks the one access rule', () => {
    const sql = read('supabase/migrations/2026_12_16_m5r2_covered_matches_and_record_counts.sql').replace(/--.*$/gm, '');
    const fn = sql.slice(sql.indexOf('FUNCTION public.member_matches'), sql.indexOf('CREATE FUNCTION public.member_record_counts'));
    expect(fn).toContain('AND NOT public.member_board_visible(a.slate_date, a.scope)');
    expect(fn).toContain('SELECT c.slate_date, c.scope, NULL::integer, c.posted_order');
    expect(fn).toMatch(/FROM b\s+JOIN public\.histories h\s+ON h\.date_et = b\.slate_date AND h\.comboset_sorted = b\.combo_set/);   // an inner join: no result, no row
    expect(fn).not.toMatch(/energy_score|signal_|LEFT JOIN/);
    expect(fn).toMatch(/RETURNS TABLE \(slate_date date, scope text, rank integer, posted_order text,\s+jurisdiction text, session text, result_digits text, match_type text\)/);
    expect(fn).toContain('auth.uid() IS NOT NULL');
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.member_record_counts(), public.member_board_times() FROM PUBLIC, anon');
  });
});

describe('"As Pro saw it"', () => {
  const now = Date.parse('2026-12-16T15:00:00Z'), done = [res('midday'), res('evening')];
  const card = (o: { matches?: MatchRow[]; results?: ResultRow[]; now?: number } = {}) => createElement(SawCard, { date: D, today: '2026-12-16', scopes: ['midday', 'evening'], now: o.now ?? now, rows: { boards: [...board('midday'), ...board('evening')], matches: o.matches ?? [], results: o.results ?? done } });
  it('is the whole board, misses included: a missed tile shows its number and no words (WEBAPP-UI-2)', () => {
    const none = textOf(card()); expect(none).not.toMatch(/no match/i); for (const b of [...board('midday'), ...board('evening')]) expect(none).toContain(b.posted_order);
    const t = textOf(card({ matches: [mk({ scope: 'midday' })] }));
    expect(t).not.toMatch(/no match/i); expect(t).toContain('Florida');
    expect(t).not.toMatch(/\d+ match/i);                                      // never a match total
  });
  it('a board whose results are not in says so, and a graded miss does not', () => {
    const t = textOf(card({ results: [res('midday')] }));
    expect(t).not.toMatch(/no match/i); expect((t.match(/NOT GRADED YET/g) ?? []).length).toBe(6);
    expect(gradedOn('allday', D, [res('midday')])).toBe(false); expect(gradedOn('midday', D, [res('midday')])).toBe(true);
  });
  it('says Pro had it before the draws, with no clock time, and when Free could see it', () => {
    expect(sawLine('midday', D, now)).toBe('Posted to Pro before the draws. The Midday board opened to Free at 4:30 PM ET.');   // ONTIME-1: no clock time for Pro
    expect(sawLine('evening', D, now)).toBe('Posted to Pro before the draws. The Evening board opened to Free at 8:30 AM ET the next day.');
    expect(sawLine('evening', D, Date.parse('2026-12-16T12:00:00Z'))).toContain('The Evening board opens to Free at 8:30 AM ET the next day');
  });
  it('drawn from on-time boards only: the nearest earlier day stands in, inside the member\'s window (Ledger 2026-12-16, 10:35 AM)', () => {
    const t = (slate_date: string, scope: 'midday' | 'evening' | 'allday', o: object) => ({ slate_date, scope, board_set_at: `${slate_date}T20:00:00Z`, after_draw: false, late_draws: [], ...o });
    const times = [t('2026-12-15', 'midday', { after_draw: true, late_draws: ['FL|midday'] }), t('2026-12-14', 'allday', { late_draws: ['FL|midday'] }), t('2026-12-13', 'evening', {})];
    expect(sawDays(['midday', 'evening'], '2026-12-15', '2026-04-09', times)).toEqual(['2026-12-14']);   // the All-Day board's lateness does not touch these two
    expect(sawDays(['evening'], '2026-12-15', '2026-04-09', times)).toEqual(['2026-12-15']);
    expect(sawDays(['allday'], '2026-12-14', '2026-04-09', times)).toEqual(['2026-12-13']);               // set between draws is not on time
    expect(sawDays(['midday', 'evening', 'allday'], '2026-12-15', '2026-04-09', times, 7)).toHaveLength(7);
    expect(sawDays(['midday'], '2026-12-15', '2026-12-15', times)).toEqual([]);
    const src = read('components/member/ProSaw.tsx');
    expect(src).not.toContain('useBoardTimes'); expect((src.match(/sawDays\(/g) ?? []).length).toBe(2);   // the sheet, the tapped board
    expect(read('components/member/boardTimes.ts')).not.toMatch(/catch\(\(\) => \[\]\)/);                   // a failed read is never "all on time"
  });
  it('the words: none of the refused ones, and the record block waits for Ledger', () => {
    const words = JSON.stringify([HOME_COPY.saw, HOME_COPY.held, RESULTS_COPY, MATCH_WORDS]);
    expect(words).not.toMatch(/missed|would have|could have|\$|cash|pay/i);
    expect(read('components/member/ProSaw.tsx')).toContain('RECORD_BLOCK_ON: boolean = false');
  });
});

describe('Slates between midnight and the day\'s workflow', () => {
  const last = [{ slate_date: '2026-12-14' }, { slate_date: D }];
  it('keeps the last posted day until a board of today is written', () => {
    expect(slateDay('2026-12-16', last, 'open')).toEqual({ date: D, held: true });
    expect(slateDay('2026-12-16', last, 'written')).toEqual({ date: '2026-12-16', held: false });
    expect(slateDay('2026-12-16', [...last, { slate_date: '2026-12-16' }], 'open')).toEqual({ date: '2026-12-16', held: false });
    expect(slateDay('2026-12-16', last, 'closed').held).toBe(false);          // none can be posted today any more: the screen says so
    expect(slateDay('2026-12-16', last, undefined).held).toBe(false); expect(slateDay('2026-12-16', [], 'open').held).toBe(false);
  });
  it('names the day and never calls it today\'s', () => {
    const src = read('components/member/MemberSlates.tsx');
    expect(src).toContain("C.held.graded : C.held.waiting).replace('{day}', fmtShort(today))");
    expect(HOME_COPY.held.graded).not.toMatch(/today/i);
  });
});

describe('late boards count, and no member screen says when they were set (Ledger 2026-12-16, 10:35 AM; operator)', () => {
  const D8 = '2026-12-08', W = { board: 'Midday board', onTime: 'ON TIME' };
  const late = { slate_date: D8, scope: 'midday' as const, board_set_at: '2026-12-09T18:21:00Z', after_draw: true, late_draws: ['FL|midday'] };
  const slow = { slate_date: D8, scope: 'evening' as const, board_set_at: '2026-12-08T14:12:00Z', after_draw: false, late_draws: [] as string[] };
  test('"before the draws" is said only of a board on time for every draw it covers (ONTIME-1); any other is named alone', () => {
    expect(proBoardLine(late, null, W)).toBe('Midday board'); expect(proBoardLine(late, [late], W)).toBe('Midday board'); expect(proBoardLine(slow, [slow], W)).toBe('ON TIME');
    expect(proBoardLine(slow, [{ ...slow, late_draws: ['FL|evening'] }], W)).toBe('Midday board');
    expect(HOME_COPY.saw.proSaw).toBe('{board} board. Pro saw it before the draws.');
    expect(proBoardLine({ ...late, slate_date: '2026-12-07' }, [late], W)).toBe('ON TIME');
  });
  test('"Posted 9:12 AM" shows on an on-time board only, and never before that is known', () => {
    expect(postedClock(late, [late, slow])).toBeNull(); expect(postedClock(slow, [late, slow])).toBe('9:12 AM'); expect(postedClock(slow, null)).toBeNull();
    expect(postedClock({ ...slow, board_set_at: '2026-12-08T13:05:00Z' }, null)).toBe('8:05 AM');
    expect(onTime(slow, [{ ...slow, after_draw: false, late_draws: ['FL|evening'] }])).toBe(false); expect(onTime(late, [{ ...late, after_draw: false, late_draws: [] }])).toBe(true); expect(onTime(late, null)).toBeNull();
    // the old first-stored-result test is gone: with no answer from the rule nothing is known, and nothing is claimed
    expect(onTime(late, [{ slate_date: late.slate_date, scope: late.scope, board_set_at: late.board_set_at }])).toBeNull();
    expect(read('lib/memberMatch.ts') + read('lib/phoneMemberRows.ts') + read('lib/memberData.ts')).not.toMatch(/after_results/);
  });
  test('a number\'s own card says no time on a late board either', () => {
    const { toPickItem } = require('@/lib/memberBoardView'); const row = { ...board('evening')[0], slate_date: D8, board_set_at: slow.board_set_at };
    expect(toPickItem(row, [], [slow]).generatedAt).toBe(slow.board_set_at); expect(toPickItem(row, [], null).generatedAt).toBeUndefined();
    expect(toPickItem({ ...row, scope: 'midday', board_set_at: late.board_set_at }, [], [late]).generatedAt).toBeUndefined();
  });
  test('no screen prints a label, a set time or the old wording; the record counts every row it is given', () => {
    const fs = require('fs') as typeof import('fs');
    const files = [...fs.readdirSync('components/member').map(f => `components/member/${f}`), ...fs.readdirSync('constants').filter(f => /^member/.test(f)).map(f => `constants/${f}`), 'lib/memberMatch.ts', 'site/render.ts'];
    const code = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
    for (const f of files) expect([f, /(set|posted) after (the|its) draw|Board set |verifiedRows|lateSet|SetAfter/i.test(code(fs.readFileSync(f, 'utf8')))]).toEqual([f, false]);
    expect(read('components/member/MemberRecord.tsx')).toContain('capture ? await getBoardTimes(ses) : null');
  });
  test('no line about the record or its totals says "before the draw"', () => {
    const { MEMBER_COPY } = require('@/constants/memberCopy'); const { VERBATIM } = require('@/site/lint');
    for (const line of [JSON.stringify(MEMBER_COPY), VERBATIM.claim, JSON.stringify(HOME_COPY.saw.record), HOME_COPY.recordSub]) expect(line).not.toMatch(/before (the|its) draw/i);
    const caps = read('scripts/reel-captions.ts'), i = caps.indexOf('  record_public: {'); expect(i).toBeGreaterThan(0);
    expect(caps.slice(i, caps.indexOf('    ])),', i))).not.toMatch(/before the draw|posted first/i);
  });
  test('one function decides, for the web app, the phone app and the reels, and it never tells a number', () => {
    const sql = read('supabase/migrations/2026_12_16_late_boards_counted.sql').replace(/--.*$/gm, '');
    expect(sql).toContain('RETURNS TABLE (slate_date date, scope text, board_set_at timestamptz, after_draw boolean, late_draws text[], no_marks boolean)');
    expect(sql).not.toContain('max(c.cutoff_et)');                                       // the cutoff test stays written once, in board_before_draw
    expect(sql).toMatch(/l\.slate_date = DATE '2026-06-15' OR EXISTS \(/); expect(sql).toContain("'rebuild_datasets_zk6', 'rebuild_pair_datasets_zk6'");
    const counts = sql.slice(sql.indexOf('FUNCTION public.member_record_counts'), sql.indexOf('FUNCTION public.console_boards'));
    expect(counts).toContain('WHERE l.no_marks'); expect(counts).not.toMatch(/after_draw\b(?!\()|board_before_draw|set_after/);
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.console_boards(uuid) FROM PUBLIC, anon, authenticated');
    for (const f of ['lib/phoneMember.ts', 'scripts/reel-late.ts']) expect(read(f)).toContain('rpc/board_after_draw');
    for (const f of ['scripts/reel-record-stats.ts', 'scripts/reel-captions.ts']) expect(read(f)).toContain('fetchBare(');
    for (const f of ['scripts/reel-captions.ts', 'scripts/render-verify-slate.ts']) expect(read(f)).toContain('fetchLate(');   // what stood before a draw
  });
  test('the server functions leave no late board out, and the public site is not touched', () => {
    const sql = require('fs').readFileSync('supabase/migrations/2026_12_16_m5r2_covered_matches_and_record_counts.sql', 'utf8') as string;
    const part = (name: string) => { const i = sql.indexOf(`FUNCTION public.${name}(`); return sql.slice(i, sql.indexOf('$$;', i)); };
    for (const f of ['member_boards', 'member_matches', 'member_record_counts']) { expect(part(f).length).toBeGreaterThan(400); expect(part(f)).not.toMatch(/created_at <|board_set_at <|::date <= w\.slate_date/); }
    expect(sql).not.toMatch(/VIEW public\.site_public/);
  });
});
