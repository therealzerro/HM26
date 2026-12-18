/** OPS-15 B: console TODAY. The line rules, read-only, and the server side's shape. SQL: supabase/tests/console_today_local_check.sql (18). */
import fs from 'fs';
import path from 'path';
import { todayLines, lastFaults, LINKS_WARN } from '@/console/today';
import type { ConsoleToday } from '@/console/types';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const NOW = Date.parse('2026-12-17T20:00:00Z');
const iso = (h: number) => new Date(NOW - h * 3600e3).toISOString();
const base = (o: Partial<ConsoleToday> = {}): ConsoleToday => ({
  today: '2026-12-17', read_at: iso(0), sunday: false,
  boards: [{ scope: 'allday', set_at: iso(8), late: false, late_draws: [] }, { scope: 'midday', set_at: iso(8), late: false, late_draws: [] }, { scope: 'evening', set_at: null, late: false, late_draws: [] }],
  imports: [{ session: 'midday', rows: 35, states: 33, expected: 33, missing: [], odd: [], last_at: iso(3), graded_at: iso(2), graded: true, grade_errors: false },
            { session: 'evening', rows: 0, states: 0, expected: 38, missing: [], odd: [], last_at: null, graded_at: iso(2), graded: false, grade_errors: false }],
  links: { today: 10, cap: 300 }, claims: 0, roster: { on_roster: 5, signed_in: 5 }, faults: [],
  publishes: { site: { at: iso(4), status: 'completed', conclusion: 'success', sha: 'abc1234' }, app: { at: iso(30), status: 'completed', conclusion: 'success', sha: 'def5678' }, failed: [] },
  ...o,
});
const by = (t: ConsoleToday) => Object.fromEntries(todayLines(t, NOW).map(l => [l.key, l]));

describe('console TODAY lines', () => {
  it('every line is done, not yet or check, and the order is the one Ledger listed', () => {
    const l = todayLines(base(), NOW);
    expect(l.map(x => x.key)).toEqual(['b|allday', 'b|midday', 'b|evening', 'r|midday', 'g|midday', 'r|evening', 'g|evening', 'p|site', 'p|app', 'links', 'claims', 'roster', 'faults']);
    for (const x of l) expect(['done', 'not_yet', 'check']).toContain(x.state);
  });
  it('a good afternoon', () => {
    const l = by(base());
    expect([l['b|allday'].state, l['b|evening'].state, l['r|midday'].state, l['g|midday'].state, l['r|evening'].state, l['g|evening'].state])
      .toEqual(['done', 'not_yet', 'done', 'done', 'not_yet', 'not_yet']);
    expect(l['p|site'].said).toContain('abc1234');
    expect([l.links.state, l.claims.state, l.roster.state, l.faults.state]).toEqual(['done', 'done', 'done', 'done']);
  });
  it('ONTIME-1: a late board is late by the one rule and names the draws that had closed; before the migration nothing is claimed', () => {
    const b = (o: object) => todayLines(base({ boards: [{ scope: 'allday', set_at: iso(1), late: true, ...o } as never, ...base().boards.slice(1)] }), NOW).find(x => x.key === 'b|allday')!;
    expect(b({ late_draws: ['FL|midday', 'GA|midday', 'TX|evening'], after_draw: false }).said).toMatch(/, after 3 of its draws had closed: Midday FL, GA; Evening TX\.$/);
    expect(b({ late_draws: ['FL|midday'], after_draw: false }).said).toMatch(/after one of its draws had closed: Midday FL\.$/);
    expect(b({ late_draws: ['FL|midday'], after_draw: true })).toMatchObject({ state: 'note' }); expect(b({ late_draws: ['FL|midday'], after_draw: true }).said).toMatch(/after every draw it covers had closed\.$/);
    expect(b({ late: false, late_draws: [] })).toMatchObject({ state: 'done' });
    expect(b({})).toMatchObject({ state: 'note' }); expect(b({}).said).toContain('not known');   // the old flag alone is never worded
    expect(require('fs').readFileSync(require('path').join(__dirname, '..', 'console/copy.ts'), 'utf8')).not.toMatch(/a result of its part of the day was in/);
  });
  it('checks: a late board, missing states, a draw count that differs, grading errors, a failed publish, claims, links near the cap, a fault today', () => {
    const t = base({
      boards: [{ scope: 'allday', set_at: iso(1), late: true, late_draws: ['FL|midday'] }, ...base().boards.slice(1)],
      imports: [{ ...base().imports[0], missing: ['AR', 'WI'], odd: [{ stream: 'TX', n: 1, draws: 2 }], grade_errors: true }, base().imports[1]],
      publishes: { ...base().publishes!, app: { at: iso(1), status: 'completed', conclusion: 'failure', sha: 'bad0000' } },
      claims: 3, links: { today: Math.ceil(300 * LINKS_WARN), cap: 300 }, faults: [{ at: iso(2), what: 'grading', date: '2026-12-17', errors: 1, first: 'x' }],
    });
    const l = by(t);
    for (const k of ['r|midday', 'g|midday', 'p|app', 'claims', 'links', 'faults']) expect([k, l[k].state]).toEqual([k, 'check']);
    expect(l['b|allday'].state).toBe('note');   // CONSOLE-2 part B: red only for what the operator must act on
    expect(l['r|midday'].said).toMatch(/2 with no result: AR, WI\. Draw count differs: TX 1\/2\./);
  });
  it('grading waits for a result after the last run; a running publish is "not yet"; unread GitHub is "check"', () => {
    const l = by(base({ imports: [{ ...base().imports[0], graded: false }, base().imports[1]], publishes: { ...base().publishes!, site: { at: iso(0.1), status: 'in_progress', conclusion: null, sha: 'abc1234' } } }));
    expect([l['g|midday'].state, l['p|site'].state]).toEqual(['not_yet', 'not_yet']);
    expect(by(base({ publishes: null }))['p|site'].state).toBe('note');
  });
  it('a part not yet migrated says so and is "not yet"', () => {
    const l = by(base({ links: null, roster: null }));
    expect([l.links.state, l.roster.state]).toEqual(['not_yet', 'not_yet']);
    expect(l.links.said).toMatch(/not applied/);
  });
  it('last five faults, newest first, across grading and publish runs', () => {
    const f = lastFaults(base({ faults: [1, 5, 9].map(h => ({ at: iso(h), what: 'grading' as const })), publishes: { ...base().publishes!, failed: [2, 3, 4, 6].map(h => ({ at: iso(h), what: 'site' as const })) } }));
    expect(f.map(x => (NOW - Date.parse(x.at)) / 3600e3)).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('console TODAY: read-only and no timer', () => {
  const sql = read('supabase/migrations/2026_12_17_ops15b_console_today.sql');
  const app = read('console/app.ts');
  it('the database read writes nothing and is service-role only', () => {
    const body = sql.replace(/--.*$/gm, '');
    expect(body).not.toMatch(/\b(INSERT|UPDATE|DELETE|TRUNCATE)\b/);
    expect(body).toMatch(/STABLE SECURITY DEFINER/);
    expect(body).toContain('PERFORM public.console_require_operator(p_operator);');
    expect(body).toContain('REVOKE ALL ON FUNCTION public.console_today(uuid) FROM PUBLIC, anon, authenticated;');
  });
  it('the screen has no timer and no control but Refresh', () => {
    const tab = app.slice(app.indexOf('async function todayTab'), app.indexOf('/** CONSOLE-2 part B: under the lines'));
    expect(tab).not.toMatch(/setInterval|setTimeout|requestAnimationFrame/);
    // CONSOLE-3 (Ledger 12/17 9:45 PM, item 5): besides Refresh, the fast paths. They only move to another section or down the page: no call, no write. ROSTER-MAIL-1: unfinished sign-ins opens its email card.
    // MEMBERS-VIEW-1: and the line of who we have, whose links only open Members on a filter.
    expect((tab.match(/button\(/g) ?? []).length).toBe(3); expect(tab).toContain("nav.go('members', { filter: k })");
    const fast = tab.slice(tab.indexOf('const path ='), tab.indexOf('host.replaceChildren(h(\'section\', { class: \'today\' }'));
    expect(fast).not.toMatch(/\bapi\./); expect((fast.match(/nav\.go\(/g) ?? []).length).toBe(4);
    expect(tab).toContain('T.refresh');
  });
  it('console-pro reads GitHub only after the database call passed, and only reads', () => {
    const fn = read('supabase/functions/console-pro/index.ts');
    expect(fn.indexOf("if (body!.action === 'today') return json(200, { ...JSON.parse(text), publishes: await publishes() });")).toBeGreaterThan(fn.indexOf("if (!res.ok) {\n    const said"));
    const pub = fn.slice(fn.indexOf('async function publishes'), fn.indexOf('/** Terms come from the catalog'));
    expect(pub).not.toMatch(/method:\s*'POST'|dispatches/);
  });
});
