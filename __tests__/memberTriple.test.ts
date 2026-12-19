import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { TRIPLE_COPY, nth } from '../constants/tripleCopy';
import { tripleCount, tripleDays, triplePast, tripleYesterday, triplesOf } from '../lib/memberTriple';
import { tripleAnswer } from '../lib/phoneMemberRows';
import { findTripleBoard } from '../lib/tripleRule';
import { findTripleBoard as briefLaw } from '../lib/social/briefResolve';
import type { BoardRow, Scope } from '../lib/memberData';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');
const bare = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/^\s*--.*$/gm, '');
const D = '2026-12-16', Y = '2026-12-15';
const board = (date: string, scope: Scope, orders: string[]): BoardRow[] => orders.map((o, i) => ({ slate_date: date, scope, rank: i + 1, posted_order: o, combo_set: o.split('').sort().join(''), energy_score: 90, signal_box: 0, signal_pburst: 0, signal_co: 0, signal_burst: 0, board_set_at: `${date}T12:00:00Z` }) as unknown as BoardRow);
const day = (date: string) => [...board(date, 'allday', ['681', '573', '905', '338', '160', '729']), ...board(date, 'midday', ['792', '385', '016', '573', '271', '840']), ...board(date, 'evening', ['573', '496', '127', '560', '382', '957'])];
const strings = (o: unknown): string[] => typeof o === 'string' ? [o] : Object.values(o as object).flatMap(strings);

describe('the rule', () => {
  it('is the one the Pro brief and the reels use, and no second one is written anywhere', () => {
    expect(briefLaw).toBe(findTripleBoard);
    expect(read('lib/memberTriple.ts')).toContain("import { findTripleBoard } from './tripleRule';");
  });
  it('finds the exact order on three boards, with its place on each', () => {
    expect(triplesOf(D, day(D))).toEqual([{ digits: '573', places: { allday: 2, midday: 4, evening: 1 } }]);
  });
  it('same digits in another order, a missing board, five places, or another day: none', () => {
    expect(triplesOf(D, day(D).map(r => (r.scope === 'evening' && r.posted_order === '573' ? { ...r, posted_order: '375' } : r)))).toEqual([]);
    expect(triplesOf(D, day(D).filter(r => r.scope !== 'midday'))).toEqual([]);
    expect(triplesOf(D, day(D).slice(1))).toEqual([]);
    expect(triplesOf(D, day(Y))).toEqual([]);
  });
});

describe('Free is never handed a number or a place', () => {
  const noon = Date.parse(`${D}T17:00:00Z`), early = Date.parse(`${D}T11:00:00Z`);
  it('the phone answer: how many, after the All-Day board is open to Free; before that, not even that', () => {
    const rows = day(D) as never;
    expect(tripleAnswer(rows, false, D, noon)).toEqual({ n: 1 });
    expect(tripleAnswer(rows, false, D, early)).toEqual({ n: null });
    expect(tripleAnswer(rows, true, D, early)).toEqual({ n: null });   // OPEN-TIMES-1: 6 AM, Pro's boards open at 8:30
    expect(tripleAnswer(rows, true, D, noon)).toEqual({ n: 1, rows: [{ digits: '573', places: { allday: 2, midday: 4, evening: 1 } }] });
  });
  it('the covered drawing takes no property, and the sheet takes a count', () => {
    const art = bare('components/member/TripleArt.tsx');
    const covered = /export function TripleCovered\(\) \{[\s\S]*?\n\}\n/.exec(art)![0];
    expect(covered).not.toMatch(/digits|places|props/);
    expect(/export function TripleTop[\s\S]*?\n\}\n/.exec(art)![0]).not.toMatch(/digits|places|TripleArt /);
    expect(/export interface TripleFacts \{[^\n]*\}/.exec(bare('lib/memberTriple.ts'))![0]).not.toMatch(/digits|places|Triple\[\]/);
    const card = bare('components/member/Triple.tsx');
    for (const m of card.matchAll(/openPro\('triple', (\w+)\)/g)) expect(m[1]).toBe('free');
    expect(card).toContain('const mine = pro ? triplesOf(today, boards) : [];');
    expect(card).toContain('setN(tripleCount(a))');   // the only thing kept from the server's answer
  });
  it('the server draft: the Free branch returns n and nothing else, after the All-Day release', () => {
    const sql = bare('supabase/migrations/2026_12_16_triple_board.sql');
    const free = /IF NOT public\.is_pro\(\) THEN([\s\S]*?)END IF;\n\s*SELECT count\(\*\)/.exec(sql)![1];
    expect(free).toMatch(/site_board_released\(v_today, 'allday'\)/); expect(free).not.toMatch(/rows|digits|places|jsonb_agg/);
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.triple_boards(date, date) FROM PUBLIC, anon, authenticated;');
    expect(sql.match(/^GRANT .*$/gm)).toEqual(['GRANT EXECUTE ON FUNCTION public.member_triple() TO authenticated;', 'GRANT EXECUTE ON FUNCTION public.triple_board_days() TO anon, authenticated;']);
    expect(read('supabase/migrations/2026_12_16_triple_board.sql')).toMatch(/^-- APPLIED 2026-12-16 on the operator's yes/);
    expect(read('supabase/tests/triple_board_check.sql')).toMatch(/RAISE EXCEPTION 'RESULT %', out;\nEND \$\$;\s*$/);
  });
  it('functions not there, or an answer of another shape: nothing is shown', () => {
    for (const a of [null, undefined, [], {}, { n: null }, { n: '1' }, { n: 0 }, { n: 1.5 }]) expect(tripleCount(a)).toBe(0);
    for (const a of [null, [], {}, { days: 0, of: 9, from: D, through: D }, { days: 9, of: 3, from: D, through: D }]) expect(tripleDays(a)).toBeNull();
  });
});

describe('yesterday, for Free', () => {
  it('is shown when all three boards are open and were on time, and never depends on a match', () => {
    expect(tripleYesterday(D, day(Y), []).map(t => t.digits)).toEqual(['573']);
    expect(tripleYesterday(D, day(Y), null)).toEqual([]);                                         // times not read yet
    expect(tripleYesterday(D, day(Y), [{ slate_date: Y, scope: 'midday' }] as never)).toEqual([]);   // one board came late
    expect(tripleYesterday(D, day(Y).filter(r => r.scope !== 'evening'), [])).toEqual([]);          // Evening not open yet
    expect(bare('lib/memberTriple.ts') + bare('components/member/Triple.tsx')).not.toMatch(/getMatches|match_type|MatchRow/);
  });
});

describe('the words and the colour', () => {
  const all = strings(TRIPLE_COPY);
  it('no timer, no pressure, no promise, no count of matches, no "set after"', () => {
    for (const s of all) expect([s, /countdown|hurry|last chance|left\b|almost|only \{|guarante|predict|winn|\bhot\b|\bcold\b|overdue|trend|\bedge\b|lucky|matched|matches|after (the|its) draw|secret|formula/i.test(s)]).toEqual([s, false]);
    expect(all.filter(s => /likel/i.test(s))).toEqual([TRIPLE_COPY.sheet.plain]);
    expect(TRIPLE_COPY.sheet.plain).toBe('A number on all three boards is no likelier to be drawn than any other.');
    expect(bare('components/member/Triple.tsx') + bare('components/member/TripleArt.tsx')).not.toMatch(/setTimeout|setInterval|\$\s?\d/);
  });
  it('no figure is typed in: counts come from the server', () => {
    for (const s of all) expect([s, /\b\d+ (of|days)\b/.test(s)]).toEqual([s, false]);
  });
  it('one and many', () => { expect(nth(1, TRIPLE_COPY.free, TRIPLE_COPY.freeMany)).toBe('One exact order is on all three boards today. Pro sees which.'); expect(nth(2, TRIPLE_COPY.free, TRIPLE_COPY.freeMany)).toBe('2 exact orders are on all three boards today. Pro sees which.'); });
  it('ember, never gold: gold is the button only', () => {
    expect(bare('components/member/TripleArt.tsx') + bare('components/TripleMark.tsx')).not.toMatch(/colors\.(gold|premium)/);
    expect(read('components/PickCard.tsx')).toContain("!isHit && triple && { borderColor: colors.orange");
    expect(read('components/SlatePosterCard.tsx')).toContain('isHit ? stampColor : ember ? colors.orange : tc');
  });
});

describe('where it is, and where it is not', () => {
  it('web Home and Slates, phone Home and Slates; the sheet opens from a tap', () => {
    expect(read('components/member/MemberHome.tsx')).toContain('<TripleBanner ');   // WEB-2 section 2: a slim banner on Home expect(read('components/member/MemberSlates.tsx')).toContain('<TripleSlim ');
    expect(read('app/(tabs)/index.tsx')).toContain('<PhoneTriple read={triple}'); expect(read('app/(tabs)/explore.tsx')).toContain('<PhoneTriple read={triple} slim');
    for (const m of bare('components/member/Triple.tsx').matchAll(/openPro\(/g)) expect(bare('components/member/Triple.tsx').slice(Math.max(0, m.index! - 20), m.index!)).toMatch(/onPress=\{\(\) => $/);
  });
  it('the Home banner is the title, one line and one button; the rarity line stays in the Pro sheet and on the number page', () => {
    const src = read('components/member/Triple.tsx'), b = src.slice(src.indexOf('export function TripleBanner('), src.indexOf('export function TripleSlim('));
    expect(b.length).toBeGreaterThan(100);
    expect(b).not.toMatch(/T\.rare|TripleArt|TripleCovered/);
  });
  it('the plain view the reels film reads nothing, and the phone never says the number is among six it can see', () => {
    expect(read('app/(tabs)/index.tsx')).toContain('usePhoneTriple(!isFree, !coffeeMode,');
    expect(read('components/PhoneTriple.tsx')).toContain('showsSix={false}');
  });
  it('not on the public site or the join page, but for its name in the Pro list (Ledger, WELCOME-2 D)', () => {
    const walk = (d: string): string[] => readdirSync(join(__dirname, '..', d), { withFileTypes: true }).flatMap(e => e.name === 'node_modules' || e.name === 'dist' ? [] : e.isDirectory() ? walk(`${d}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${d}/${e.name}`] : []);
    for (const f of [...walk('site'), ...walk('join'), 'app/sign-in.tsx']) expect([f, /tripleCopy|memberTriple|TRIPLE BOARD/i.test(f === 'site/render.ts' ? read(f).replace(/(, and t|')he Triple Board Signal['`]|'Triple Board Signal'/gi, '') : read(f))]).toEqual([f, false]);
  });
});

it('how often a triple is posted never stands beside a match count: the sheet says it, Home and Slates do not', () => {
  expect(read('components/member/Triple.tsx')).not.toContain('rareLine');
  expect(read('components/member/TripleArt.tsx')).toMatch(/export function TripleTop[\s\S]*rareLine\(days\)/);
});

describe('after the day is over: the mark on Results and the tile in "As Pro saw it"', () => {
  const past = bare('components/member/TripleDay.tsx'), saw = bare('components/member/ProSaw.tsx');
  it('finished days only, for every member, and a board not served to this member means no mark', () => {
    const rows = [...day(D), ...day(Y)];
    expect([...triplePast(D, rows).keys()]).toEqual([Y]);                                         // never today, for Pro either
    expect(triplePast(D, rows).get(Y)!.map(t => t.digits)).toEqual(['573']);
    expect(triplePast(D, day(Y).filter(r => r.scope !== 'evening')).size).toBe(0);                // Free, before Evening opens
    expect(triplePast(D, [...board(Y, 'allday', ['111', '222', '333', '444', '555', '666'])]).size).toBe(0);
  });
  it('it reads no match, says no total, and shows nothing when the boards cannot be read', () => {
    expect(past).not.toMatch(/getMatches|match_type|MatchRow|colors\.(gold|premium)|openPro|useProSheet/);
    expect(past).toContain('catch {');
    for (const f of [past, bare('components/member/MemberResultsAll.tsx'), bare('components/member/MemberResultsTab.tsx')]) expect(f).not.toMatch(/(marked|triples)\.size\}|\{triples\??\.length\}/);
  });
  it('on the day view, the date control, the state calendar and past results', () => {
    const all = bare('components/member/MemberResultsAll.tsx'), tab = bare('components/member/MemberResultsTab.tsx');
    expect(all).toContain('<TripleDayLine date={d.date} triples={triples} />'); expect(all).toContain('marked.has(date) ? <TripleDot />');
    expect(tab).toContain('<TripleDayLine date={date} triples={marked.get(date)} />'); expect(tab).toContain('marked.has(date) ? <TripleDot size={10} />');
  });
  it('the triple tile keeps its size and its stamp, match or no match: only the frame and the mark change', () => {
    const tile = /function Tile\([\s\S]*?\n\}\n/.exec(saw)![0], mini = /function Mini\([\s\S]*?\n\}\n/.exec(saw)![0];
    expect(tile).toContain("height: 58"); expect(mini).toContain('height: 34');
    for (const f of [tile, mini]) { expect(f).not.toMatch(/(height|flexBasis|fontSize): triple/); expect(f).toContain('borderColor: triple ? ember : hit ? look.fill'); expect(f).toContain('backgroundColor: hit ? look.fill'); }
  });
});
