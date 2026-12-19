/** SAVE-GROUP-1 (which files go in one share) and CONTENT-LEDGER-1 part D (the week, only from what is stored). The page itself: scripts/console-reels-check.ts. */
import { readFileSync } from 'fs'; import { join } from 'path';
import { allSaved, GROUPS, groupOf, HOLD_MB, MB, place, SHARE_MB, toSave, total, type Part, type SaveFile } from '../console/saveGroups';
import { BASE_WEEK, markedAt, weekSteps } from '../console/content';
import type { WeekData } from '../console/types';
import { REEL_ORDER } from '../constants/reelOrder';
import { COPY as C } from '../console/copy';
const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8'), app = read('console/app.ts');
const f = (kind: string, mb: number | null = 6): SaveFile => ({ id: kind, kind, src: 'x', name: kind + '.mp4', type: kind.startsWith('brief') ? 'image/png' : 'video/mp4', bytes: mb === null ? null : mb * MB });
const of = (...fs: SaveFile[]) => { const p: Part[] = []; place(p, fs); return p.map(x => [x.group, x.files.map(y => y.kind)]); };

describe('the groups', () => {
  it('stand in his order, and every reel there is has one', () => {
    expect(GROUPS).toEqual(['briefs', 'allday', 'midday', 'results', 'evening', 'publics']); for (const r of REEL_ORDER) expect([r.kind, GROUPS.includes(groupOf(r.kind)!)]).toEqual([r.kind, true]);
    expect(of(...REEL_ORDER.map(r => f(r.kind)).reverse(), f('brief_free', 1), f('brief_pro', 1))).toEqual([['briefs', ['brief_pro', 'brief_free']], ['allday', ['allday_free', 'allday_pro']], ['midday', ['midday_free', 'midday_pro']], ['results', ['verify', 'record_public', 'verify_midday']], ['evening', ['evening_free', 'evening_pro']], ['publics', ['allday_public', 'verify_public']]]);
    for (const g of GROUPS) expect([g, typeof C.reels.group.name[g]]).toEqual([g, 'string']);
  });
  it('hold only what exists; an empty one is not there; something new to us is left to its own card', () => { expect(of(f('midday_pro'))).toEqual([['midday', ['midday_pro']]]); expect(of()).toEqual([]); expect(of(f('weekly'))).toEqual([]); });
  it('split at 40 MB: the real sizes of 12/19 stay whole, a heavier day gets a second button, an unknown size counts as the biggest', () => {
    expect(of(f('verify', 13), f('verify_midday', 18.9), f('record_public', 6.4))).toHaveLength(1); expect(of(f('verify', 13), f('verify_midday', 18.9), f('record_public', 9)).map(x => x[1])).toEqual([['verify', 'record_public'], ['verify_midday']]);
    expect(of(f('allday_free', null), f('allday_pro', null))).toHaveLength(1); expect(of(f('verify', null), f('record_public', null), f('verify_midday', null))).toHaveLength(2); expect(of(f('verify', 55))).toHaveLength(1);
    expect(SHARE_MB).toBeLessThan(HOLD_MB);
  });
  it('a file that arrives joins its group and moves nothing that is there; the same file twice is one', () => {
    const p: Part[] = []; place(p, [f('verify', 30)]); const first = p[0]; place(p, [f('verify', 30), f('record_public', 6)]); expect(p).toHaveLength(1); expect(p[0]).toBe(first); expect(first.files.map(x => x.kind)).toEqual(['verify', 'record_public']);
    place(p, [f('verify_midday', 17)]); expect(p[0]).toBe(first); expect(p.map(x => x.files.map(y => y.kind))).toEqual([['verify', 'record_public'], ['verify_midday']]); place(p, [f('allday_free')]); expect(p.map(x => x.group)).toEqual(['allday', 'results', 'results']);
    for (const x of p) expect(x.files.length === 1 || total(x.files) <= SHARE_MB * MB).toBe(true);
  });
  it('a tap takes what is not saved yet, so nothing lands twice; once all are saved it takes them all again', () => {
    const p: Part = { group: 'allday', files: [f('allday_free'), f('allday_pro')] }; expect(toSave(p, new Set(['allday_free'])).map(x => x.kind)).toEqual(['allday_pro']); expect(allSaved(p, new Set(['allday_free']))).toBe(false); expect(toSave(p, new Set(['allday_free', 'allday_pro']))).toHaveLength(2);
  });
  it('no save of any kind starts L1 (the operator, 12/19 3:45 AM), and only a phone gets the buttons', () => {
    const save = app.slice(app.indexOf('/** A phone that can hand'), app.indexOf('function briefCard(')); expect(save).toContain('function saveGroups('); expect(save).not.toMatch(/teaser|listMail|reelPosted|boardTeaser/i); expect(app.match(/api\.boardTeaser\(/g)).toHaveLength(1); expect(app).toContain('phone() ? saveGroups(api) : null');
  });
});

describe('the week', () => {
  const W = C.content.week, w = (over: Partial<WeekData> = {}): WeekData => ({ ...BASE_WEEK, today: '2026-12-22', site: 5, imports: { all: 9, console: 6 }, workflow: { all: 4, console: 4 }, runs: { day: 3, midday: 0, minutes: 90 }, reels: { made: 30, midday: 0 }, pdfs: 3, marks: { admin: 2, console: 1 }, shared: 0, posted: [{ kind: 'allday_free', n: 3 }, { kind: 'verify', n: 2 }, { kind: 'record_public', n: 1 }], ...over });
  const at = (id: string, over: Partial<WeekData> = {}) => weekSteps(w(over), W).find(s => s.id === id)!;
  it('is Sat 12/19 to Fri 12/25 and has all fourteen steps of Step 0, each with its words', () => {
    expect(new Date(BASE_WEEK.from + 'T12:00Z').getUTCDay()).toBe(6); expect(new Date(BASE_WEEK.to + 'T12:00Z').getUTCDay()).toBe(5);
    const ids = weekSteps(w(), W).map(s => s.id); expect(ids).toHaveLength(14); expect(Object.keys(W.step).sort()).toEqual([...ids].sort());
  });
  it('what nothing stores says "not recorded", never a number', () => {
    for (const id of ['read', 'save', 'pinned', 'cross']) expect([id, at(id).times]).toEqual([id, 'not recorded']);
    for (const s of weekSteps(w(), W)) expect([s.id, /^(not recorded|none, a machine)/.test(s.minutes) || s.id === 'cross']).toEqual([s.id, true]); expect(at('cross').minutes).toBe('40 to 120 a day, your own estimate');
    expect(at('site', { site: null }).times).toMatch(/GitHub did not answer/); for (const s of weekSteps(w(), W)) expect(s.times + s.who + s.minutes).not.toMatch(/undefined|null|NaN|\{/);
  });
  it('who did it is only what is stored', () => {
    for (const id of ['read', 'save', 'groups', 'page', 'pinned', 'away', 'cross']) expect([id, at(id).who]).toEqual([id, W.who.hand]); expect(W.who.hand).toMatch(/^not recorded/);
    expect(at('import').who).toBe('You in the console: 6. Admin app or a command: 3, the person is not recorded'); expect(at('workflow').who).toBe('You, in the console'); expect(at('import', { imports: { all: 2, console: 0 } }).who).toMatch(/not recorded$/); expect(at('run', { runs: { day: 0, midday: 0, minutes: null } }).who).toMatch(/not recorded$/);
  });
  it('a mark counts at every place the reel is meant for', () => { expect(markedAt(w(), ['public_page'])).toBe(3); expect(markedAt(w(), ['free_group'])).toBe(3); expect(markedAt(w(), ['pro_group'])).toBe(0); expect(markedAt(w(), ['instagram', 'youtube'])).toBe(1); });
  it('is read when opened and has no clock and no collecting', () => {
    const fold = app.slice(app.indexOf('function weekFold('), app.indexOf('/** Growth opens on it')); expect(fold).toContain("addEventListener('toggle'"); expect(fold).not.toMatch(/setTimeout|setInterval/);
    const sql = read('supabase/migrations/2026_12_19_groups_and_week.sql').replace(/--.*/g, ''); expect(sql).not.toMatch(/\b(INSERT|UPDATE|DELETE|CREATE TABLE|ALTER TABLE|cron)\b/i);
  });
});
