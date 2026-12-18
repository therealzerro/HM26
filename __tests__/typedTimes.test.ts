/** DRAW-TIMES-1 (Ledger 12/18 12:40 and 1:20 AM): draw times typed in the console, shown in a state's schedule and nowhere else. */
import { readFileSync, readdirSync } from 'fs';
import { TYPED_DAYS, TYPED_NAMES, TYPED_STATES, TYPED_ZONES, clock12, typedRefusal } from '../constants/typedTimes';
import { HAND_TIMES, NO_TIME, byHand, handOn, nextDraw, partTime, drawSpanET, scheduleRows, timeAnswer, setTypedTimes } from '../site/drawTimes';
import { streamByCode } from '../site/streams';
import { sampleApi } from '../console/sample';
const read = (p: string) => readFileSync(p, 'utf8');
const SQL = read('supabase/migrations/2026_12_18_typed_draw_times.sql');
const list = (xs: readonly string[]) => xs.map(x => `'${x}'`).join(', ');
afterEach(() => setTypedTimes(undefined));

describe('DRAW-TIMES-1', () => {
  it('the states are exactly those with no time read on the lottery\'s page, by the site\'s own names', () => {
    expect(Object.keys(TYPED_STATES).sort()).toEqual(Object.keys(NO_TIME).sort());
    for (const [k, s] of Object.entries(TYPED_STATES)) expect([k, s.name]).toEqual([k, streamByCode(k)!.name]);
  });
  it('the database holds the same lists, the same limit and the same three rows', () => {
    for (const xs of [TYPED_NAMES, TYPED_DAYS, TYPED_ZONES]) expect(SQL).toContain(`(${list(xs)})`);
    const states = [...SQL.matchAll(/\(('AZ'[^)]+)\)/g)].map(m => m[1].split(', ').map(x => x.slice(1, -1)).sort());
    expect(states).toHaveLength(2); for (const s of states) expect(s).toEqual(Object.keys(TYPED_STATES).sort());
    for (const t of HAND_TIMES) expect(SQL).toContain(`('${t.stream}', '${t.zone}', '${JSON.stringify(t.draws)}', '${t.typed_on}')`);
  });
  it('12-hour writing', () => { expect(['00:05', '09:28', '12:28', '15:00', '23:22'].map(clock12)).toEqual(['12:05 a.m.', '9:28 a.m.', '12:28 p.m.', '3:00 p.m.', '11:22 p.m.']); });
  it('refuses a state read on the lottery\'s page, free text, a missing time and a repeated draw', () => {
    const d = { name: 'Midday', at: '12:40', days: 'daily' }, t = { stream: 'IL', zone: 'CT', draws: [d] };
    expect(typedRefusal(t)).toBeNull(); expect(typedRefusal({ ...t, draws: [] })).toBeNull();
    for (const bad of [{ ...t, stream: 'GA' }, { ...t, stream: 'toString' }, { ...t, zone: 'XX' }, { ...t, draws: [{ ...d, name: '<b>win</b>' }] }, { ...t, draws: [{ ...d, at: '25:00' }] }, { ...t, draws: [{ ...d, at: '' }] }, { ...t, draws: [{ ...d, days: 'often' }] }, { ...t, draws: [d, d] }]) expect(typedRefusal(bad)).not.toBeNull();
  });
  it('the table replaces the written list; unread keeps it; a broken row is dropped', () => {
    setTypedTimes([{ stream: 'IL', zone: 'CT', typed_on: '2026-12-19', draws: [{ name: 'Midday', at: '12:40', days: 'daily' }] }, { stream: 'OK', zone: 'CT', typed_on: '2026-12-19', draws: [{ name: 'x', at: '1', days: '' }] }]);
    expect(scheduleRows('IL')).toEqual([{ name: 'Midday', time: '12:40 p.m. CT', days: 'daily' }]); expect(handOn('IL')).toBe('2026-12-19');
    expect([byHand('NC'), byHand('OK'), byHand('GA')]).toEqual([false, false, false]);
    setTypedTimes([]); expect(byHand('NC')).toBe(false);
    setTypedTimes(undefined); expect(byHand('NC')).toBe(true);
  });
  it('nothing but the schedule reads a typed time', () => {
    setTypedTimes([{ stream: 'IL', zone: 'CT', typed_on: '2026-12-19', draws: [{ name: 'Midday', at: '12:40', days: 'daily' }, { name: 'Evening', at: '21:22', days: 'daily' }] }]);
    const now = new Date('2026-12-19T15:00:00Z');
    expect([nextDraw({ code: 'IL' }, now), partTime('IL', 'midday', '2026-12-19'), drawSpanET('IL', now), timeAnswer('IL')]).toEqual([null, null, null, '']);
    // and no database function outside this file names the table
    for (const f of readdirSync('supabase/migrations').filter(f => f !== '2026_12_18_typed_draw_times.sql')) expect([f, read('supabase/migrations/' + f).includes('typed_draw_times')]).toEqual([f, false]);
  });
  it('the doors: operator checked, closed to browsers, logged, read by the site login only', () => {
    expect(SQL.match(/PERFORM public\.console_require_operator\(p_operator\);/g)).toHaveLength(2);
    expect(SQL).toContain('ENABLE ROW LEVEL SECURITY'); expect(SQL).toContain("'draw_times_typed'");
    expect(SQL).toContain('REVOKE ALL ON FUNCTION public.site_typed_draw_times(), public.console_draw_times(uuid), public.console_draw_times_set(uuid, text, text, jsonb, text) FROM PUBLIC, anon, authenticated;');
  });
  it('the console: a reason is needed; save, change and take away', async () => {
    const api = sampleApi(Date.parse('2026-12-18T17:00:00Z')), d = [{ name: 'Evening', at: '21:22', days: 'daily' }, { name: 'Midday', at: '12:40', days: 'daily' }];
    await expect(api.drawTimesSet('IL', 'CT', d, '')).rejects.toThrow('A reason is required.');
    const r = await api.drawTimesSet('IL', 'CT', d, 'own page'); expect(r.find(x => x.stream === 'IL')!.draws.map(x => x.name)).toEqual(['Midday', 'Evening']);
    expect((await api.drawTimesSet('IL', 'CT', [], 'not confirmed')).some(x => x.stream === 'IL')).toBe(false);
  });
});
