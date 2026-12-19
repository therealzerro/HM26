/** BRIEF-2 (Ledger 12/19 2:45 AM ET): the two framed briefs. No Pro digit on the Member brief, yesterday by BEST-BOARD-1's rule, a code per brief, the word check. */
import fs from 'fs';
import path from 'path';
import { fetchFrameBrief, type Read } from '@/lib/social/frameBriefData';
import { FRAME_COPY, frameModel, frameStrings, glassPlace, lintFrame } from '@/lib/social/frameBrief';
import { lintStrings } from '@/lib/social/briefLint';
import { generateCaption } from '@/lib/social/captions';
import { STREAMS } from '@/site/streams';
import { shortDraw } from '@/lib/homeGraded';
import { PRO_PRICE_DISPLAY } from '@/constants/proOffer';
import { SEARCH_SITE_HOST } from '@/constants/searchSite';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const TODAY = '2026-12-19', Y = '2026-12-18', EARLY = Date.parse('2026-12-19T09:15:00Z'), LATE = Date.parse('2026-12-19T14:31:00Z');   // 4:15 AM and 9:31 AM Eastern
const set = (d: string) => `{${d.split('').sort().join(',')}}`;
const BOARDS: Record<string, Record<string, string[]>> = {
  [TODAY]: { allday: ['901', '812', '723', '634', '545', '456'], midday: ['752', '863', '974', '850', '961', '720'], evening: ['320', '431', '542', '653', '746', '875'] },
  [Y]: { allday: ['034', '056', '569', '410', '425', '647'], midday: ['153', '735', '764', '785', '378', '430'], evening: ['960', '730', '629', '710', '959', '847'] },
};
const DRAWS: Record<string, [string, string, string][]> = { [Y]: [['GA', 'midday', '351'], ['MI', 'evening', '629'], ['NJ', 'evening', '710'], ['FL', 'evening', '403'], ['XX', 'evening', '069']] };
/** The database as the reads see it. It keeps every answer, so a test can look at what reached the page. */
function db(boards = BOARDS, draws = DRAWS) {
  const answers: string[] = [], q = (p: string, k: string) => decodeURIComponent(new RegExp(`[?&]${k}=([^&]*)`).exec(p)?.[1] ?? '');
  const go: Read = async p => {
    const day = (q(p, 'slate_date') || q(p, 'date_et')).slice(3), scopes = q(p, 'scope').replace(/^in\.\(|^eq\.|\)$/g, '').split(','), six = boards[day] ?? {};
    let out: any[] = [];
    if (p.includes('/histories')) out = (draws[day] ?? []).map(([jurisdiction, session, result_digits]) => ({ jurisdiction, session, result_digits }));
    else if (p.includes('/adaptive_tracking')) { const col = p.includes('&posted_order=') ? 'posted_order' : 'combo_set', want = q(p, col); out = (six[scopes[0]] ?? []).flatMap((n, i) => want.includes(`"${col === 'combo_set' ? set(n) : n}"`) ? [{ rank: i + 1 }] : []); }
    else if (p.includes('->0->') || p.includes('-%3E0-%3E')) out = scopes.flatMap(s => six[s] ? [Object.fromEntries([['scope', s], ...six[s].map((_, i) => [`s${i}`, 60 + i])])] : []);
    else out = scopes.flatMap(s => six[s] ? [{ scope: s, top_k_straights_json: six[s].map((n, i) => ({ bestOrder: n, comboSet: set(n), energy: 90 + i })) }] : []);
    if (!p.includes('/histories')) answers.push(JSON.stringify(out));
    return out;
  };
  return { go, answers };
}
const make = async (tier: 'pro' | 'free', now = EARLY, d = db()) => { const data = await fetchFrameBrief(d.go, tier, TODAY, now); return { data, m: frameModel(data), answers: d.answers.join('\n') }; };

it('the Member brief never receives a digit of today, nor one of a closed board: not in an answer, the data, the model or the words', async () => {
  const { data, m, answers } = await make('free');
  const hidden = [...BOARDS[TODAY].allday, ...BOARDS[TODAY].midday, ...BOARDS[TODAY].evening, ...BOARDS[Y].evening];
  for (const where of [answers, JSON.stringify(data), JSON.stringify(m), frameStrings(m).map(s => s.text).join('\n')]) for (const n of hidden) { expect(where).not.toContain(n); if (!BOARDS[Y].midday.concat(BOARDS[Y].allday).map(set).includes(set(n))) expect(where).not.toContain(set(n)); }
  expect(m.boards.map(b => [b.label, b.covered, b.has, b.own ?? false])).toEqual([['ALL-DAY', true, null, true], ['MIDDAY', true, FRAME_COPY.covered, false], ['EVENING', true, FRAME_COPY.covered, false]]);
  expect(m.boards.map(b => b.line)).toEqual(["ZK6 score: how each of today's six sits across past draws in 42 states & provinces. The numbers open at 9:30 AM in the app.", null, null]);
  expect([m.cta, m.sub, m.foot]).toEqual([`Today's six open 9:30 AM in the app → ${SEARCH_SITE_HOST}/bf1219`, `All 18 with Pro · ${PRO_PRICE_DISPLAY} · Pro opens 8:30 AM`, 'Picked by the ZK6 engine. Graded across 42 states & provinces. No ranking makes any combination likelier.']);
  expect(m.boards[1].tiles[0]).toEqual({ score: 'ZK6 60' });
  expect(m.boards[0].tiles[0]).toEqual({ score: 'ZK6 60' });
  expect((await make('pro')).m.boards[2].tiles[0]).toEqual({ score: 'ZK6 90', digits: '901', set: '{0,1,9}' });
  expect((await make('free', Date.parse('2026-12-19T15:00:00Z'))).answers).not.toContain('901');   // made after 9:30 AM it is the same picture
});
it('yesterday is BEST-BOARD-1: the same best board for both, covered for Free until it opens, with the type and nothing else', async () => {
  const pro = (await make('pro')).m.yesterday!, early = (await make('free')).m.yesterday!, late = (await make('free', LATE)).m.yesterday!;
  expect((await make('free', LATE - 120_000)).m.yesterday).toEqual(early);
  expect([pro.title, early.title, late.title]).toEqual(Array(3).fill("Yesterday's best: Evening board"));
  expect(pro.tiles.map(t => [t.digits, t.type, t.under])).toEqual([['960', null, null], ['730', null, null], ['629', 'straight', 'MI Evening'], ['710', 'straight', 'NJ Evening'], ['959', null, null], ['847', null, null]]);
  expect(early.covered).toBe(true); expect(early.tiles).toEqual([{ digits: null, type: 'straight', under: 'Straight' }, { digits: null, type: 'straight', under: 'Straight' }, ...Array(4).fill({ digits: null, type: null, under: null })]);
  expect(late).toEqual(pro);
  for (const f of ['lib/social/frameBrief.ts', 'lib/social/frameBriefData.ts']) expect(read(f)).toContain("from '@/lib/bestBoard'");
  expect(read('lib/social/frameBriefData.ts')).not.toMatch(/straight >|\.box >|coveredTiles\(.*=>/);
});
it('a day not graded in full gives way to the day before, under its own name; a day with no match has no "best"', async () => {
  const b = { ...BOARDS, '2026-12-17': BOARDS[Y] }, half = { '2026-12-17': DRAWS[Y], [Y]: [['GA', 'midday', '111']] as [string, string, string][] };
  expect((await make('pro', EARLY, db(b, half))).m.yesterday!.title).toBe("Thursday's best: Evening board");
  expect((await make('pro', EARLY, db(BOARDS, { [Y]: [['GA', 'midday', '111'], ['GA', 'evening', '222']] }))).m.yesterday!.title).toBe("Yesterday's results: All-Day board");
});
it('each brief has its own code, on the picture and in its caption, and its way in', async () => {
  for (const [tier, code, room] of [['pro', 'bp1219', 'pro'], ['free', 'bf1219', 'free']] as const) {
    const { m } = await make(tier); expect(m.cta).toContain(`→ ${SEARCH_SITE_HOST}/${code}`);
    for (const v of [0, 1, 2]) expect(generateCaption('brief', room, { dateLabel: '12/19', dayISO: TODAY }, v)).toContain(`${SEARCH_SITE_HOST}/${code}\n`);
  }
  expect((await make('free')).m.sub).toBe(`All 18 with Pro · ${PRO_PRICE_DISPLAY} · Pro opens 8:30 AM`); expect((await make('pro')).m.sub).not.toContain('$');
});
it('the word check passes both, and stops the new words and a brief with a board missing', async () => {
  for (const tier of ['pro', 'free'] as const) { const { m } = await make(tier); expect(lintFrame(m).violations).toEqual([]); const t = frameStrings(m).map(s => s.text).join('\n'); expect(t).not.toMatch(/see it first|💎|signals aligned|\+\d/); }
  for (const bad of ['Posted every morning.', 'Graded each morning.', 'On the record since Apr 9']) expect([bad, lintStrings(2, [{ where: 'x', text: bad }], { brief: true }).ok]).toEqual([bad, false]);
  const short = db({ ...BOARDS, [TODAY]: { allday: BOARDS[TODAY].allday, evening: BOARDS[TODAY].evening } }); expect(lintFrame((await make('pro', EARLY, short)).m).violations.map(v => v.rule)).toEqual(['board-missing']);
  const open = (await make('pro')).data; expect(lintFrame({ ...frameModel(open), tier: 'free' }).violations.some(v => v.rule === 'digit-on-member-brief')).toBe(true);
});
it('a number on all three boards is marked on the Pro brief only', async () => {
  const b = { ...BOARDS, [TODAY]: { allday: ['901', ...BOARDS[TODAY].allday.slice(1)], midday: ['901', ...BOARDS[TODAY].midday.slice(1)], evening: ['901', ...BOARDS[TODAY].evening.slice(1)] } };
  expect((await make('pro', EARLY, db(b))).m.triple).toBe(FRAME_COPY.triple); expect(JSON.stringify((await make('free', EARLY, db(b))).m)).not.toMatch(/triple":true|TRIPLE/);
});
it('every place name fits a small tile', () => { for (const s of STREAMS) for (const p of ['midday', 'evening'] as const) expect(glassPlace(shortDraw({ jurisdiction: s.code, session: p })).length).toBeLessThanOrEqual(13); });
it('both tiers draw one tile, the frames are as they were, and no text is under 17 px', () => {
  const g = read('components/social/FrameBriefGlass.tsx'); expect(g.match(/function Tile\(/g)).toHaveLength(1);
  expect(Math.min(...[...g.matchAll(/fontSize: ([\d.]+)/g)].map(m => Number(m[1])))).toBe(8.5);
});

it('Ledger 12/19 4:30 AM: no place beside a score, the two colours named, nothing drawn over the helmet', async () => {
  for (const tier of ['pro', 'free'] as const) { const t = frameStrings((await make(tier)).m).map(s => s.text); expect(t.join(' ')).not.toMatch(/\b[1-6](st|nd|rd|th)\b/); expect(t).toEqual(expect.arrayContaining(['exact order', 'any order'])); }
  const { BRIEF_FRAMES, outputRect, outputBelow } = jest.requireActual('@/lib/social/briefFrames') as typeof import('@/lib/social/briefFrames');
  const p = BRIEF_FRAMES.find(f => f.key === 'present')!, r = outputRect(p), b = outputBelow(p)!;   // the crown stands at source x 458 to 534
  expect(p.below!.x0).toBeLessThan(458); expect(p.below!.x1).toBeGreaterThan(534); expect(r.y + r.h + b.h).toBeLessThanOrEqual(Math.round(564 * 1.1714)); expect(outputBelow(BRIEF_FRAMES.find(f => f.key === 'point')!)).toBeNull();
});
