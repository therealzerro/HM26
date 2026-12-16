/**
 * MKT-108 M5 — made-up rows for local pictures of the member build. Nothing here is a real board.
 * Shared by member-preview-shots.ts and member-review-shots.ts.
 */
import { STREAMS } from '../site/streams';
import { maxFor } from '../lib/resultGuard';

const et = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
export const today = et(new Date());
export const day = (n: number) => new Date(Date.parse(today + 'T12:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);
const SAMPLE = ['681', '274', '905', '338', '160', '729'];
const rnd = (seed: number) => { const x = Math.sin(seed * 9301 + 49297) * 233280; return x - Math.floor(x); };
function boards(from: string, to: string, pro: boolean) {
  const rows: unknown[] = [];
  for (let i = -44; i <= 0; i++) {
    const d = day(i); if (d < from || d > to) continue;
    for (const [si, scope] of (['allday', 'midday', 'evening'] as const).entries()) {
      if (!pro && i === 0 && scope !== 'allday') continue;
      SAMPLE.forEach((n, k) => rows.push({ slate_date: d, scope, rank: k + 1, posted_order: i === 0 ? String((Number(n) + si * 111) % 1000).padStart(3, '0') : String(Math.floor(rnd(i * 31 + si * 7 + k) * 1000)).padStart(3, '0'), combo_set: n, board_set_at: `${d}T12:5${k}:00Z`,
        energy_score: Math.round(98 - k * 7 - rnd(i + k) * 6), signal_box: 0.9 - k * 0.09, signal_pburst: 0.75 - k * 0.07, signal_co: 0.6 + (k % 2) * 0.2, signal_burst: 0.4 + k * 0.05 }));
    }
  }
  return rows;
}
const matches = (from: string, to: string) => [
  { slate_date: today, scope: 'allday', rank: 2, posted_order: '274', jurisdiction: 'FL', session: 'midday', result_digits: '274', match_type: 'straight' },
  { slate_date: today, scope: 'allday', rank: 4, posted_order: '338', jurisdiction: 'NJ', session: 'midday', result_digits: '833', match_type: 'box' },
  { slate_date: day(-1), scope: 'allday', rank: 1, posted_order: '512', jurisdiction: 'GA', session: 'evening', result_digits: '215', match_type: 'box' },
].filter(m => m.slate_date >= from && m.slate_date <= to);
// M5-R: every stream, 45 days, each part of the day as many draws as the stream holds there. Today: most Midday draws in, no Evening yet.
const results = (from: string, to: string, stream?: string | null) => {
  const rows: unknown[] = [];
  for (let n = 0; n >= -44; n--) {
    const d = day(n); if (d < from || d > to) continue;
    STREAMS.forEach((st, i) => {
      if (stream && st.code !== stream) return;
      st.sessions.forEach((s, k) => {
        if (n === 0 && (s === 'evening' || i % 3 === 2) && st.code !== 'FL' && st.code !== 'NJ') return;
        if (n === 0 && s === 'evening') return;
        for (let x = 0; x < maxFor(st.code, s); x++) {
          const made = String(Math.floor(rnd(i * 97 + k * 13 + x * 5 - n * 131) * 1000)).padStart(3, '0');
          const digits = n === 0 && st.code === 'FL' && k === 0 ? '274' : n === 0 && st.code === 'NJ' && k === 0 ? '833' : n === 0 && st.code === 'OH' && k === 0 ? '383' : n === -1 && st.code === 'GA' && s === 'evening' && x === 0 ? '215' : made;
          rows.push({ date_et: d, jurisdiction: st.code, game: st.game, session: s, result_digits: digits, comboset_sorted: digits.split('').sort().join('') });
        }
      });
    });
  }
  return rows;
};

// The digit pairs of the number asked about (two sorted digits each), with made-up counts.
const samplePairs = (d: string) => [...new Set([d[0] + d[1], d[1] + d[2], d[0] + d[2]].map(x => x.split('').sort().join('')))].sort().map((pair, i) => ({ pair, drawn: [983, 1011, 968][i], last: day(-1 - (i % 2)) }));
/** The answer a signed-in member's call gets, by function or table name. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function sampleAnswer(fn: string | undefined, body: any, pro: boolean): unknown {
  if (fn === 'member_access') return ({ pro, history_from: day(-44), results_from: '2026-01-01', signal_checks_left: null, today_et: today, boards_today: pro ? { allday: 'written', midday: 'written', evening: 'written' } : { allday: 'written' } });
  if (fn === 'member_boards') return (boards(body.p_from, body.p_to, pro));
  if (fn === 'member_matches') return (matches(body.p_from, body.p_to));
  if (fn === 'member_results') return (results(body.p_from, body.p_to, body.p_stream));
  if (fn === 'member_signal_check') return ({ allowed: true, left: null, score: 98, readings: { box: 0.9, pburst: 0.7, co: 0.6, dgc: 0.4 }, on_boards: ['allday'], drawn_30: 13, latest: { date: day(-7), stream: 'DC', session: 'evening', digits: '681' } , long: pro ? { from: '2026-04-09', draws: 18318, drawn: 115, since: 289, last: { date: day(-5), stream: 'MS', session: 'evening', digits: '580' }, pairs: samplePairs(String(body?.p_digits ?? '580')) } : null});
  if (fn === 'member_pattern') return (pro ? { allowed: true, from: body.p_days ? day(-(body.p_days - 1)) : '2026-04-09', to: today, draws: body.p_days === 30 ? 2137 : body.p_days === 90 ? 6402 : 18318, drawn: body.p_days === 30 ? 13 : body.p_days === 90 ? 44 : 115,
    orders: [{ digits: '580', n: 11 }, { digits: '058', n: 9 }, { digits: '805', n: 8 }, { digits: '850', n: 7 }, { digits: '508', n: 5 }, { digits: '085', n: 4 }],
    streams: [{ stream: 'FL', n: 6, last: day(-9) }, { stream: 'MS', n: 5, last: day(-5) }, { stream: 'NJ', n: 4, last: day(-21) }, { stream: 'GA', n: 3, last: day(-30) }, { stream: 'TX', n: 2, last: day(-48) }],
    appearances: [[-5, 'MS', 'evening', '580'], [-9, 'FL', 'midday', '058'], [-21, 'NJ', 'evening', '805'], [-30, 'GA', 'midday', '850'], [-48, 'TX', 'evening', '508']].map(([n, stream, session, digits]) => ({ date: day(n as number), stream, session, digits })),
    board_matches: [{ date: day(-9), scope: 'allday', posted: '850', stream: 'FL', session: 'midday', digits: '058', type: 'box' }] } : { allowed: false });
  if (fn === 'member_pattern_frequency') {
    if (!pro) return ({ allowed: false });
    const draws = body.p_days === 30 ? 2137 : body.p_days === 90 ? 6402 : 18318;
    const wob = (k: string, p: number, i: number) => ({ k, n: Math.max(0, Math.round(draws * p * (1 + (((i * 37 + 11) % 41) - 20) / 55))), last: day(-((i * 7) % 23)), gap: ((i * 7) % 23) * 71 + (i % 9) });
    const sets: unknown[] = []; let i = 0;
    for (let a = 0; a <= 9; a++) for (let b = a; b <= 9; b++) for (let c = b; c <= 9; c++) { i++; sets.push(wob(`${a}${b}${c}`, a === c ? 0.001 : a === b || b === c ? 0.003 : 0.006, i)); }
    const any: unknown[] = []; for (let a = 0; a <= 9; a++) for (let b = a; b <= 9; b++) any.push(wob(`${a}${b}`, a === b ? 0.028 : 0.054, a * 10 + b));
    const pos = (off: number) => Array.from({ length: 100 }, (_, n) => wob(`${Math.floor(n / 10)}${n % 10}`, 0.01, n + off));
    return ({ allowed: true, from: body.p_days ? day(-(body.p_days - 1)) : '2026-04-09', to: today, session: body.p_session ?? null, draws, sets, any, front: pos(3), split: pos(17), back: pos(29) });
  }
  if (fn === 'pro_entitlements') return (pro ? [{ source: 'sample', starts_at: day(-30) + 'T00:00:00Z', expires_at: null, status: 'active' }] : []);
  if (fn === 'profiles') return ([{ home_stream: 'FL' }]);
  return ([]);
}
