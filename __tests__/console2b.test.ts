/** CONSOLE-2 part B (Ledger 12/17 12:55 PM ET). SQL: sh scripts/sqlcheck/console2b.sh (19, throwaway Postgres). Pictures: docs/console2b. */
import fs from 'fs';
import path from 'path';
import { todayLines, todaySummary, REELS_BY } from '@/console/today';
import { likelyTypo } from '@/console/typo';
import { COPY } from '@/console/copy';
import { sampleApi } from '@/console/sample';
import type { ConsoleToday, TodayMore } from '@/console/types';
import { SWITCHES, TYPE_ON, TYPE_OPEN } from '../supabase/functions/_shared/switches';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const NOW = Date.parse('2026-12-17T20:00:00Z');   // 3:00 PM ET
const iso = (h: number) => new Date(NOW - h * 3600e3).toISOString();
const run = (h: number) => ({ at: iso(h), status: 'completed', conclusion: 'success', sha: 'abc1234' });
const fineDay = (): ConsoleToday => ({
  today: '2026-12-17', read_at: iso(0), sunday: false,
  boards: (['allday', 'midday', 'evening'] as const).map(scope => ({ scope, set_at: iso(8), late: false, late_draws: [] })),
  imports: [{ session: 'midday', rows: 35, states: 33, expected: 33, missing: [], odd: [], last_at: iso(3), graded_at: iso(2), graded: true, grade_errors: false },
    { session: 'evening', rows: 0, states: 0, expected: 38, missing: [], odd: [], last_at: null, graded_at: null, graded: false, grade_errors: false }],
  links: { today: 10, cap: 300 }, claims: 0, roster: { on_roster: 5, signed_in: 4 }, faults: [], publishes: { site: run(4), app: run(30), failed: [], behind: 0 },
});
const more = (o: Partial<TodayMore> = {}): TodayMore => ({ reels: { ready: 6, posted: 2, last_at: iso(3) }, accounts: { made: 3, came: 9 }, waiting: [], unread: 0, counts: [], ...o });
const by = (t: ConsoleToday, m?: TodayMore | null, now = NOW) => Object.fromEntries(todayLines(t, now, m).map(l => [l.key, l]));

describe('TODAY answers "is everything fine?"', () => {
  it('a good afternoon is fine, with the evening still to come', () => { expect(todaySummary(todayLines(fineDay(), NOW, more()))).toEqual({ fine: true, said: 'Everything is fine. Nothing needs you.' }); });
  it('names what needs the operator, and only that', () => {
    const l = todayLines({ ...fineDay(), claims: 2 }, NOW, more({ unread: 1, waiting: [{ email: 'a@x.test', account: 'A', sent_at: iso(1) }] }));
    expect(todaySummary(l).said).toBe('2 need you: Claims waiting, Messages from members.');
    expect(l.find(x => x.key === 'waiting')!.state).toBe('note');
  });
  it('no reel handed off: waits before 10:00 AM ET, needs the operator after it', () => {
    const none = more({ reels: { ready: 6, posted: 0, last_at: null } });
    expect(REELS_BY).toBe(600);
    expect(by(fineDay(), none, Date.parse('2026-12-17T14:59:00Z')).reels.state).toBe('not_yet');
    expect(by(fineDay(), none, Date.parse('2026-12-17T15:00:00Z')).reels.state).toBe('check');
  });
  it('the site behind main is said and is not red; not read, it is left out', () => {
    expect(by({ ...fineDay(), publishes: { ...fineDay().publishes!, behind: 4 } })['p|site']).toMatchObject({ state: 'done', said: expect.stringContaining('Behind main by 4') });
    expect(by(fineDay())['p|site'].said).toContain('Up to date with main');
    expect(by({ ...fineDay(), publishes: { ...fineDay().publishes!, behind: null } })['p|site'].said).not.toMatch(/main/);
  });
  it('before its migration it says so; delivered and bounced stay unconnected, with no key and no provider (Ledger 12/17 4:55 PM)', () => {
    expect(by(fineDay(), null).more.said).toBe(COPY.today.moreOff);
    expect(by(fineDay(), more()).mail).toMatchObject({ state: 'note', said: COPY.today.mailOff });
    expect(read('supabase/functions/console-pro/index.ts')).not.toMatch(/MAIL_STATS|brevo/i);
  });
});

it('a mistyped address is pointed at; a real one never is', () => {
  expect(['a@gmial.com', 'a@gmail.con', 'a@gmal.com', 'a@yahooo.com', 'a@hotmial.com', 'a@iclod.com', 'a@gmaill.com', 'a@gmailcom'].map(likelyTypo)).toEqual(['a@gmail.com', 'a@gmail.com', 'a@gmail.com', 'a@yahoo.com', 'a@hotmail.com', 'a@icloud.com', 'a@gmail.com', 'a@gmail.com']);
  expect(['a@gmail.com', 'a@ymail.com', 'a@mail.com', 'a@me.com', 'a@example.com', 'a@cox.net', 'nothing'].map(likelyTypo)).toEqual(Array(7).fill(null));
});

describe('one-way switches', () => {
  it('each that sends something out names it, and the word is asked by the page AND the server', async () => {
    expect(SWITCHES.filter(s => s.once).map(s => s.key)).toEqual(['fb_site_link', 'join_link', 'payments', 'list_mail', 'mail_p1', 'mail_l1', 'mail_f1', 'mail_g1']);
    const fn = read('supabase/functions/console-pro/index.ts');
    expect(fn).toContain('.once && b.confirm !== TYPE_ON) return json(422'); expect(fn.indexOf('b.confirm !== TYPE_ON')).toBeLessThan(fn.indexOf('p_checked: b.on'));
    expect(fn).toContain('b.on === true && b.confirm !== TYPE_OPEN');
    const api = sampleApi();
    await expect(api.switchSet('join_link', true, 'reason', false, '')).rejects.toThrow(TYPE_ON); await expect(api.switchSet('join_link', true, 'reason', false, TYPE_ON)).resolves.toBeTruthy();
    await expect(api.switchSet('join_link', false, 'reason', false, '')).resolves.toBeTruthy();   // off is never held back
    await expect(api.proWeekSet(true, 'reason', 'no')).rejects.toThrow(TYPE_OPEN);
  });
});

describe('REQUESTS', () => {
  it('done, then undo; a second undo is refused', async () => {
    const api = sampleApi(), first = (await api.supportList())!.find(m => m.status === 'open')!;
    await api.supportDone(first.id); expect((await api.supportList())!.find(m => m.id === first.id)!.status).toBe('done');
    await api.supportUndo(first.id); expect((await api.supportList())!.find(m => m.id === first.id)!.status).toBe('open');
    await expect(api.supportUndo(first.id)).rejects.toThrow('not done');
  });
  it('every topic has a reply to copy, signed, with no promise and no banned word', () => {
    expect(Object.keys(COPY.support.reply).sort()).toEqual(Object.keys(COPY.support.topic).sort());
    for (const [, text] of Object.values(COPY.support.reply).flat()) { expect(text).toMatch(/^Hi,\n\n[\s\S]+\n\nHitMaster ZK6$/); expect(text).not.toMatch(/\b(win|winner|winning|guarantee\w*|lucky|jackpot|bet|gamble|prediction\w*|refund\w*)\b|—/i); }
  });
  it('the console sends none of them', () => { expect(read('console/app.ts')).not.toMatch(/mailto:|sendMail|smtp/i); });
});

describe('the database file', () => {
  const sql = read('supabase/migrations/2026_12_17_console2b.sql');
  it('is a draft, every function asks the operator check first, and no client key has a door', () => {
    expect(sql).toMatch(/DRAFT: not applied/);
    const fns = sql.split('CREATE OR REPLACE FUNCTION ').slice(1); expect(fns).toHaveLength(5);
    for (const f of fns) expect(f.slice(f.indexOf('BEGIN')).trimStart().split('\n')[1]).toContain('PERFORM public.console_require_operator(p_operator);');
    expect(sql).toContain('FROM PUBLIC, anon, authenticated;'); expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
  });
  it('never writes a result', () => { expect(sql.replace(/--.*$/gm, '')).not.toMatch(/(INSERT INTO|UPDATE|DELETE FROM) public\.(histories|adaptive_tracking|slate_snapshots|audit_logs)/); });
});

it('the operator bar reads the time left from this device; its clock asks the server nothing', () => {
  const app = read('console/app.ts'), tick = app.slice(app.indexOf('const tick = () =>'), app.indexOf('show(h(\'div\', { class: \'opbar\' }'));
  expect(tick).toContain('api.codeUntil()'); expect([...tick.matchAll(/api\.(\w+)/g)].every(m => m[1] === 'codeUntil')).toBe(true); expect(tick).toContain('clearInterval(timer)');
  const live = read('console/live.ts'); const c = live.slice(live.indexOf('codeUntil:'), live.indexOf('},', live.indexOf('codeUntil:'))); expect(c).not.toMatch(/fetch|call\(/);
});
