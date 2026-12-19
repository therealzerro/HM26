/**
 * console-pro — Supabase Edge Function (OPS-13, operator console, every tab). Deployed; v2 2026-12-16.
 *
 * Every call, in this order, and nothing is read from the database before step 3 passes:
 *   1. the caller's own session token is checked with the auth server (the public key alone is refused);
 *   2. the token must carry a fresh second factor: an authenticator-app code at most 24 hours old;
 *   3. the database checks the account is on the operator list (internal_accounts, kind operator) inside the
 *      same function that does the work. A member, a test account and a signed-out caller get the same 403.
 * Every write goes through ONE database function that also writes the operator_log row, in one transaction.
 *
 * Actions: whoami · overview · history { q } · decide { claim, approve, reason } · grant { account, days, reason }
 *          · end { entitlement, reason } · members { q, page } · funnel { days } · links · boards · list · log { before } · orders
 *          · roster · roster_upload { rows, apply, reason } (apply false = counts only) · claim_key { reason }
 *          · order_create { account, pass } (refused while the catalog is empty) · order_adjust { order, what, reason }
 *          · switches · switch_set { key, on, reason, link_arrived } (OPS-15 C: a turn-on runs the switch's launch check first and is
 *            refused while it fails; turning off is never refused)
 *          · import_write { date, session, rows, page_only, count, correction, reason } · result_find { stream, date }
 *            · result_correct { id, old, new, reason } (OPS-15 D2/D3: write only while the import_write switch is on; the typo guard runs
 *            again here on the server; then the same run-hit-detection the app calls; never a board)
 *          · import_stored { date } (OPS-15 D1: preview only; the paste is parsed in the console and never sent)
 *          · today_more · import_more · import_preview_log { date, session, rows, new_rows, held } · support_undo { id } (CONSOLE-2 part B: the log keeps the
 *            parsed rows of a preview, to count the days it matched; never the pasted text and never a result row)
 *          · today (OPS-15 B: read-only; the site and app publishes are read from GitHub after the operator check passes)
 *          · plays (WEB-2 section 4) · where_play · where_play_set { url, words, on, paid, reason } (LAUNCH-1 7b: the one "Where to play" link; the link and the
 *            words are checked here by _shared/wherePlay.ts, and the https and own-domain rules again in the database)
 *          · people { q, filter, page } · member_signout · member_block { on } · member_pro_give { until, kind } (CONSOLE-2 part A) · member_test { on } (MEMBERS-VIEW-1)
 *          · reels { day } · reel_posted { id, on } (CONSOLE-REELS-1 A: the reels made on a day; marks one posted with the time, or takes that back)
 *          · reel_midday_start (REEL-MIDDAY-1: the same press for today's same-day Midday match reel alone; the database says whether it can be made)
 *          · workflow · workflow_start { again } · workflow_step { id, step } (DAILY-WORKFLOW-1: Admin's Daily Workflow, one step a call, _shared/dailyWorkflow.ts)
 *          · reel_run · reel_run_start (part B: one press starts reels-assemble.yml on GitHub; the database refuses a second run and a day already made)
 *          · member_link · member_email { next } · member_erase { email } · unfinished_erase { count, confirm }: their own handler, because each
 *            also asks the sign-in or the storage service. The two deletes need an authenticator code typed in the last two minutes.
 * Logs: account id and action only. Never an email.
 */
import { emailTooOld, freshCodeAt, readClaims, secondFactorRefusal, type TokenClaims } from '../_shared/consoleGate.ts';
import { PASS_CATALOG } from '../_shared/passCatalog.ts';
import { GIFT_DAYS, giftHash, giftLink, giftToken } from '../_shared/giftLink.ts';
import { ADJUST, PAYMENTS_LIVE, testProvider } from '../_shared/payments.ts';
import { PAYING_DAYS, payingDays, type Joined } from '../_shared/proPrice.ts';
import { urlRefusal, wordsRefusal } from '../_shared/wherePlay.ts';
import { APP_ADDRESS, IMPORT_PROOF_DAYS, SWITCHES, TYPE_ON, TYPE_OPEN, launchChecks, type SwitchKey } from '../_shared/switches.ts';
import { runStep, WORKFLOW_STEPS, type Calls } from '../_shared/dailyWorkflow.ts';
import { afterAnswer, armP1, wakeAlerts } from '../_shared/mailWake.ts';
import { runKeyOk } from '../_shared/reelGate.ts';
import { settle, type Machine, type OpenRun } from '../_shared/reelSettle.ts';
import { CONFLICT_REASONS, guardResults, keyOnly, type ResultRow } from '../_shared/resultGuard.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
/** The console's own address. Empty = no browser origin is allowed (the function then answers no page at all). */
const CONSOLE_ORIGIN = Deno.env.get('CONSOLE_ORIGIN') ?? '';
/** OPS-15 B. The token site-publish already uses (Actions read on the repo). Only read here; nothing is started. */
const GH_TOKEN = Deno.env.get('REEL_GH_TOKEN') ?? '';
const GH_REPO = Deno.env.get('REEL_GH_REPO') ?? 'therealzerro/HM26';
const PUBLISH_RUNS = { site: 'site-deploy.yml', app: 'member-deploy.yml', join: 'join-deploy.yml', console: 'console-deploy.yml' } as const;

/** How many commits `main` has that the last good site publish did not. Null = not known. */
async function behindMain(sha: string | undefined): Promise<number | null> {
  if (!sha) return null;
  try {
    const r = await fetch(`https://api.github.com/repos/${GH_REPO}/compare/${sha}...main`, { headers: { Authorization: 'Bearer ' + GH_TOKEN, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'console-pro-edge' } });
    const n = r.ok ? (await r.json() as { ahead_by?: number }).ahead_by : undefined;
    return typeof n === 'number' ? n : null;
  } catch { return null; }
}

/** The newest finished-or-running publish of the site and the app, and failed publish runs. Null = GitHub not read. */
async function publishes(): Promise<unknown> {
  if (!GH_TOKEN) return null;
  try {
    const got = await Promise.all(Object.entries(PUBLISH_RUNS).map(async ([what, wf]) => {
      const res = await fetch(`https://api.github.com/repos/${GH_REPO}/actions/workflows/${wf}/runs?per_page=10`, {
        headers: { Authorization: 'Bearer ' + GH_TOKEN, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'console-pro-edge' },
      });
      if (!res.ok) throw new Error(String(res.status));
      const runs = ((await res.json())?.workflow_runs ?? []) as { status: string; conclusion: string | null; head_sha: string; updated_at: string; run_started_at?: string }[];
      const pub = (r: (typeof runs)[number]) => ({ at: r.status === 'completed' ? r.updated_at : (r.run_started_at ?? r.updated_at), status: r.status, conclusion: r.conclusion, sha: String(r.head_sha).slice(0, 7) });
      const good = runs.find(r => r.status === 'completed' && r.conclusion === 'success');
      return { what, last: runs[0] ? pub(runs[0]) : null, good: good ? pub(good) : null,
               failed: runs.filter(r => r.status === 'completed' && r.conclusion === 'failure').slice(0, 5).map(r => ({ at: r.updated_at, what })) };
    }));
    const by = Object.fromEntries(got.map(g => [g.what, g]));
    return { site: by.site.last, app: by.app.last, join: by.join.last, good: { site: by.site.good, join: by.join.good }, behind: await behindMain(by.site.good?.sha), failed: got.flatMap(g => g.failed) };
  } catch (e) {
    console.warn(`[console-pro] publishes not read: ${(e as Error).message}`);
    return null;
  }
}

/** CONTENT-LEDGER-1 D: how many site publishes GitHub itself has on record as good in a span. Null = not read. */
async function sitePublishes(from: string, to: string): Promise<number | null> {
  if (!GH_TOKEN) return null;
  try {
    const iso = (s: string) => new Date(s).toISOString().slice(0, 19) + 'Z';
    const r = await fetch(`https://api.github.com/repos/${GH_REPO}/actions/workflows/${PUBLISH_RUNS.site}/runs?status=success&per_page=1&created=${iso(from)}..${iso(to)}`, { headers: { Authorization: 'Bearer ' + GH_TOKEN, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'console-pro-edge' } });
    const n = r.ok ? (await r.json() as { total_count?: unknown }).total_count : null; return typeof n === 'number' ? n : null;
  } catch { return null; }
}

const cors = (origin: string | null) => ({
  ...(CONSOLE_ORIGIN && origin === CONSOLE_ORIGIN ? { 'Access-Control-Allow-Origin': CONSOLE_ORIGIN, Vary: 'Origin' } : {}),
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
});

/** Terms come from the catalog, never from the caller. `null` = bad request; a string = a rule said in plain words. */
type Make = [string, Record<string, unknown>] | string | null;
async function orderCreate(b: Record<string, unknown>): Promise<Make> {
  if (typeof b.account !== 'string' || typeof b.pass !== 'string') return null;
  const pass = PASS_CATALOG.find(p => p.id === b.pass);
  if (!pass) return 'No such pass. The catalog is empty until lengths and prices are ruled.';
  const id = crypto.randomUUID(), provider = testProvider('');
  return ['order_create', { p_id: id, p_account: b.account, p_pass: pass.id, p_days: pass.days, p_cents: pass.cents, p_currency: pass.currency, p_provider: provider.name, p_ref: (await provider.createOrder(id)).ref }];
}

/** LAUNCH-1 7b. A link may be kept while off; turning on needs one. Every rule refused here is said in plain words. */
function wherePlaySet(b: Record<string, unknown>): Make {
  if (typeof b.url !== 'string' || typeof b.words !== 'string' || typeof b.on !== 'boolean' || typeof b.paid !== 'boolean' || typeof b.reason !== 'string') return null;
  const url = b.url.trim();
  if (url || b.on) { const no = urlRefusal(url); if (no) return no; }
  const no = wordsRefusal(b.words); if (no) return no;
  return ['console_where_to_play_set', { p_url: url || null, p_words: b.words.trim(), p_on: b.on, p_paid: b.paid, p_reason: b.reason }];
}

type Rpc = { ok: true; data: unknown } | { ok: false; status: number; code?: string; message?: string };
async function rpc(fn: string, args: Record<string, unknown>): Promise<Rpc> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
  });
  const text = await res.text();
  if (res.ok) return { ok: true, data: text ? JSON.parse(text) : null };
  const said = (() => { try { return JSON.parse(text) as { code?: string; message?: string }; } catch { return {}; } })();
  return { ok: false, status: res.status, code: said.code, message: said.message };
}

/** Days on which the console's preview matched the stored rows, row for row. 0 while its migration is not applied. */
async function provenDays(operator: string): Promise<number> {
  const r = await rpc('console_import_more', { p_operator: operator });
  return r.ok ? Number((r.data as { proven?: number } | null)?.proven ?? 0) : 0;
}

/** OPS-15 C. Read: every switch with its line, where it is read, the value in code (where this function can see it) and its check. */
async function switches(operator: string, b: Record<string, unknown>, json: (s: number, p: unknown) => Response): Promise<Response> {
  const refused = (r: Extract<Rpc, { ok: false }>) =>
    r.code === 'PGRST202' ? json(200, null) : r.code === '42501' ? json(403, { error: 'closed' }) : r.code === 'P0001' ? json(422, { error: r.message }) : json(500, { error: 'try again' });
  const got = await rpc('console_switches', { p_operator: operator });   // the operator check
  if (!got.ok) return refused(got);
  const db = got.data as { rows: { key: SwitchKey; on: boolean; changed_at: string | null; changed_by: string | null }[]; links_today: number | null; mail_tested?: Partial<Record<'P1' | 'L1' | 'F1' | 'R1' | 'R2' | 'G1' | 'T1', boolean>> };
  const facts = { linksToday: db.links_today, linkArrived: b.link_arrived === true, catalogSize: PASS_CATALOG.length, importProofDays: Math.max(IMPORT_PROOF_DAYS, await provenDays(operator)), listMailOn: db.rows.some(r => r.key === 'list_mail' && r.on), mailTested: db.mail_tested };
  const code: Partial<Record<SwitchKey, boolean>> = { payments: PAYMENTS_LIVE };
  if (b.action === 'switch_set') {
    const key = b.key as SwitchKey;
    if (!SWITCHES.some(s => s.key === key) || typeof b.on !== 'boolean' || typeof b.reason !== 'string') return json(400, { error: 'bad request' });
    if (b.on && SWITCHES.find(s => s.key === key)!.once && b.confirm !== TYPE_ON) return json(422, { error: `Type ${TYPE_ON} to confirm. Nothing was changed.` });
    const lines = b.on ? await launchChecks(key, facts, fetch) : [];
    if (lines.some(l => !l.ok)) return json(422, { error: 'The switch stays off: its launch check did not pass.', lines });
    const set = await rpc('console_switch_set', { p_operator: operator, p_key: key, p_on: b.on, p_checked: b.on, p_reason: b.reason });
    if (!set.ok) return refused(set);
    console.log(`[console-pro] ${operator}: switch_set ${key} ${b.on ? 'on' : 'off'}`);
    return json(200, { ok: true });
  }
  const checks = await Promise.all(SWITCHES.map(s => launchChecks(s.key, facts, fetch)));
  return json(200, { rows: SWITCHES.map((s, i) => ({ ...s, ...db.rows.find(r => r.key === s.key), in_code: code[s.key] ?? null, check: checks[i] })) });
}

/** The app's grading, for one date (and one part of the day plus All-Day for a correction). Never a board. */
async function grade(date: string, scopes: (string | null)[]): Promise<{ ok: boolean; hits: number; errors: number }> {
  let hits = 0, errors = 0, ok = true;
  for (const scope of scopes) {
    try {
      const r = await fetch(`${SUPABASE_URL}/functions/v1/run-hit-detection`, {
        method: 'POST', headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify(scope ? { date, scope } : { dates: [date] }),
      });
      const j = await r.json().catch(() => ({})) as { hitsFound?: number; totalHits?: number; errors?: unknown[] };
      if (!r.ok) ok = false;
      hits += Number(j.hitsFound ?? j.totalHits ?? 0); errors += Array.isArray(j.errors) ? j.errors.length : 0;
    } catch { ok = false; }
  }
  return { ok: ok && errors === 0, hits, errors };
}

/** CONSOLE-2 part A. The steps that also need the sign-in or the storage service. The database checks the operator before anything is asked of either. */
const service = (path: string, method: string, body: unknown) => fetch(`${SUPABASE_URL}${path}`, {
  method, headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
async function memberAct(operator: string, b: Record<string, unknown>, claims: TokenClaims | null, json: (s: number, p: unknown) => Response): Promise<Response> {
  const refused = (r: Extract<Rpc, { ok: false }>) =>
    r.code === 'PGRST202' ? json(422, { error: 'Not here yet: its migration is not applied. Nothing was changed.' }) : r.code === '42501' ? json(403, { error: 'closed' })
      : r.code === 'P0001' ? json(422, { error: r.message }) : json(500, { error: 'try again' });
  const text = (k: string, max = 254) => (typeof b[k] === 'string' && (b[k] as string).length <= max ? (b[k] as string) : null);
  const q = text('q'), reason = text('reason');

  if (b.action === 'member_link') {
    if (q === null) return json(400, { error: 'bad request' });
    const to = await rpc('console_member_link', { p_operator: operator, p_q: q });
    if (!to.ok) return refused(to);
    // The server's own key passes the bot check. An account is never made here.
    const sent = await service(`/auth/v1/otp?redirect_to=${encodeURIComponent(APP_ADDRESS + '/auth-callback')}`, 'POST', { email: (to.data as { email: string }).email, create_user: false });
    console.log(`[console-pro] ${operator}: member_link ${sent.status}`);
    if (sent.ok) return json(200, { ok: true });
    return json(422, { error: sent.status === 429 ? 'A link was sent to this address less than a minute ago, or the hour is full. Try again soon.' : 'The link was not sent. Try again.' });
  }

  if (b.action === 'member_email') {
    const next = text('next');
    if (q === null || reason === null || next === null) return json(400, { error: 'bad request' });
    const ok = await rpc('console_member_email_check', { p_operator: operator, p_q: q, p_new: next, p_reason: reason });
    if (!ok.ok) return refused(ok);
    const c = ok.data as { user: string; old: string; new: string; pinned: boolean };
    const set = await service(`/auth/v1/admin/users/${c.user}`, 'PUT', { email: c.new, email_confirm: true });
    if (!set.ok) {
      console.error(`[console-pro] ${operator}: address change refused (${set.status})`);
      return json(422, { error: 'The sign-in service refused the new address. Nothing was changed.' });
    }
    const done = await rpc('console_member_email_done', { p_operator: operator, p_user: c.user, p_old: c.old, p_reason: reason });
    if (!done.ok) {
      console.error(`[console-pro] ${operator}: address changed, not finished`);
      return json(422, { error: 'The address was changed, but the log line and the email list were not updated. Tell Claude Code.' });
    }
    console.log(`[console-pro] ${operator}: address changed`);
    return json(200, { email: c.new, pinned: c.pinned });
  }

  // The two deletes.
  if (reason === null) return json(400, { error: 'bad request' });
  const codeAt = freshCodeAt(claims, Math.floor(Date.now() / 1000));
  if (!codeAt) return json(422, { error: 'Enter a new authenticator code.' });
  if (b.action === 'unfinished_erase') {
    const confirm = text('confirm', 40);
    if (!Number.isInteger(b.count) || confirm === null) return json(400, { error: 'bad request' });
    const r = await rpc('console_unfinished_erase', { p_operator: operator, p_count: b.count, p_confirm: confirm, p_reason: reason, p_code_at: codeAt });
    if (!r.ok) return refused(r);
    console.log(`[console-pro] ${operator}: unfinished_erase`);
    return json(200, r.data);
  }
  const email = text('email');
  if (q === null || email === null) return json(400, { error: 'bad request' });
  const args = { p_operator: operator, p_q: q, p_email: email, p_reason: reason, p_code_at: codeAt };
  const look = await rpc('console_member_erase', { ...args, p_dry: true });   // every check, and the photo's name; deletes nothing
  if (!look.ok) return refused(look);
  const photos = (look.data as { photos: string[] }).photos;
  if (photos.length) {
    const gone = await service('/storage/v1/object/member-photos', 'DELETE', { prefixes: photos });
    if (!gone.ok) return json(422, { error: 'The photo was not removed. Nothing else was deleted. Try again.' });
  }
  const r = await rpc('console_member_erase', { ...args, p_dry: false });   // refuses while a photo is still there
  if (!r.ok) return refused(r);
  console.log(`[console-pro] ${operator}: member_erase`);
  return json(200, r.data);
}

/** GIFT-PRO-1. Never logs the link, the address or the note. */
async function giftMake(operator: string, b: Record<string, unknown>, json: (s: number, p: unknown) => Response): Promise<Response> {
  if (typeof b.days !== 'number' || !(GIFT_DAYS as readonly number[]).includes(b.days) || typeof b.email !== 'string' || b.email.length > 254 || typeof b.note !== 'string') return json(400, { error: 'bad request' });
  const token = giftToken();
  const r = await rpc('console_gift_make', { p_operator: operator, p_hash: await giftHash(token), p_days: b.days, p_email: b.email, p_note: b.note });
  if (!r.ok) return r.code === 'PGRST202' ? json(422, { error: 'Gift Pro is not here yet. Its migration is not applied.' }) : r.code === '42501' ? json(403, { error: 'closed' }) : r.code === 'P0001' ? json(422, { error: r.message }) : json(500, { error: 'try again' });
  console.log(`[console-pro] ${operator}: gift_make`);
  return json(200, { ...(r.data as object), link: giftLink(APP_ADDRESS, token) });
}

type ImportRow = ResultRow & { game: string };
const isRow = (x: unknown): x is ImportRow => !!x && typeof x === 'object' && ['jurisdiction', 'game', 'date_et', 'session', 'result_digits'].every(k => typeof (x as Record<string, unknown>)[k] === 'string');

/** OPS-15 D2 (write) and D3 (correct). */
async function writeResults(operator: string, b: Record<string, unknown>, json: (s: number, p: unknown) => Response): Promise<Response> {
  const refused = (r: Extract<Rpc, { ok: false }>) =>
    r.code === 'PGRST202' ? json(422, { error: 'Writing is not here yet. Its migration is not applied.' }) : r.code === '42501' ? json(403, { error: 'closed' })
      : r.code === 'P0001' ? json(422, { error: r.message }) : json(500, { error: 'try again' });
  if (b.action === 'result_correct') {
    if (typeof b.id !== 'string' || typeof b.old !== 'string' || typeof b.new !== 'string' || typeof b.reason !== 'string') return json(400, { error: 'bad request' });
    const r = await rpc('console_result_correct', { p_operator: operator, p_id: b.id, p_old: b.old, p_new: b.new, p_reason: b.reason });
    if (!r.ok) return refused(r);
    const c = r.data as { date: string; session: string };
    console.log(`[console-pro] ${operator}: result_correct`);
    return json(200, { ...c, grading: await grade(c.date, [c.session, 'allday']) });
  }
  const date = b.date, session = b.session;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || (session !== 'midday' && session !== 'evening') || !Array.isArray(b.rows) || !Array.isArray(b.page_only)
      || !b.rows.every(isRow) || !b.page_only.every(isRow) || b.rows.length > 500 || typeof b.count !== 'number') return json(400, { error: 'bad request' });
  // The typo guard again, here, against what is stored now: the console's preview is never trusted for what is written.
  const st = await rpc('console_import_stored', { p_operator: operator, p_date: date });
  if (!st.ok) return refused(st);
  const s = st.data as { rows: ResultRow[]; guard_on: boolean; write_on?: boolean };
  if (!s.write_on) return json(422, { error: 'The import write switch is off. Nothing was written.' });
  const mine = (b.rows as ImportRow[]).filter(r => r.date_et === date && r.session === session);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  // IMPORT-INC-1: with the typo guard off the key rule still holds: a repeat is already in, a different value is held.
  const g = s.guard_on ? guardResults(mine, s.rows, today) : keyOnly(mine, s.rows);
  const w = await rpc('console_import_write', { p_operator: operator, p_date: date, p_session: session, p_rows: g.accepted,
    p_held: g.held.map(h => ({ row: h.row, reason: h.reason, detail: h.detail, action: h.action ?? null })), p_page: b.page_only,
    p_count: b.count, p_correction: b.correction === true, p_reason: typeof b.reason === 'string' ? b.reason : '' });
  if (!w.ok) return refused(w);
  console.log(`[console-pro] ${operator}: import_write`);
  const wrote = w.data as { written: number };
  const conflicts = g.held.filter(h => CONFLICT_REASONS.includes(h.reason)).length;
  // IMPORT-INC-1: grade only when new rows went in: this part of the day and All-Day. Nothing new → no grading, no board touched.
  const grading = wrote.written > 0 ? await grade(date, [session, 'allday']) : { ok: true, hits: 0, errors: 0, skipped: true };
  return json(200, { ...(w.data as object), repeats: g.repeats.length, conflicts, other_holds: g.held.length - conflicts, grading });
}

const FUNCTIONS: Record<string, (b: Record<string, unknown>) => Make | Promise<Make>> = {
  whoami: () => ['console_whoami', {}],
  overview: () => ['console_pro_overview', {}],
  history: b => (typeof b.q === 'string' ? ['console_pro_history', { p_q: b.q }] : null),
  decide: b => (typeof b.claim === 'string' && typeof b.approve === 'boolean' && typeof b.reason === 'string' ? ['console_pro_decide', { p_claim: b.claim, p_approve: b.approve, p_reason: b.reason }] : null),
  grant: b => (typeof b.account === 'string' && typeof b.days === 'number' && typeof b.reason === 'string' ? ['console_pro_grant', { p_account: b.account, p_days: b.days, p_reason: b.reason }] : null),
  end: b => (typeof b.entitlement === 'string' && typeof b.reason === 'string' ? ['console_pro_end', { p_entitlement: b.entitlement, p_reason: b.reason }] : null),
  members: b => (typeof b.q === 'string' && Number.isInteger(b.page) ? ['console_members', { p_q: b.q, p_page: b.page }] : null),
  funnel: b => (Number.isInteger(b.days) ? ['console_funnel', { p_days: b.days }] : null),
  links: () => ['console_links', {}],
  boards: () => ['console_boards', {}],
  list: () => ['console_list', {}],
  // PRO-WEEK-1: the launch offer window and its counts (counts only); open for 7 days or close early, with a reason.
  pro_week: () => ['console_pro_week', {}],
  pro7: () => ['console_pro7', {}],   // PRO7-1
  pro_week_set: b => (b.on === true && b.confirm !== TYPE_OPEN ? `Type ${TYPE_OPEN} to confirm. Nothing was changed.` : typeof b.on === 'boolean' && typeof b.reason === 'string' ? ['console_pro_week_set', { p_on: b.on, p_reason: b.reason }] : null),
  // OPS-15 E: one member's page (E3), one list address (E2).
  member_page: b => (typeof b.q === 'string' && b.q.length <= 120 ? ['console_member_page', { p_q: b.q }] : null),
  // CONSOLE-2 part A: the list, and the three actions the database does alone. (OPS-15 E's member_delete is gone: member_erase replaced it.)
  people: b => (typeof b.q === 'string' && b.q.length <= 120 && typeof b.filter === 'string' && Number.isInteger(b.page) ? ['console_people', { p_q: b.q, p_filter: b.filter, p_page: b.page }] : null),
  member_signout: b => (typeof b.q === 'string' && typeof b.reason === 'string' ? ['console_member_signout', { p_q: b.q, p_reason: b.reason }] : null),
  member_block: b => (typeof b.q === 'string' && typeof b.on === 'boolean' && typeof b.reason === 'string' ? ['console_member_block', { p_q: b.q, p_on: b.on, p_reason: b.reason }] : null),
  // MEMBERS-VIEW-1: marks or unmarks a test account.
  member_test: b => (typeof b.q === 'string' && typeof b.on === 'boolean' && typeof b.reason === 'string' ? ['console_member_test', { p_q: b.q, p_on: b.on, p_reason: b.reason }] : null),
  member_pro_give: b => (typeof b.q === 'string' && typeof b.until === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.until) && typeof b.kind === 'string' && typeof b.reason === 'string'
    ? ['console_member_pro_give', { p_q: b.q, p_until: b.until, p_kind: b.kind, p_reason: b.reason }] : null),
  list_find: b => (typeof b.email === 'string' && b.email.length <= 200 ? ['console_list_find', { p_email: b.email }] : null),
  list_remove: b => (Number.isInteger(b.id) && (b.what === 'unsubscribe' || b.what === 'delete') && typeof b.reason === 'string' ? ['console_list_remove', { p_id: b.id, p_what: b.what, p_reason: b.reason }] : null),
  // PROFILE-1: the member app's Contact support messages; mark one answered.
  support_list: () => ['console_support_list', {}],
  support_done: b => (Number.isInteger(b.id) ? ['console_support_done', { p_id: b.id }] : null),
  support_undo: b => (Number.isInteger(b.id) ? ['console_support_undo', { p_id: b.id }] : null),
  // CONSOLE-2 part B: the rest of TODAY; the days proven, the last preview and the held rows; and one preview's parsed rows (never its text).
  today_more: () => ['console_today_more', {}],
  import_more: () => ['console_import_more', {}],
  import_preview_log: b => (typeof b.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.date) && (b.session === 'midday' || b.session === 'evening') && Array.isArray(b.rows) && b.rows.length <= 500 && b.rows.every(r => typeof r === 'string')
    && !!b.new_rows && typeof b.new_rows === 'object' && !Array.isArray(b.new_rows) && Number.isInteger(b.held)
    ? ['console_import_preview_log', { p_date: b.date, p_session: b.session, p_rows: b.rows, p_new: b.new_rows, p_held: b.held }] : null),
  log: b => (b.before === null || Number.isInteger(b.before) ? ['console_log', { p_before: b.before }] : null),
  // LAUNCH-1 6: the rows are the operator's own file, read in his browser. They go to the database and nowhere else: never to a log.
  roster: () => ['console_roster', {}],
  roster_upload: b => (Array.isArray(b.rows) && typeof b.apply === 'boolean' && typeof b.reason === 'string' ? ['console_roster_upload', { p_rows: b.rows, p_apply: b.apply, p_reason: b.reason }] : null),
  claim_key: b => (typeof b.reason === 'string' ? ['console_claim_key', { p_reason: b.reason }] : null),
  orders: () => ['console_orders', {}],
  order_create: orderCreate,
  order_adjust: b => (typeof b.order === 'string' && typeof b.what === 'string' && b.what in ADJUST && typeof b.reason === 'string' ? ['console_order_adjust', { p_order: b.order, p_what: b.what, p_reason: b.reason }] : null),
  today: () => ['console_today', {}],
  // OPS-15 D1: the stored results of one date, for the preview's typo guard. Read only; the paste never comes here.
  result_find: b => (typeof b.stream === 'string' && /^[A-Za-z,]{2,12}$/.test(b.stream) && typeof b.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.date)
    ? ['console_result_find', { p_stream: b.stream, p_date: b.date }] : null),
  import_stored: b => (typeof b.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? ['console_import_stored', { p_date: b.date }] : null),
  // CONSOLE-REELS-1 A: one day's reels as stored, and posted or not. The captions and file names are never logged.
  reels: b => (b.day === null || (typeof b.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.day)) ? ['console_reels', { p_day: b.day }] : null),
  reel_run: () => ['console_reel_run', {}],   // part B: the newest assembly run and what today is missing
  workflow: () => ['console_workflow', {}],   // DAILY-WORKFLOW-1: today's newest run and whether today's boards are stored
  workflow_start: b => (typeof b.again === 'boolean' ? ['console_workflow_start', { p_again: b.again }] : null),
  reel_posted: b => (typeof b.id === 'string' && /^[0-9a-f-]{36}$/.test(b.id) && typeof b.on === 'boolean' ? ['console_reel_posted', { p_id: b.id, p_on: b.on }] : null),
  week: b => (typeof b.from === 'string' && typeof b.to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.from) && /^\d{4}-\d{2}-\d{2}$/.test(b.to) ? ['console_week', { p_from: b.from, p_to: b.to }] : null),   // CONTENT-LEDGER-1 D
  content: b => ((b.to === null || (typeof b.to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.to))) && Number.isInteger(b.days) ? ['console_content', { p_to: b.to, p_days: PAYING_DAYS }] : null),   // CONTENT-LEDGER-1 C: counts only
  plays: () => ['console_plays', {}],   // WEB-2 section 4: plays logged and matched per day; no member detail
  invites: () => ['console_invites', {}],   // CTA-2 item 9: counts only
  // GIFT-PRO-1: every gift, cancel a waiting link, end a claimed one early.
  gifts: () => ['console_gifts', {}],
  alerts: () => ['console_alerts', {}],   // OPS-ALERTS-1
  alert_set: b => (typeof b.kind === 'string' && typeof b.on === 'boolean' ? ['console_alert_set', { p_kind: b.kind, p_on: b.on }] : null),
  gift_cancel: b => (typeof b.gift === 'string' && /^[0-9a-f-]{36}$/.test(b.gift) ? ['console_gift_cancel', { p_gift: b.gift }] : null),
  gift_end: b => (typeof b.gift === 'string' && /^[0-9a-f-]{36}$/.test(b.gift) ? ['console_gift_end', { p_gift: b.gift }] : null),
  where_play: () => ['console_where_to_play', {}],
  where_play_set: wherePlaySet,
};

/** CONSOLE-REELS-1 B. The database opens the run first (operator check, one at a time, only what is missing); then GitHub is asked. If GitHub says no, the run is closed again. */
const briefAddress = async (path: string): Promise<string | null> => {
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/operator-briefs/${path}`, { method: 'POST', headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 7200 }) }).catch(() => null);
  const s = r?.ok ? await r.json().catch(() => null) as { signedURL?: string } | null : null;
  return s?.signedURL ? `${SUPABASE_URL}/storage/v1${s.signedURL}` : null;
};
const github = (path: string, method = 'GET') => fetch(`https://api.github.com/repos/${GH_REPO}/actions/${path}`, { method, signal: AbortSignal.timeout(10_000),
  headers: { Authorization: 'Bearer ' + GH_TOKEN, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'console-pro-edge' } });
/** A run whose machine is gone, or never began, lets the button go (_shared/reelSettle.ts). True = it was closed now. Called only after the operator check has passed. */
async function settleReels(): Promise<boolean> {
  try {
    const open = await rpc('reel_run_open', {}); if (!open.ok || typeof open.data !== 'string' || !GH_TOKEN) return false;
    const row = await fetch(`${SUPABASE_URL}/rest/v1/reel_runs?id=eq.${open.data}&select=pressed_at,began_at`, { headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY } });
    const run = row.ok ? (await row.json() as OpenRun[])[0] : null; if (!run) return false;
    const seen = await github('workflows/reels-assemble.yml/runs?event=workflow_dispatch&per_page=20').catch(() => null);
    const act = settle(run, seen?.ok ? ((await seen.json()) as { workflow_runs?: Machine[] }).workflow_runs ?? null : null, Date.now(), runKeyOk(Deno.env.get('REEL_RUN_KEY')));
    if (act.do === 'cancel') { await Promise.all(act.ids.map(id => github(`runs/${id}/cancel`, 'POST').catch(() => null))); return false; }
    if (act.do === 'keep') return false;
    const shut = await rpc('reel_run_give_up', { p_id: open.data, p_stage: act.stage, p_unbegun: act.unbegun });
    return shut.ok && shut.data === true;
  } catch { return false; }
}
/** DAILY-WORKFLOW-1. The database checks the operator and hands out the step; the step calls the functions Admin calls; its one-line answer is kept. */
async function workflowStep(operator: string, b: Record<string, unknown>, json: (s: number, p: unknown) => Response): Promise<Response> {
  if (typeof b.id !== 'string' || !/^[0-9a-f-]{36}$/.test(b.id) || !Number.isInteger(b.step)) return json(400, { error: 'bad request' });
  const step = b.step as number, mine = await rpc('console_workflow_step', { p_operator: operator, p_id: b.id, p_step: step });
  if (!mine.ok) return mine.code === 'P0001' ? json(422, { error: mine.message }) : mine.code === '42501' ? json(403, { error: 'closed' }) : json(500, { error: 'try again' });
  const own = { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' };
  const answer = async (r: Response) => ({ ok: r.ok, status: r.status, body: await r.json().catch(() => null) });
  const calls: Calls = {
    fn: async (name, body) => answer(await fetch(`${SUPABASE_URL}/functions/v1/${name}`, { method: 'POST', headers: own, body: JSON.stringify(body), signal: AbortSignal.timeout(130_000) })),
    rest: async path => answer(await fetch(`${SUPABASE_URL}${path}`, { headers: own, signal: AbortSignal.timeout(30_000) })),
  };
  const got = await runStep(step, (mine.data as { day: string }).day, calls).catch(() => ({ ok: false, stop: true, line: 'This step broke off.' }));
  console.log(`[console-pro] ${operator}: workflow_step ${step} ${got.ok ? 'ok' : 'failed'}`);
  if (step === WORKFLOW_STEPS) afterAnswer(armP1(SUPABASE_URL, SERVICE_KEY));   // OPEN-TIMES-1: P1's wait, if its switch is on
  const done = await rpc('workflow_step_done', { p_id: b.id, p_step: step, p_ok: got.ok, p_stop: got.stop, p_line: got.line });
  afterAnswer(wakeAlerts(SUPABASE_URL, SERVICE_KEY));   // OPS-ALERTS-1: a run that just failed is told
  return done.ok ? json(200, done.data) : json(500, { error: 'try again' });
}
async function startReels(operator: string, json: (status: number, payload: unknown) => Response, start: 'console_reel_run_start' | 'console_reel_midday_start' = 'console_reel_run_start'): Promise<Response> {
  const own = { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' };
  const rpc = (name: string, args: unknown) => fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, { method: 'POST', headers: own, body: JSON.stringify(args) });
  if (!GH_TOKEN) return json(422, { error: 'The GitHub key is not set. Nothing was started.' });
  if (!runKeyOk(Deno.env.get('REEL_RUN_KEY'))) return json(422, { error: 'The run key is not set up in Supabase. Nothing was started.' });
  const r = await rpc(start, { p_operator: operator });
  const run = await r.json().catch(() => null) as { id?: string; lanes?: string[]; code?: string; message?: string } | null;
  if (!r.ok || !run?.id) return run?.code === 'P0001' ? json(422, { error: run.message }) : json(r.status === 403 || run?.code === '42501' ? 403 : 502, { error: 'not started' });
  let ok = false;
  try {
    ok = (await fetch(`https://api.github.com/repos/${GH_REPO}/actions/workflows/reels-assemble.yml/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { lanes: run.lanes!.join(' ') } }),
      headers: { Authorization: 'Bearer ' + GH_TOKEN, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'console-pro-edge', 'Content-Type': 'application/json' } })).ok;
  } catch { /* closed below */ }
  if (!ok) { await rpc('reel_run_end', { p_id: run.id, p_ok: false, p_stage: 'dispatch', p_outcomes: [], p_said: '' }); return json(422, { error: 'GitHub did not start the run. Nothing was made.' }); }
  return json(200, { lanes: run.lanes });
}

Deno.serve(async (req: Request) => {
  const headers = { ...cors(req.headers.get('origin')), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  const json = (status: number, payload: unknown) => new Response(JSON.stringify(payload), { status, headers });
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  if (!SUPABASE_URL || !ANON_KEY || !SERVICE_KEY) return json(500, { error: 'not configured' });

  // 1. Who is this? Ask the auth server; never trust the token's own text for identity.
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!bearer || bearer === ANON_KEY) return json(401, { error: 'sign in first' });
  const who = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON_KEY, Authorization: 'Bearer ' + bearer } });
  if (!who.ok) return json(401, { error: 'sign in first' });
  const user = await who.json().catch(() => null) as { id?: string } | null;
  if (!user?.id) return json(401, { error: 'sign in first' });

  // 2. The second factor, fresh. Read from the token only now that the auth server has accepted it.
  const claims = readClaims(bearer);
  const refusal = secondFactorRefusal(claims, Math.floor(Date.now() / 1000));
  if (refusal) return json(401, { error: refusal });
  if (emailTooOld(claims, Math.floor(Date.now() / 1000))) return json(401, { error: 'sign in first' });

  const body = await req.json().catch(() => null) as Record<string, unknown> | null;

  // These four have their own handlers and are not in FUNCTIONS: they MUST be dispatched before the FUNCTIONS lookup, which
  // answers 400 for any other name (BUG 12/17: SWITCHES, import write and correction all answered 400 live since OPS-15 C).
  // OPS-15 D2/D3. Each database call checks the operator first and refuses while the import_write switch is off.
  // SESSION-1: these write results or turn a switch, so the code must have been typed for them (two minutes), as for a delete.
  if ((body?.action === 'import_write' || body?.action === 'result_correct' || body?.action === 'switch_set') && !freshCodeAt(claims, Math.floor(Date.now() / 1000))) return json(422, { error: 'Enter a new authenticator code.' });
  if (body?.action === 'import_write' || body?.action === 'result_correct') return await writeResults(user.id, body, json);
  // OPS-15 C. The operator check (console_switches) runs before any launch check opens a door.
  if (body?.action === 'switches' || body?.action === 'switch_set') return await switches(user.id, body, json);

  // CONSOLE-2 part A: these four also ask the sign-in or the storage service.
  if (body?.action === 'member_link' || body?.action === 'member_email' || body?.action === 'member_erase' || body?.action === 'unfinished_erase') return await memberAct(user.id, body, claims, json);

  if (body?.action === 'workflow_step') return await workflowStep(user.id, body, json);
  // GIFT-PRO-1: the token is made here, its hash is stored, and the link is in this one answer and nowhere else.
  if (body?.action === 'gift_make') return await giftMake(user.id, body, json);

  if (body?.action === 'reel_run_start') return await startReels(user.id, json);
  if (body?.action === 'reel_midday_start') return await startReels(user.id, json, 'console_reel_midday_start');

  const make = body && typeof body.action === 'string' && Object.hasOwn(FUNCTIONS, body.action) ? FUNCTIONS[body.action] : undefined;
  const call = make ? await make(body!) : null;
  if (!call) return json(400, { error: 'bad request' });
  if (typeof call === 'string') return json(422, { error: call });

  // 3. The database function checks the operator list itself, on every call, before it reads or writes anything.
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${call[0]}`, {
    method: 'POST',
    headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_operator: user.id, ...call[1] }),
  });
  const text = await res.text();
  if (!res.ok) {
    const said = (() => { try { return JSON.parse(text) as { code?: string; message?: string }; } catch { return {}; } })();
    // The funnel and the link count are later migrations: until each is applied the MEMBERS tab still opens, and says it is not counted yet.
    if (said.code === 'PGRST202' && (body!.action === 'alerts' || body!.action === 'pro7' || body!.action === 'funnel' || body!.action === 'gifts' || body!.action === 'links' || body!.action === 'boards' || body!.action === 'roster' || body!.action === 'where_play' || body!.action === 'plays' || body!.action === 'content' || body!.action === 'week' || body!.action === 'reels' || body!.action === 'reel_run' || body!.action === 'workflow' || body!.action === 'invites' || body!.action === 'today' || body!.action === 'import_stored' || body!.action === 'result_find' || body!.action === 'member_page' || body!.action === 'list_find' || body!.action === 'people' || body!.action === 'pro_week' || body!.action === 'today_more' || body!.action === 'import_more' || body!.action === 'import_preview_log')) return json(200, null);
    if (said.code === '42501') { console.warn(`[console-pro] ${user.id}: not an operator (${body!.action})`); return json(403, { error: 'closed' }); }
    console.error(`[console-pro] ${user.id}: ${body!.action} refused (${res.status})`);
    // P0001 = a rule the function states in plain words ("A reason is required."): safe to show the operator.
    return json(said.code === 'P0001' ? 422 : 500, { error: said.code === 'P0001' ? said.message : 'try again' });
  }
  console.log(`[console-pro] ${user.id}: ${body!.action}`);
  // The PAYMENTS tab also shows the switch and the catalog, which live in code.
  if (body!.action === 'orders') return json(200, { ...JSON.parse(text), live: PAYMENTS_LIVE, catalog: PASS_CATALOG });
  // The day's framed briefs sit in a private store: the operator check passed above, so each gets an address that works for two hours.
  if (body!.action === 'reels') {
    const d = JSON.parse(text) as { briefs?: { path: string }[] } | null;
    if (d?.briefs?.length) return json(200, { ...d, briefs: (await Promise.all(d.briefs.map(async ({ path, ...b }) => ({ ...b, url: await briefAddress(path) })))).filter(b => b.url) });
  }
  // The operator check passed above. A run with nothing behind it is closed first, then read again, so "Check again" shows what is true now.
  if (body!.action === 'reel_run') {
    let d = JSON.parse(text) as { going?: string | null } | null;
    if (d?.going && await settleReels()) { const again = await rpc('console_reel_run', { p_operator: user.id }); if (again.ok) d = again.data as typeof d; }
    return json(200, d && { ...d, gate: !!GH_TOKEN && runKeyOk(Deno.env.get('REEL_RUN_KEY')) });
  }
  if (body!.action === 'week') { const d = JSON.parse(text) as { from_at: string; to_at: string }; const { from_at, to_at, ...w } = d; return json(200, { ...w, site: await sitePublishes(from_at, to_at) }); }
  if (body!.action === 'content') { const d = JSON.parse(text) as { paying: Joined[] }; return json(200, { ...d, paying: payingDays(d.paying) }); }
  // TODAY: the database part passed the operator check above; only now is GitHub read.
  if (body!.action === 'today') return json(200, { ...JSON.parse(text), publishes: await publishes() });
  return new Response(text || 'null', { status: 200, headers });
});
