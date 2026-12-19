/**
 * DAILY-WORKFLOW-1 (the operator, 12/19 3:25 AM ET): Admin's "Full Daily Workflow" from the console. The same five steps in the same order
 * (components/admin/DashboardView.tsx, handleFullWorkflow). Nothing is computed here: every step calls the function Admin calls, with the same
 * body. The one thing Admin's page works out itself, the numbers drawn yesterday and today that step 4 leaves out, is read the same way; a test
 * holds its address to hooks/useDataIngestion.tsx. Pure but for the two calls it is given.
 */
export interface Answer { ok: boolean; status: number; body: Record<string, unknown> | unknown[] | null }
export interface Calls { fn(name: string, body: unknown): Promise<Answer>; rest(path: string): Promise<Answer> }
/** `stop` = this step failed and Admin stops here too. `ok` false without `stop` = Admin goes on, and so does this. */
export interface StepResult { ok: boolean; stop: boolean; line: string }
export const WORKFLOW_STEPS = 5;
export const EXCLUDED_DRAWS = (yesterday: string, today: string) =>
  `/rest/v1/histories?select=result_digits,comboset_sorted,date_et,jurisdiction,session&date_et=gte.${yesterday}&date_et=lte.${today}&limit=500&jurisdiction=not.in.(ME,NH,VT,MS,PR,MD,MS2)`;
const SCOPES = ['midday', 'evening', 'allday'] as const;
const NAME = { midday: 'Midday', evening: 'Evening', allday: 'All-Day' } as const;
export const dayBefore = (day: string) => new Date(Date.parse(day + 'T00:00:00Z') - 86_400_000).toISOString().slice(0, 10);

export async function runStep(n: number, today: string, calls: Calls): Promise<StepResult> {
  const yesterday = dayBefore(today), none: Answer = { ok: false, status: 0, body: null };
  const ask = (name: string, body: unknown) => calls.fn(name, body).catch(() => none);
  const num = (a: Answer, k: string) => { const v = (a.body as Record<string, unknown> | null)?.[k]; return typeof v === 'number' ? v : null; };
  const good = (a: Answer) => (a.body as { success?: unknown } | null)?.success === true;
  if (n === 1) {
    const [box, pair] = await Promise.all([ask('rebuild-datasets-zk6', { dryRun: false }), ask('rebuild-pair-datasets-zk6', { dryRun: false })]);
    const b = good(box), p = good(pair) && num(pair, 'totalFailed') === 0;
    return { ok: b && p, stop: false, line: `${b ? `Box data: ${num(box, 'totalUpdated')} of ${num(box, 'totalChecked')} rows changed.` : 'Box data was not rebuilt.'} ${p ? `Pair data: ${num(pair, 'totalUpdated')} rows changed.` : 'Pair data was not fully rebuilt.'}` };
  }
  if (n === 2) {
    const a = await ask('compute-daily-auc-zk6', { dryRun: false }), ok = a.ok && num(a, 'rowsWritten') !== null;
    return { ok, stop: false, line: ok ? `Signals refreshed: ${num(a, 'rowsWritten')} rows.` : 'Signals were not refreshed.' };
  }
  if (n === 3) {
    let matched = 0, errors = 0;
    for (const date of [yesterday, today]) {
      const a = await ask('run-hit-detection', { date, scope: null });
      if (!a.ok || !a.body) return { ok: false, stop: true, line: `Grading failed for ${date}. No board was made.` };
      matched += num(a, 'hitsFound') ?? 0; errors += Array.isArray((a.body as { errors?: unknown }).errors) ? (a.body as { errors: unknown[] }).errors.length : 0;
    }
    return { ok: errors === 0, stop: false, line: `Graded yesterday and today: ${matched} new matches.${errors ? ` ${errors} rows had an error.` : ''}` };
  }
  if (n === 4) {
    const drawn = await calls.rest(EXCLUDED_DRAWS(yesterday, today)).catch(() => none);
    if (!drawn.ok || !Array.isArray(drawn.body)) return { ok: false, stop: false, line: 'The drawn numbers were not read, so no board was made.' };
    const sets = [...new Set((drawn.body as { comboset_sorted?: unknown }[]).map(r => r?.comboset_sorted).filter((c): c is string => typeof c === 'string' && c !== ''))];
    const made = await Promise.all(SCOPES.map(async scope => {
      const a = await ask('compute-slate-zk6', { scope, weightsKey: 'balanced', targetDate: today, excludeComboSets: sets, is_supplement: false });
      const b = a.body as { id?: unknown; post_cutoff_frozen?: unknown } | null;
      return a.ok && b?.id ? (b.post_cutoff_frozen === true ? 'kept' : 'made') : 'failed';
    }));
    return { ok: !made.includes('failed'), stop: false, line: SCOPES.map((s, i) => `${NAME[s]}: ${made[i] === 'kept' ? 'the board posted before the cutoff stays' : made[i]}`).join('. ') + '.' };
  }
  for (const date of [yesterday, today]) if (!good(await ask('compute-daily-report', { date }))) return { ok: false, stop: false, line: `The daily report failed for ${date}.` };
  const site = await ask('site-publish', { action: 'start', reason: 'daily workflow' });   // as Admin: best effort, after the last step
  return { ok: true, stop: false, line: `Daily report saved. ${site.ok ? 'The site is rebuilding.' : 'The site rebuild did not start: publish the site by hand.'}` };
}
