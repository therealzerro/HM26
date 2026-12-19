/** M5-R (Ledger 2026-12-15 7:39 PM, part C) — the web app's Results tab. */
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  allStatesTable, chipCounts, digitsKey, drawBlocks, fitsChip, freeFloor, lastSeven, monthEnd, monthWeeks, multiKeys, nextMonth, openFrom, parsePrefs, parseRecent,
  partNames, prevMonth, progress, pushRecent, shown, stateLinks, streamBySlug, traceCount, traced, validMonth, DEFAULT_PREFS,
} from '@/lib/memberResultsView';
import { RESULTS_COPY } from '@/constants/memberResultsCopy';
import { STREAMS } from '@/site/streams';
import type { ResultRow } from '@/lib/memberData';

const row = (jurisdiction: string, session: 'midday' | 'evening', result_digits: string, date_et = '2026-12-14'): ResultRow => ({ date_et, jurisdiction, session, result_digits, game: 'Pick 3', comboset_sorted: digitsKey(result_digits) } as ResultRow);
const root = join(__dirname, '..');
const read = (f: string) => readFileSync(join(root, f), 'utf8');

describe('R1: the state list', () => {
  const links = stateLinks();
  it('lists every covered state by full name, A to Z, and Maryland is not in the app', () => {
    expect(links.map(l => l.name)).toEqual([...links.map(l => l.name)].sort((a, b) => a.localeCompare(b)));
    expect(links.some(l => /Maryland|Puerto Rico/.test(l.name))).toBe(false);
    expect(new Set(links.map(l => l.code)).size).toBe(STREAMS.length);
  });
  it('Maine, New Hampshire and Vermont each show and open the shared draw; D.C. is written out; Canada is its own list', () => {
    const tri = ['Maine', 'New Hampshire', 'Vermont'].map(n => links.find(l => l.name === n)!);
    expect(new Set(tri.map(l => l.slug)).size).toBe(1);
    expect(links.find(l => l.code === 'DC')!.name).toBe('Washington, D.C.');
    expect(links.filter(l => l.country === 'ca').length).toBeGreaterThan(0);
    expect(links.filter(l => l.country === 'ca').every(l => ['ON', 'QC', 'W.Canada'].includes(l.code))).toBe(true);
  });
  it('a slug that is not a stream opens nothing', () => { expect(streamBySlug('maryland')).toBeUndefined(); expect(streamBySlug('florida')!.code).toBe('FL'); });
  it('recent states: newest first, three at most, no repeats, unknown codes dropped', () => {
    expect(pushRecent(['FL', 'GA', 'TX'], 'GA')).toEqual(['GA', 'FL', 'TX']);
    expect(pushRecent(['FL', 'GA', 'TX'], 'NY')).toEqual(['NY', 'FL', 'GA']);
    expect(parseRecent('["FL","MD","zz"]')).toEqual(['FL']); expect(parseRecent('not json')).toEqual([]);
  });
});

describe('T1 trace and T2 sorted', () => {
  it('trace is the same three digits in any order', () => {
    expect(traced('472', '274')).toBe(true); expect(traced('277', '274')).toBe(false); expect(traced('274', null)).toBe(false);
    expect(traceCount([row('FL', 'midday', '274'), row('GA', 'evening', '742'), row('TX', 'midday', '275')], '427')).toBe(2);
  });
  it('sorted shows digits low to high; dashes are display only', () => {
    expect(shown('874', false)).toBe('874'); expect(shown('874', true)).toBe('478'); expect(shown('874', false, true)).toBe('8-7-4'); expect(shown('874', true, true)).toBe('4-7-8');
  });
  it('settings kept on the device fall back to the defaults', () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS); expect(parsePrefs('{"sorted":true,"compact":"yes","x":1}')).toEqual({ ...DEFAULT_PREFS, sorted: true });
    expect(DEFAULT_PREFS).toEqual({ sorted: false, us: true, canada: true, dashes: true, compact: false });
  });
});

describe('R2: draw blocks and the last seven days', () => {
  it('the four streams with more than two draws: each part of the day carries its draw names (the mapping reported to Ledger)', () => {
    const names = (code: string) => { const s = STREAMS.find(x => x.code === code)!; return [partNames(s, 'midday'), partNames(s, 'evening')]; };
    expect(names('TX')).toEqual([['Morning', 'Day'], ['Evening', 'Night']]);
    expect(names('GA')).toEqual([['Midday'], ['Evening', 'Night']]);
    expect(names('DC')[1]).toHaveLength(2); expect(names('DC')[0]).toHaveLength(1);
    expect(names('TN')).toEqual([['Morning', 'Midday'], ['Evening']]);
  });
  it('a draw not in yet is a block with no number; seven days run oldest to newest', () => {
    const fl = STREAMS.find(s => s.code === 'FL')!;
    const b = drawBlocks(fl, [row('FL', 'midday', '274')], '2026-12-14');
    expect(b.map(x => x.numbers)).toEqual([['274'], []]);
    const seven = lastSeven(fl, [row('FL', 'midday', '274')], '2026-12-15');
    expect(seven[0].days.map(d => d.date)).toEqual(['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15']);
    expect(seven[0].days[5].numbers).toEqual(['274']);
  });
});

describe('R3 and R4: months', () => {
  it('month arithmetic', () => {
    expect(monthEnd('2026-02')).toBe('2026-02-28'); expect(prevMonth('2026-01')).toBe('2025-12'); expect(nextMonth('2026-12')).toBe('2027-01');
    expect(validMonth('2026-13', '2026-12')).toBe('2026-12'); expect(validMonth('2026-11', '2026-12')).toBe('2026-11');
  });
  it('the calendar runs Sunday to Saturday', () => {
    const w = monthWeeks('2026-12');
    expect(w.every(x => x.length === 7)).toBe(true); expect(w[0]).toEqual([null, null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
    expect(w.flat().filter(Boolean)).toHaveLength(31);
  });
  it('Free opens the last 45 days (CTA-2 item 2), Pro the whole record', () => {
    expect(freeFloor('2026-12-15')).toBe('2026-11-01');
    expect(openFrom(false, '2026-12-15', '2026-04-09')).toBe('2026-11-01'); expect(openFrom(true, '2026-12-15', '2026-04-09')).toBe('2026-04-09');
    expect(openFrom(false, '2026-04-20', '2026-04-09')).toBe('2026-04-09');
  });
});

describe('R5: the all-states table', () => {
  const rows = [row('FL', 'midday', '274'), row('GA', 'evening', '472'), row('GA', 'evening', '115'), row('TX', 'midday', '777'), row('ON', 'evening', '115')];
  it('every stream A to Z, the member\'s state first and still in its place; the checkboxes drop a country', () => {
    const t = allStatesTable(rows, { us: true, canada: true, mine: ['FL'] });
    expect(t[0].mine).toBe(true); expect(t[0].stream.code).toBe('FL'); expect(t).toHaveLength(STREAMS.length + 1);
    expect(t.slice(1).map(r => r.name)).toEqual([...t.slice(1).map(r => r.name)].sort((a, b) => a.localeCompare(b)));
    expect(allStatesTable(rows, { us: true, canada: false, mine: [] }).some(r => r.stream.code === 'ON')).toBe(false);
    expect(allStatesTable(rows, { us: false, canada: true, mine: [] }).every(r => ['ON', 'QC', 'W.Canada'].includes(r.stream.code))).toBe(true);
  });
  it('two draws in one part stack in one cell; a part a stream does not hold is marked', () => {
    const t = allStatesTable(rows, { us: true, canada: true, mine: [] });
    expect(t.find(r => r.stream.code === 'GA')!.cells.evening.numbers).toEqual(['472', '115']);
    const one = STREAMS.find(s => s.sessions.length === 1);
    if (one) { const missing = one.sessions[0] === 'midday' ? 'evening' : 'midday'; expect(t.find(r => r.stream.code === one.code)!.cells[missing].has).toBe(false); }
  });
  it('the chips describe, with their counts: doubles, triples, drawn in 2+ cells in any order', () => {
    expect(chipCounts(rows)).toEqual({ doubles: 2, triples: 1, multi: 4 });
    const multi = multiKeys(rows);
    expect(fitsChip('472', ['multi'], multi)).toBe(true); expect(fitsChip('777', ['multi'], multi)).toBe(false); expect(fitsChip('777', ['triples'], multi)).toBe(true); expect(fitsChip('115', [], multi)).toBe(false);
  });
  it('the count of draws in never passes the count of draws there are, and the member\'s extra row is not counted twice', () => {
    const p = progress(allStatesTable(rows, { us: true, canada: true, mine: ['FL'] }));
    expect(p.n).toBe(5); expect(p.m).toBeGreaterThan(STREAMS.length);
  });
});

describe('the words and the rules for all of C', () => {
  const words = JSON.stringify(RESULTS_COPY);
  it('Ledger\'s strings are word for word', () => {
    expect(RESULTS_COPY.title).toBe('Pick 3 Results'); expect(RESULTS_COPY.allH).toBe('Pick 3 Results: All States');
    expect(RESULTS_COPY.notIn).toBe('Not in yet.'); expect(RESULTS_COPY.trace).toBe('{digits}: drawn {n} times here'); expect(RESULTS_COPY.every).toBe('Every draw of {digits}');
    expect(RESULTS_COPY.foot).toBe('Results are entered by hand from published results. Check your ticket with your state lottery.');
    expect(RESULTS_COPY.tableNote).toBe('This table shows what was drawn. It does not show what will be drawn.');
    expect([RESULTS_COPY.live, RESULTS_COPY.allIn]).toEqual(['Live · {n} of {m} in', 'All {m} in']); expect(RESULTS_COPY.graded).toBe('Graded {day}');
    expect(RESULTS_COPY.chips).toEqual({ doubles: 'Doubles', triples: 'Triples', multi: 'Drawn in 2+ states' });
    expect(RESULTS_COPY.checks).toEqual({ us: 'United States', canada: 'Canada', dashes: 'Separate numbers with dashes', compact: 'Compact table' });
    expect([RESULTS_COPY.filter, RESULTS_COPY.done, RESULTS_COPY.clearFilters]).toEqual(['Filter', 'Done', 'Clear filters']);   // WEB-2 section 1: one Filter button
  });
  it('describe, never rank: no ranking word, no R-B word, no sums, prizes, odds or timers; no partial-match wording', () => {
    expect(words).not.toMatch(/\bmost\b|\bleast\b|\btop\b|hot|cold|overdue|\bdue\b|trend|edge|\bsum\b|prize|payout|odds|countdown|one away|near miss|likely|will be drawn next|predict/i);
  });
  it('the screens read through the member functions only, and sort no numbers by a count', () => {
    for (const f of ['components/member/MemberResultsTab.tsx', 'components/member/MemberResultsAll.tsx', 'components/member/ResultsParts.tsx', 'lib/memberResultsView.ts']) {
      const src = read(f);
      expect(src).not.toMatch(/fetchFromSupabase|rest\/v1|lib\/supabase/);
      expect(src).not.toMatch(/sort\(\([^)]*\)\s*=>\s*[^)]*\.(n|count|length)\b/);
      expect(src).not.toMatch(/setInterval|setTimeout\([^)]*nextDraw/);
    }
  });
  it('the routes: /results, and one screen for everything under it', () => {
    expect(read('app/(member)/results/index.tsx')).toContain("from '@/components/member/MemberResultsTab'");
    expect(read('app/(member)/results/[...path].tsx')).toContain("from '@/components/member/MemberResultsTab'");
    const tab = read('components/member/MemberResultsTab.tsx');
    for (const p of ['/past/', '/calendar/']) expect(tab).toContain(p);
    // Operator, 2026-12-16: the tab opens on the all-states table, on the web and on the phone (both routes are this one screen).
    expect(read('app/(tabs)/results/index.tsx')).toContain("from '@/components/member/MemberResultsTab'");
    expect(tab).toContain('if (!stream) return <MemberResultsAll />;'); expect(tab).toContain("if (seg[0] === 'states') return <Root />;");
    expect(streamBySlug('states')).toBeUndefined(); expect(streamBySlug('all')).toBeUndefined();
    const all = read('components/member/MemberResultsAll.tsx');
    expect(all).toContain("to('/results/states')"); expect(all).toContain('{r.mine ? <Text'); expect(RESULTS_COPY.byState).toBe('By state');
    expect(read('app/(member)/_layout.tsx')).toMatch(/\['results', 'Results'/);
  });
});
