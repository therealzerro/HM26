/**
 * OPEN-TIMES-1: a list email's wait is a chain of calls, and a chain can break. This takes a broken one up again. NOT A TIMER (OPS-01): it runs only at
 * the end of a visitor's own page call (site-board), and the database hands a ticket over only when a wait the operator began has been quiet for three minutes.
 * It names nobody, sends nothing itself and never slows or fails the page's own answer.
 */
export async function wakeMail(url: string, key: string): Promise<boolean> {
  const headers = { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' };
  const post = (path: string, body: unknown) => fetch(url + path, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) });
  try {
    const r = await post('/rest/v1/rpc/list_mail_teaser_lost', {});
    const ticket = r.ok ? await r.json().catch(() => null) as unknown : null;
    if (typeof ticket !== 'string') return false;
    return (await post('/functions/v1/list-mail', { action: 'teaser_link', ticket })).status === 202;
  } catch { return false; }
}
/** OPS-ALERTS-1: is there an email for the operator? The database looks (at most every five minutes) and hands out one ticket at a time. It runs at the end of a
 * visitor's page call, a run or a console step, and when the one scheduled check finds something waiting (ops_alerts_cron). Never slows or fails the answer it follows; before its migration is applied it finds nothing. */
export async function wakeAlerts(url: string, key: string): Promise<boolean> {
  const headers = { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' };
  const post = (path: string, body: unknown) => fetch(url + path, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) });
  try {
    const r = await post('/rest/v1/rpc/ops_alerts_due', {});
    const ticket = r.ok ? await r.json().catch(() => null) as unknown : null;
    return typeof ticket === 'string' && (await post('/functions/v1/list-mail', { action: 'alert_link', ticket })).status === 202;
  } catch { return false; }
}
/** OPEN-TIMES-1 section 4: today's boards have just been stored (the end of a Daily Workflow): P1's wait begins, if its switch is on. */
export async function armP1(url: string, key: string): Promise<{ why?: string; due_at?: string } | null> {
  const headers = { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' };
  const post = (path: string, body: unknown) => fetch(url + path, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
  try {
    const r = await post('/rest/v1/rpc/list_mail_p1_arm', {});
    const armed = r.ok ? await r.json().catch(() => null) as { ticket?: string | null; why?: string; due_at?: string } | null : null;
    if (armed?.ticket) await post('/functions/v1/list-mail', { action: 'teaser_link', ticket: armed.ticket }).catch(() => undefined);   // lost here: the next page call takes it up
    return armed;
  } catch { return null; }
}
/** Work that goes on after the answer. */
export const afterAnswer = (p: Promise<unknown>): void => { const q = p.catch(() => undefined); (globalThis as unknown as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(q); };
