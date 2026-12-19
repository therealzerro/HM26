// DAILY-WORKFLOW-1 + REEL-MIDDAY-1 items 2 to 4 (the operator and Ledger, 12/19 3:25 AM ET). Nothing here reaches a network.
import { readFileSync } from 'fs';
import { join } from 'path';
import { COPY as C } from '../console/copy';
import { EXCLUDED_DRAWS, WORKFLOW_STEPS, dayBefore, runStep, type Answer, type Calls } from '../supabase/functions/_shared/dailyWorkflow';
import { runKeyOk } from '../supabase/functions/_shared/reelGate';
import { settle, type Machine } from '../supabase/functions/_shared/reelSettle';
import { fetchSamedayProvenance } from '../scripts/reel-sameday';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');
const fn = read('supabase/functions/console-pro/index.ts'), DAY = '2026-12-19', YDAY = '2026-12-18';

const good: Record<string, unknown> = { 'rebuild-datasets-zk6': { success: true, totalUpdated: 5, totalChecked: 9 }, 'rebuild-pair-datasets-zk6': { success: true, totalUpdated: 3, totalFailed: 0 },
  'compute-daily-auc-zk6': { success: true, rowsWritten: 12 }, 'run-hit-detection': { success: true, hitsFound: 2 }, 'compute-slate-zk6': { id: 'x' }, 'compute-daily-report': { success: true }, 'site-publish': { started: true } };
const fake = (over: Record<string, Answer> = {}, rows: Answer = { ok: true, status: 200, body: [{ comboset_sorted: '{1,2,3}' }, { comboset_sorted: '{1,2,3}' }, { comboset_sorted: null }, { comboset_sorted: '{4,4,5}' }] }) => {
  const asked: { name: string; body: unknown }[] = [], paths: string[] = [];
  const calls: Calls = { fn: async (name, body) => { asked.push({ name, body }); return over[name] ?? { ok: true, status: 200, body: good[name] as Record<string, unknown> }; }, rest: async p => { paths.push(p); return rows; } };
  return { asked, paths, calls };
};
const bad: Answer = { ok: false, status: 500, body: { error: 'no' } };

describe("the five steps are Admin's, in Admin's order", () => {
  it('calls the same functions with the same bodies', async () => {
    const f = fake(); for (let n = 1; n <= WORKFLOW_STEPS; n++) expect([n, (await runStep(n, DAY, f.calls)).ok]).toEqual([n, true]);
    const slate = (scope: string) => ({ name: 'compute-slate-zk6', body: { scope, weightsKey: 'balanced', targetDate: DAY, excludeComboSets: ['{1,2,3}', '{4,4,5}'], is_supplement: false } });
    expect(f.asked).toEqual([
      { name: 'rebuild-datasets-zk6', body: { dryRun: false } }, { name: 'rebuild-pair-datasets-zk6', body: { dryRun: false } }, { name: 'compute-daily-auc-zk6', body: { dryRun: false } },
      { name: 'run-hit-detection', body: { date: YDAY, scope: null } }, { name: 'run-hit-detection', body: { date: DAY, scope: null } }, slate('midday'), slate('evening'), slate('allday'),
      { name: 'compute-daily-report', body: { date: YDAY } }, { name: 'compute-daily-report', body: { date: DAY } }, { name: 'site-publish', body: { action: 'start', reason: 'daily workflow' } }]);
    expect(f.paths).toEqual([EXCLUDED_DRAWS(YDAY, DAY)]);
  });
  it("Admin's own page still does just that: if it changes, this fails", () => {
    const admin = read('components/admin/DashboardView.tsx'), flow = admin.slice(admin.indexOf('const handleFullWorkflow'), admin.indexOf('const handleDetectHits'));
    const order = ['runDailyRebuild(true)', 'rebuild-pair-datasets-zk6', 'compute-daily-auc-zk6', 'runHitDetectionAllScopes(date)', "regenerateSlate(sc, 'balanced', false, date)", 'runDailyReport(true)', "requestSiteBuild('daily workflow')"].map(x => flow.indexOf(x));
    expect(order.every(i => i > 0)).toBe(true); expect([...order].sort((a, b) => a - b)).toEqual(order); expect(flow.match(/functions\/v1\//g)!.length).toBe(2);
    const at = EXCLUDED_DRAWS('${yesterdayStr}', '${todayStr}'); expect(read('hooks/useDataIngestion.tsx')).toContain('`' + at + '`');
    expect(read('engines/zk6.ts')).toContain('body: { scope: rawScope, weightsKey, targetDate, excludeComboSets, is_supplement },');
    expect(read('lib/rebuildTrigger.ts')).toContain('for (const date of [getYesterdayET(), today])');
  });
  it('no engine logic here: no score, weight or rail, and no timer', () => {
    const src = read('supabase/functions/_shared/dailyWorkflow.ts'); expect(src).not.toMatch(/import |BOX|PBURST|indicator|k6_|setTimeout|setInterval|cron/); expect(dayBefore('2026-03-01')).toBe('2026-02-28');
  });
});
describe('what stops it, and what does not', () => {
  it('a failed rebuild, signal refresh, board or report is said, and the run goes on', async () => {
    for (const [n, name] of [[1, 'rebuild-datasets-zk6'], [1, 'rebuild-pair-datasets-zk6'], [2, 'compute-daily-auc-zk6'], [4, 'compute-slate-zk6'], [5, 'compute-daily-report']] as const) expect([name, await runStep(n, DAY, fake({ [name]: bad }).calls)]).toEqual([name, expect.objectContaining({ ok: false, stop: false })]);
  });
  it('a failed grading stops it before any board is made', async () => { const f = fake({ 'run-hit-detection': bad }); expect(await runStep(3, DAY, f.calls)).toMatchObject({ ok: false, stop: true }); expect(f.asked.length).toBe(1); });
  it('no board is made when the drawn numbers cannot be read', async () => { const f = fake({}, bad); expect((await runStep(4, DAY, f.calls)).ok).toBe(false); expect(f.asked).toEqual([]); });
  it('a board kept by the cutoff rule is said to stay', async () => { expect((await runStep(4, DAY, fake({ 'compute-slate-zk6': { ok: true, status: 200, body: { id: 'x', post_cutoff_frozen: true } } }).calls)).line).toContain('the board posted before the cutoff stays'); });
  it('the site not answering does not fail the last step', async () => { expect(await runStep(5, DAY, fake({ 'site-publish': bad }).calls)).toMatchObject({ ok: true, line: expect.stringContaining('by hand') }); });
  it('the database hands out each step after the operator check, and the answer is kept', () => {
    const body = fn.slice(fn.indexOf('async function workflowStep'), fn.indexOf('async function startReels')); expect(body.indexOf("rpc('console_workflow_step'")).toBeLessThan(body.indexOf('runStep(')); expect(body).toContain("rpc('workflow_step_done'");
    for (const c of fn.matchAll(/body\?\.action === 'workflow_step'/g)) expect(c.index!).toBeGreaterThan(fn.indexOf('secondFactorRefusal(claims'));
  });
});
describe('a run that never began lets the button go', () => {
  const t0 = Date.parse('2026-12-19T08:19:00Z'), run = (began = false) => ({ pressed_at: new Date(t0).toISOString(), began_at: began ? new Date(t0 + 6e4).toISOString() : null });
  const machine = (status: string, after = 2, id = 7): Machine => ({ id, status, created_at: new Date(t0 + after * 1000).toISOString() }), at = (min: number) => t0 + min * 6e4;
  it('GitHub shows its machine has ended: closed at the next look, with the reason', () => {
    expect(settle(run(), [machine('completed')], at(2), false)).toEqual({ do: 'close', stage: 'key', unbegun: true }); expect(settle(run(), [machine('completed')], at(2), true)).toMatchObject({ stage: 'begin' }); expect(settle(run(true), [machine('completed')], at(40), true)).toEqual({ do: 'close', stage: 'lost', unbegun: false });
  });
  it('five minutes without a begin: no machine = closed; one still waiting = cancelled first, never closed under it', () => {
    expect(settle(run(), [], at(4), true)).toEqual({ do: 'keep' }); expect(settle(run(), [], at(6), true)).toMatchObject({ do: 'close', stage: 'begin' }); expect(settle(run(), [machine('queued')], at(6), true)).toEqual({ do: 'cancel', ids: [7] });
  });
  it('kept: a run at work, GitHub not read, the first minute, an older machine, a second one still going', () => {
    expect(settle(run(true), [machine('in_progress')], at(80), true)).toEqual({ do: 'keep' }); expect(settle(run(), null, at(50), true)).toEqual({ do: 'keep' }); expect(settle(run(), [], at(0.5), true)).toEqual({ do: 'keep' });
    expect(settle(run(), [machine('completed', -600)], at(3), true)).toEqual({ do: 'keep' }); expect(settle(run(true), [machine('completed'), machine('in_progress', 30, 8)], at(9), true)).toEqual({ do: 'keep' });
  });
  it('the server closes it after the operator check, never in the check, and never without a long enough key on a start', () => {
    expect(fn.indexOf('await settleReels()')).toBeGreaterThan(fn.indexOf("if (said.code === '42501')")); expect(runKeyOk('x'.repeat(31))).toBe(false); expect(runKeyOk(undefined)).toBe(false); expect(runKeyOk('x'.repeat(32))).toBe(true);
    const start = fn.slice(fn.indexOf('async function startReels')); expect(start.indexOf('runKeyOk(')).toBeLessThan(start.indexOf('await rpc(start'));
  });
  it('every reason has words, the same on the page and in the database', () => {
    for (const s of ['key', 'begin', 'lost', 'dispatch']) expect(typeof C.reels.run.why[s]).toBe('string'); const sql = read('supabase/migrations/2026_12_19_reel_midday.sql');
    for (const k of ['boards', 'grades']) expect(sql).toContain(C.reels.run.shut[k].replace(/'/g, "''"));
  });
});
describe('the same-day reel needs no "posted" press (Ledger 12/19 3:25 AM)', () => {
  const hit = [{ scope: 'midday', combo: '123', matched_state: 'FL', matched_session: 'midday', hit_straight: false, result_at: '2026-12-19T19:00:00Z' }];
  const get = (posted: unknown[], set: unknown[]) => (async (p: string) => (p.includes('marketing_reels') ? posted : p.includes('slate_snapshots') ? set : hit)) as <T>(p: string) => Promise<T>;
  const both = (at: string) => ['midday_free', 'allday_free'].map(kind => ({ kind, posted_at: at, status: 'posted' })), set = ['midday', 'allday'].map(scope => ({ scope, updated_at_et: '2026-12-19T08:24:41Z' }));
  it('both marked posted before the grading: the posts\' times, as before', async () => { expect(await fetchSamedayProvenance(get(both('2026-12-19T13:00:00Z'), set), DAY)).toMatchObject({ ok: true, by: 'posted', publishedAt: new Date('2026-12-19T13:00:00Z') }); });
  it('not marked, or marked after the grading: the time the boards were set, and the reel says SET', async () => {
    for (const p of [[], both('2026-12-19T13:00:00Z').slice(0, 1), both('2026-12-19T20:00:00Z')]) expect(await fetchSamedayProvenance(get(p, set), DAY)).toMatchObject({ ok: true, by: 'set', publishedAt: new Date('2026-12-19T08:24:41Z') });
    expect(await fetchSamedayProvenance(get([], []), DAY)).toEqual({ ok: false, why: 'no-board', board: 'midday' });
    const r = read('scripts/render-verification-reel.ts'); expect(r).toContain("const said = prov.by === 'posted' ? 'POSTED' : 'SET';"); expect(r).not.toContain('eyebrow: `POSTED'); expect(read('scripts/publish-reels.ts')).toContain("if (sp.ok && sp.by === 'posted') sameday =");   // the caption that says "posted" only then
    expect(read('supabase/migrations/2026_12_19_reel_midday.sql')).not.toContain('posted_at IS NOT NULL');
  });
});
