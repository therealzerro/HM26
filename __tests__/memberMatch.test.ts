/** M5-R2 (match colours, the reveal rule) and LAUNCH-1 section 4 (the graded board). */
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import { darkColors, lightColors } from '@/lib/theme/palettes';
import { MATCH_WORDS, bestOf, coveredFinds, gradedOn, lateSet, matchLook, proBoardLine, sawLine, sawTiles, sevenBefore, slateDay, stripOrder, verifiedRows } from '@/lib/memberMatch';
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
    expect(onlyMatched(allStatesTable(rows, { us: true, canada: true, home: null }), ms, D).map(r => r.stream.code)).toEqual(['FL']);
  });
});

describe('3b: a board still covered for this member', () => {
  const hidden = mk({ scope: 'evening', rank: null, posted_order: '905', result_digits: '590', match_type: 'box' });
  it('shows the matched number and five blanks, and nothing else of the board', () => {
    const { open, tiles } = sawTiles('evening', D, [], [hidden]);
    expect(open).toBe(false); expect(tiles.map(t => t.digits)).toEqual(['905', null, null, null, null, null]);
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
  it('is the whole board: every tile is stamped, and a board with no match reads the same as one with', () => {
    expect((textOf(card()).match(/NO MATCH/g) ?? []).length).toBe(12);
    const t = textOf(card({ matches: [mk({ scope: 'midday' })] }));
    expect((t.match(/NO MATCH/g) ?? []).length).toBe(11); expect(t).toContain('Florida');
    expect(t).not.toMatch(/\d+ match/i);                                      // never a match total
  });
  it('a board whose results are not in is never stamped "No match"', () => {
    const t = textOf(card({ results: [res('midday')] }));
    expect((t.match(/NO MATCH/g) ?? []).length).toBe(6); expect((t.match(/NOT GRADED YET/g) ?? []).length).toBe(6);
    expect(gradedOn('allday', D, [res('midday')])).toBe(false); expect(gradedOn('midday', D, [res('midday')])).toBe(true);
  });
  it('says when Pro and Free could see it, and is true before the board opens and when it was posted late', () => {
    expect(sawLine('midday', D, `${D}T09:00:00Z`, now)).toBe('Posted to Pro 8:30 AM. Opened to Free 4:30 PM.');
    expect(sawLine('evening', D, null, now)).toBe('Posted to Pro 8:30 AM. Opened to Free 8:30 AM the next day.');
    expect(sawLine('evening', D, null, Date.parse('2026-12-16T12:00:00Z'))).toContain('Opens to Free 8:30 AM the next day');
    expect(sawLine('midday', D, `${D}T14:12:00Z`, now)).toContain('Posted to Pro 9:12 AM.');
  });
  it('seven finished days, inside the member\'s window', () => {
    expect(sevenBefore('2026-12-16', '2026-04-09')).toHaveLength(7); expect(sevenBefore('2026-12-16', '2026-12-14')).toEqual(['2026-12-15', '2026-12-14']);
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

describe('a board set before its draws is verified; one set after a draw is labelled and counted apart (Ledger 2026-12-16, 1b)', () => {
  const D8 = '2026-12-08', W = { board: 'Midday board', onTime: 'ON TIME', set: 'Set {time}.' };
  const late = { slate_date: D8, scope: 'midday' as const, board_set_at: '2026-12-09T18:21:00Z', after_results: true };
  const slow = { slate_date: D8, scope: 'evening' as const, board_set_at: '2026-12-08T14:12:00Z', after_results: false };
  test('a time is claimed only once it is known, and never 8:30 AM for a board set later', () => {
    expect(proBoardLine(late, null, W)).toBe('Midday board');
    expect(proBoardLine(late, [late], W)).toBe('Set Dec 9, 1:21 PM.');
    expect(proBoardLine(slow, [slow], W)).toBe('Set Dec 8, 9:12 AM.');
    expect(proBoardLine({ ...late, slate_date: '2026-12-07' }, [late], W)).toBe('ON TIME');
    expect(sawLine('midday', D8, late.board_set_at, Date.parse('2026-12-10T12:00:00Z'))).toBe('Board set Dec 9, 1:21 PM.');
  });
  test('the record notes a board set after its results, not one that was only slow', () => {
    expect(lateSet(late, [late, slow])).toBe('Board set Dec 9, 1:21 PM'); expect(lateSet(slow, [late, slow])).toBeNull(); expect(lateSet(late, null)).toBeNull();
  });
  test('its marks stay, and no total counts it', () => {
    const rows = [mk({ slate_date: D8, scope: 'midday' }), mk({ slate_date: D8, scope: 'evening' })], times = [{ ...late, after_draw: true }, { ...slow, after_draw: false }];
    expect(verifiedRows(rows, times).map(m => m.scope)).toEqual(['evening']);
    // set between draws: the earlier draw's match is labelled, the later one is verified, the board itself is not late
    const split = [{ ...late, after_draw: false, late_draws: ['FL|midday'] }], at = { slate_date: D8, scope: 'midday' as const, jurisdiction: 'FL' };
    expect(lateSet({ ...at, session: 'midday' }, split)).toBe('Board set Dec 9, 1:21 PM'); expect(lateSet({ ...at, session: 'evening' }, split)).toBeNull(); expect(lateSet(late, split)).toBeNull();
    expect(lateSet(late, [{ ...late, after_draw: false }])).toBeNull();   // the server's answer wins over after_results
  });
  test('no member screen says "set after the draw" (operator, 2026-12-16)', () => {
    const fs = require('fs') as typeof import('fs');
    const files = [...fs.readdirSync('components/member').map(f => `components/member/${f}`), ...fs.readdirSync('constants').filter(f => /^member/.test(f)).map(f => `constants/${f}`), 'lib/memberMatch.ts', 'site/render.ts'];
    const code = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
    for (const f of files) expect([f, /(set|posted) after (the|its) draw/i.test(code(fs.readFileSync(f, 'utf8')))]).toEqual([f, false]);
  });
  test('one function decides, for the web app, the phone app and the reels, and it never tells a number', () => {
    const sql = read('supabase/migrations/2026_12_16_late_boards_after_draw.sql').replace(/--.*$/gm, '');
    expect(sql).toContain('RETURNS TABLE (slate_date date, scope text, board_set_at timestamptz, after_draw boolean, late_draws text[], no_marks boolean)');
    expect((sql.match(/max\(c\.cutoff_et\)/g) ?? []).length).toBe(1);   // the cutoff test is written once (Ledger 9:57 AM)
    expect((sql.match(/public\.board_before_draw\(/g) ?? []).length).toBeGreaterThanOrEqual(4);
    for (const f of ['lib/phoneMember.ts', 'scripts/reel-late.ts']) expect(read(f)).toContain('rpc/board_after_draw');
    for (const f of ['scripts/reel-record-stats.ts', 'scripts/reel-captions.ts', 'scripts/render-verify-slate.ts']) expect(read(f)).toContain('fetchLate(');
  });
  test('the server functions leave no late board out, and the public site is not touched', () => {
    const sql = require('fs').readFileSync('supabase/migrations/2026_12_16_m5r2_covered_matches_and_record_counts.sql', 'utf8') as string;
    const part = (name: string) => { const i = sql.indexOf(`FUNCTION public.${name}(`); return sql.slice(i, sql.indexOf('$$;', i)); };
    for (const f of ['member_boards', 'member_matches', 'member_record_counts']) { expect(part(f).length).toBeGreaterThan(400); expect(part(f)).not.toMatch(/created_at <|board_set_at <|::date <= w\.slate_date/); }
    expect(sql).not.toMatch(/VIEW public\.site_public/);
  });
});
