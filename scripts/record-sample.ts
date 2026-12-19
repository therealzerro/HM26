/**
 * JOIN-PROOF-1 — made-up rows for the record's tests and pictures. Nothing here is a real board or a real draw.
 * 120 days back from `today`, every stream: one late board (5 days back), one day with no board (9 days back), one exact match
 * yesterday in Florida and one 70 days back, box matches spread over the states, today's board not graded.
 */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { PRO_PRICE_DISPLAY } from '../constants/proOffer';
import { STREAMS } from '../site/streams';

export const TODAY = '2026-12-18', NOW = new Date('2026-12-18T17:10:00Z');
export const ago = (n: number) => new Date(Date.parse(TODAY + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10);
export const LATE = ago(5), NONE = ago(9), EXACT = ago(1), OLD_EXACT = ago(70);
const rnd = (n: number) => { const x = Math.sin(n * 9301 + 49297) * 233280; return x - Math.floor(x); };
export const six = (n: number): string[] => [0, 1, 2, 3, 4, 5].map(k => String(Math.floor(rnd(n * 37 + k * 101 + 3) * 1000)).padStart(3, '0'));

/** `best` (BEST-BOARD-1): yesterday's Midday and Evening boards too. Evening is the best of the three: two exact matches and one in any order. */
export const PRO_SIX = { midday: ['112', '334', '556', '778', '990', '121'], evening: ['413', '527', '639', '742', '856', '968'] } as const;
export function recordSample(o: { best?: boolean; lateEvening?: boolean } = {}): object {
  const boards: object[] = [], matches: object[] = [], days: object[] = [], results: object[] = [];
  for (let n = 0; n <= 120; n++) {
    const d = ago(n), s = six(n);
    for (const st of STREAMS) for (const session of st.sessions) if (n) { const r = String(Math.floor(rnd(n * 7 + st.code.charCodeAt(0) * 11 + (session === 'midday' ? 1 : 2)) * 1000)).padStart(3, '0'); results.push({ jurisdiction: st.code, game: st.game, date_et: d, session, result_digits: r, comboset_sorted: '', checked: true, draw_no: 1 }); }
    if (d === NONE) continue;
    s.forEach((posted_order, k) => boards.push({ slate_date: d, scope: 'allday', rank: k + 1, posted_order, energy: 98.4 - k * 6, board_set_at: `${d}T${d === LATE ? '19:00' : '12:31'}:00+00:00`, after_draw: false }));
    days.push({ slate_date: d, scope: 'allday', midday_rows: n ? 38 : 0, evening_rows: n ? 39 : 0, graded_final: n > 0 });
    if (!n) continue;
    const at = (rank: number, jurisdiction: string, session: string, match_type: string) => matches.push({ slate_date: d, scope: 'allday', rank, posted_order: s[rank - 1], jurisdiction, session, match_type, after_draw: d === LATE && session === 'midday' });
    if (d === EXACT) { at(2, 'FL', 'midday', 'straight'); at(2, 'OH', 'evening', 'box'); at(5, 'GA', 'evening', 'box'); continue; }
    if (d === OLD_EXACT) at(4, 'FL', 'evening', 'straight');
    if (n % 7 === 4) continue;   // a day with no match at all
    for (let k = 0; k < 3; k++) { const st = STREAMS[(n * 5 + k * 13) % STREAMS.length]; at(1 + ((n + k * 2) % 6), st.code, st.sessions[(n + k) % st.sessions.length], k === 2 && n % 11 === 0 ? 'straight' : 'box'); }
    if (n % 9 === 0) at(3, 'FL', 'evening', 'box');
  }
  if (o.best) for (const scope of ['midday', 'evening'] as const) {
    PRO_SIX[scope].forEach((posted_order, k) => boards.push({ slate_date: EXACT, scope, rank: k + 1, posted_order, energy: 96 - k * 5, board_set_at: `${EXACT}T12:31:00+00:00`, after_draw: scope === 'evening' && !!o.lateEvening }));
    days.push({ slate_date: EXACT, scope, midday_rows: 38, evening_rows: 39, graded_final: true });
    const at = (rank: number, jurisdiction: string, match_type: string) => matches.push({ slate_date: EXACT, scope, rank, posted_order: PRO_SIX[scope][rank - 1], jurisdiction, session: scope, match_type, after_draw: scope === 'evening' && !!o.lateEvening });
    if (scope === 'evening') { at(3, 'MI', 'straight'); at(5, 'NJ', 'straight'); at(5, 'OH', 'box'); at(2, 'GA', 'box'); } else at(4, 'TX', 'box');
  }
  return { boards, matches, days, results, config: { pro_price_display: PRO_PRICE_DISPLAY, social_free_group_url: 'https://www.facebook.com/groups/3851453614997541' }, cutoffs: STREAMS.flatMap(s => s.sessions.map(z => ({ stream: s.code, name: z, cutoff_et: z === 'midday' ? '12:30:00' : '21:00:00', no_sunday: false }))) };
}
export function recordSampleFile(o: Parameters<typeof recordSample>[0] = {}): string {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'record-')), 'sample.json'); fs.writeFileSync(f, JSON.stringify(recordSample(o))); return f;
}
