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
// SAMPLE_TRIPLE=1 (or 2): that many of today's numbers are on all three boards, and one of yesterday's.
const TRIPLES = Number(process.env.SAMPLE_TRIPLE ?? 0);
const TRIPLE_AT = [{ allday: 2, midday: 4, evening: 1 }, { allday: 5, midday: 1, evening: 6 }] as const;
const tripled = (i: number, scope: 'allday' | 'midday' | 'evening', rank: number) => { const t = TRIPLE_AT.slice(0, i === 0 ? TRIPLES : i === -1 && TRIPLES ? 1 : 0).findIndex(x => x[scope] === rank); return t < 0 ? null : (i === 0 ? ['573', '046'] : ['318'])[t]; };
function boards(from: string, to: string, pro: boolean) {
  const rows: unknown[] = [];
  for (let i = -44; i <= 0; i++) {
    const d = day(i); if (d < from || d > to) continue;
    for (const [si, scope] of (['allday', 'midday', 'evening'] as const).entries()) {
      if (!pro && i === 0 && scope !== 'allday') continue;
      SAMPLE.forEach((n, k) => rows.push({ slate_date: d, scope, rank: k + 1, posted_order: tripled(i, scope, k + 1) ?? (i === 0 ? String((Number(n) + si * 111) % 1000).padStart(3, '0') : String(Math.floor(rnd(i * 31 + si * 7 + k) * 1000)).padStart(3, '0')), combo_set: (tripled(i, scope, k + 1) ?? n).split('').sort().join(''), board_set_at: `${d}T12:5${k}:00Z`,
        energy_score: Math.round(98 - k * 7 - rnd(i + k) * 6), signal_box: 0.9 - k * 0.09, signal_pburst: 0.75 - k * 0.07, signal_co: 0.6 + (k % 2) * 0.2, signal_burst: 0.4 + k * 0.05 }));
    }
  }
  return rows;
}
// M5-R2: matches agree with the made-up boards and results. Yesterday's Midday board has none (a no-match board); two days ago nothing matched at all.
type M = { slate_date: string; scope: 'allday' | 'midday' | 'evening'; rank: number | null; posted_order: string; jurisdiction: string; session: 'midday' | 'evening'; result_digits: string; match_type: 'straight' | 'box' };
const swap = (d: string) => (d[0] !== d[2] ? d[2] + d[1] + d[0] : d[1] + d[0] + d[2]);
const MADE: [number, M['scope'], number, string, M['session'], boolean][] = [   // day, board, place, stream, part, exact order
  [0, 'allday', 2, 'FL', 'midday', true], [0, 'allday', 4, 'NJ', 'midday', false], [0, 'midday', 3, 'GA', 'midday', true], [0, 'midday', 5, 'FL', 'midday', false],
  [-1, 'allday', 1, 'GA', 'evening', false], [-1, 'evening', 2, 'FL', 'evening', true], [-1, 'evening', 5, 'OH', 'evening', false],
  [-3, 'midday', 4, 'FL', 'midday', false], [-3, 'allday', 6, 'TX', 'evening', true], [-4, 'evening', 1, 'NY', 'evening', false], [-5, 'midday', 2, 'MS', 'midday', true], [-6, 'allday', 3, 'FL', 'evening', false], [-7, 'evening', 6, 'PA', 'evening', false],
];
/** Today's Midday and Evening boards are covered for Free: the server sends such a match without its place (M5-R2 3b). */
const matches = (from: string, to: string, pro = true): M[] => MADE.filter(m => day(m[0]) >= from && day(m[0]) <= to).map(([n, scope, rank, jurisdiction, session, exact]) => {
  const posted = (boards(day(n), day(n), true) as { scope: string; rank: number; posted_order: string }[]).find(b => b.scope === scope && b.rank === rank)!.posted_order;
  const flat = new Set(posted).size === 1;
  return { slate_date: day(n), scope, rank: !pro && n === 0 && scope !== 'allday' ? null : rank, posted_order: posted, jurisdiction, session, result_digits: exact || flat ? posted : swap(posted), match_type: exact || flat || swap(posted) === posted ? 'straight' : 'box' };
});
// M5-R: every stream, 45 days, each part of the day as many draws as the stream holds there. Today: most Midday draws in, no Evening yet.
const MADE_RESULT = new Map<string, string>(); for (const m of matches(day(-44), today)) { const k = `${m.slate_date}|${m.jurisdiction}|${m.session}`; MADE_RESULT.set(MADE_RESULT.has(k) ? `${k}|2` : k, m.result_digits); }
const results = (from: string, to: string, stream?: string | null) => {
  const rows: unknown[] = [];
  for (let n = 0; n >= (stream ? -400 : -44); n--) {   // one state: back to the record's first day (Pattern Explorer, Counts)
    const d = day(n); if (d < from || d > to || d < '2026-04-09') continue;
    STREAMS.forEach((st, i) => {
      if (stream && st.code !== stream) return;
      st.sessions.forEach((s, k) => {
        if (n === 0 && (s === 'evening' || i % 3 === 2) && st.code !== 'FL' && st.code !== 'NJ' && st.code !== 'GA') return;
        if (n === 0 && s === 'evening') return;
        for (let x = 0; x < maxFor(st.code, s); x++) {
          const made = String(Math.floor(rnd(i * 97 + k * 13 + x * 5 - n * 131) * 1000)).padStart(3, '0');
          const made1 = x === 0 ? MADE_RESULT.get(`${d}|${st.code}|${s}`) : x === 1 ? MADE_RESULT.get(`${d}|${st.code}|${s}|2`) : undefined;
          const digits = made1 ?? (n === 0 && st.code === 'OH' && k === 0 ? '383' : made);
          rows.push({ date_et: d, jurisdiction: st.code, game: st.game, session: s, result_digits: digits, comboset_sorted: digits.split('').sort().join('') });
        }
      });
    });
  }
  return rows;
};

const samplePlays = () => {
  const p = (i: number, digits: string, kind: string, j: string, se: string, d: string, grade: string, results: string[], open = false) =>
    ({ id: `00000000-0000-4000-8000-${String(900 + i).padStart(12, '0')}`, digits, kind, jurisdiction: j, session: se, draw_date: d, source: 'signal', close_at: `${d}T17:33:00Z`, open, grade, results, created_at: `${d}T14:00:00Z` });
  return [p(1, '580', 'straight', 'FL', 'evening', today, 'pending', [], true), p(2, '471', 'straight', 'NJ', 'evening', day(-1), 'straight', ['471']),
    p(3, '233', 'any_order', 'GA', 'midday', day(-1), 'any_order', ['323']), p(4, '681', 'straight', 'FL', 'midday', day(-2), 'none', ['904']),
    p(5, '580', 'straight', 'TX', 'evening', day(-5), 'none', ['112', '760']), p(6, '115', 'any_order', 'FL', 'evening', day(-8), 'none', ['388'])];
};
// The digit pairs of the number asked about (two sorted digits each), with made-up counts.
const samplePairs = (d: string) => [...new Set([d[0] + d[1], d[1] + d[2], d[0] + d[2]].map(x => x.split('').sort().join('')))].sort().map((pair, i) => ({ pair, drawn: [983, 1011, 968][i], last: day(-1 - (i % 2)) }));
/** The answer a signed-in member's call gets, by function or table name. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function sampleAnswer(fn: string | undefined, body: any, pro: boolean): unknown {
  const held = !!process.env.SAMPLE_HELD;   // just after midnight: nothing of today is written yet
  if (held && fn === 'member_access') return ({ ...(sampleAnswer0(fn, body, pro) as object), boards_today: pro ? { allday: 'open', midday: 'open', evening: 'open' } : { allday: 'open' } });
  if (held && /^member_(boards|matches|results)$/.test(fn ?? '')) return (sampleAnswer0(fn, body, pro) as { slate_date?: string; date_et?: string; scope?: string; rank?: number | null }[]).filter(r => (r.slate_date ?? r.date_et) !== today && (pro || fn !== 'member_boards' || !(r.slate_date === day(-1) && r.scope === 'evening'))).map(r => (!pro && fn === 'member_matches' && r.slate_date === day(-1) && r.scope === 'evening' ? { ...r, rank: null } : r));
  return sampleAnswer0(fn, body, pro);
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function sampleAnswer0(fn: string | undefined, body: any, pro: boolean): unknown {
  // PRO-WEEK-1 pictures: SAMPLE_PRO_WEEK = first (its first day) | running (ends in 3 days) | last (ends tomorrow, the day-6 card) | ended (Free again).
  const pw = process.env.SAMPLE_PRO_WEEK, endsOn = (n: number) => `${day(n)}T04:00:00Z`;   // 11:00 PM ET the evening before day(n)
  // PRO7-1: pro7 = the 7-day offer, 2 and a half days left.
  const proWeek = pw === 'pro7' ? { until: new Date(Date.now() + 2.5 * 86_400_000).toISOString(), offer: 'pro7' } : pw === 'first' ? { until: endsOn(8) } : pw === 'running' ? { until: endsOn(4) } : pw === 'last' ? { until: endsOn(2) } : pw === 'ended' ? { ended: endsOn(-1) } : null;
  if (fn === 'member_access') return ({ pro: pw === 'ended' ? false : pw ? true : pro, history_from: day(-44), results_from: '2026-01-01', signal_checks_left: null, today_et: today, boards_today: pro ? { allday: 'written', midday: 'written', evening: 'written' } : { allday: 'written' }, pro_week: proWeek });
  // BEST-BOARD-1: SAMPLE_EVENING_HELD=1 = before 8:30 AM, yesterday's Evening board is still covered for Free, as the server sends it.
  const hid = !!process.env.SAMPLE_EVENING_HELD && !pro, isHid = (x: unknown) => { const r = x as { slate_date: string; scope: string }; return hid && r.slate_date === day(-1) && r.scope === 'evening'; };
  if (fn === 'member_boards') return boards(body.p_from, body.p_to, pro).filter(x => !isHid(x));
  if (fn === 'member_matches') return matches(body.p_from, body.p_to, pro).map(x => (isHid(x) ? { ...x, rank: null } : x));
  // Two made-up boards stored after 8:30 AM: one still before every draw, one set the day after its draws.
  if (fn === 'member_board_times') return [{ slate_date: day(0), scope: 'midday', board_set_at: `${day(0)}T14:12:00Z`, after_draw: false, late_draws: [], no_marks: false }, { slate_date: day(-3), scope: 'midday', board_set_at: `${day(-2)}T18:21:00Z`, after_draw: true, late_draws: ['FL|midday'], no_marks: false },
    // SAMPLE_LATE=1: yesterday's Midday board came after its draws, so "As Pro saw it" must show the day before.
    ...(process.env.SAMPLE_LATE ? [{ slate_date: day(-1), scope: 'midday', board_set_at: `${day(0)}T04:00:00Z`, after_draw: true, late_draws: ['FL|midday'], no_marks: false }] : [])];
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
  // OPEN-TIMES-1: the scores of today's boards still closed to this member (made up, as the boards are). Which boards are closed is decided by the picture script's clock.
  if (fn === 'member_covered_scores') return (boards(today, today, true) as { slate_date: string; scope: string; rank: number; energy_score: number }[]).map(({ slate_date, scope, rank, energy_score }) => ({ slate_date, scope, rank, energy_score }));
  if (fn === 'member_triple') return pro ? { n: TRIPLES, rows: TRIPLE_AT.slice(0, TRIPLES).map((places, i) => ({ digits: ['573', '046'][i], places })) } : { n: TRIPLES };
  if (fn === 'triple_board_days') return { days: 17, of: 197, from: '2026-04-09', through: day(-1) };
  // Round made-up counts, so a picture of the record block is never taken for the real one.
  if (fn === 'member_record_counts') return { from: '2026-04-09', through: day(-1), boards: 100, straight: 10, any_order: 20, no_match: 70 };
  // WEBAPP-UI-3: the account's own states. SAMPLE_STATES="FL,MI" picks others; empty = none chosen yet.
  if (fn === 'member_states' || fn === 'member_states_set') { const all = fn === 'member_states_set' ? body.p_states as string[] : (process.env.SAMPLE_STATES ?? (pro ? 'FL,GA,OH' : 'FL,GA')).split(',').filter(Boolean), cap = pro ? 8 : 2; return { ok: true, states: all, used: all.slice(0, cap), cap, pro }; }
  if (fn === 'profiles') return ([{ home_stream: 'FL' }]);
  // LAUNCH-1 7b: off unless SHOT_WHERE_PLAY=1; then an invented link on example.com, paid box ticked, so both lines show.
  // WEB-2 section 4: the Played log. Invented plays on invented accounts; the pictures are taken at 10:00 AM Eastern.
  if (fn === 'member_play_slots') {
    const close = (d: string, hhmm: string) => new Date(`${d}T${hhmm}:00-05:00`).toISOString();
    return [[today, 'midday', '12:33'], [today, 'evening', '22:33'], [day(1), 'midday', '12:33'], [day(1), 'evening', '22:33']].map(([d, se, t]) => ({ draw_date: d, session: se, close_at: close(d, t), open: true, refusal: null }));
  }
  // CTA-2: Free logs too and reads 7 days back; SAMPLE_PLAYS=0 is a member with nothing logged or tracked yet.
  const none = process.env.SAMPLE_PLAYS === '0';
  if (fn === 'member_plays') return none ? [] : samplePlays().filter(x => pro || x.draw_date > day(-7));
  if (fn === 'member_ladder_facts') return none ? { plays_week: 0, week_state: null, week_state_n: null, plays_kept: 0, tracked: 0, home: 'FL' } : { plays_week: 5, week_state: 'FL', week_state_n: 2, plays_kept: 1, tracked: 3, home: 'FL' };
  if (fn === 'member_tracked_list') {   // MYNUM-MATCH-1. SAMPLE_OLD_TRACK=1 = the answer before its migration
    const t = (id: string, digits: string, mode: string, picked: string[], since: number, rows: [number, string, string, string][], active = true) => {
      const all = rows.map(([back, stream, session, d]) => ({ date: day(-back), stream, session, digits: d })), straight = all.filter(r => r.digits === digits).length;
      return { id, digits, mode, picked, since: `${day(-since)}T15:00:00Z`, active, draws: all.filter(r => r.date > day(-7)), ...(process.env.SAMPLE_OLD_TRACK ? {} : { straight, box: all.length - straight, matches: all }) };
    };
    return none ? [] : [
      ...(pro ? [t('t4', '904', 'all', [], 40, [[1, 'OH', 'evening', '904'], [3, 'TX', 'midday', '049'], [8, 'GA', 'evening', '490'], [14, 'NJ', 'midday', '904'], [19, 'MI', 'evening', '940'], [26, 'PA', 'midday', '409'], [33, 'NY', 'evening', '094']])] : []),
      t('t1', '580', 'mine', [], 25, [[1, 'FL', 'evening', '058'], [9, 'FL', 'midday', '580'], [17, 'FL', 'evening', '805']]),
      t('t2', '112', 'pick', ['FL'], 22, [[3, 'FL', 'midday', '211'], [11, 'FL', 'evening', '112']]),
      t('t3', '233', 'mine', [], 2, [])];
  }
  if (fn === 'member_week') { const wd = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7, to = day(-wd - 1), from = day(-wd - 7);   // the last full Monday to Sunday
    return none ? { pro, from, to, plays: 0, state: null } : pro ? { pro, from, to, plays: 6, state: 'FL', straight: 1, any_order: 1, waiting: 0, tracked: 4, draws: [{ tracked: '471', date: day(-wd - 4), stream: 'FL', session: 'midday', digits: '471' }, { tracked: '580', date: day(-wd - 2), stream: 'FL', session: 'evening', digits: '058' }] } : { pro, from, to, plays: 6, state: 'FL' }; }
  if (fn === 'member_track_add') return pro ? { ok: true } : body?.p_stream === 'FL' ? (none ? { ok: true } : { ok: false, why: 'count' }) : { ok: false, why: 'state' };
  if (fn === 'member_invite') return { tag: 'inv_sample12', joined: none ? 0 : 2, months: none ? 0 : 1, waiting: 0 };
  if (fn === 'member_invite_day') return { started: false };
  if (fn === 'member_track_remove') return { ok: true };
  if (fn === 'member_number_draws') {
    const set = (d: string) => d.split('').sort().join(''), from = day(pro ? -44 : -44);
    const rows = (results(from, today, pro ? null : 'FL') as { date_et: string; jurisdiction: string; session: string; result_digits: string }[]).filter(r => set(r.result_digits) === set(body.p_digits));
    return { pro, stream: pro ? null : 'FL', from: pro ? '2026-01-01' : from, n: rows.length, rows };
  }
  if (fn === 'member_play_prefs') return { share: !process.env.SHOT_PLAY_ASK, asked: !process.env.SHOT_PLAY_ASK, tag: '7c' };
  if (fn === 'member_p1') return { pro, on: false };
  if (fn === 'member_p1_set') return { pro, on: !!body?.p_on };
  if (fn === 'member_play_share') return { share: !!body?.p_on, asked: true, tag: '7c' };
  if (fn === 'ticker_plays') return body?.p_date === day(-1) ? [{ tag: '7c', digits: '471', grade: 'straight', jurisdiction: 'NJ', session: 'evening', draw_date: day(-1) }] : [];
  if (fn === 'member_where_to_play') return process.env.SHOT_WHERE_PLAY ? { url: 'https://play.example.com/', words: 'Where to play online', paid: true } : null;
  return ([]);
}
