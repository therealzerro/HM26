/**
 * MKT-107 B3 — the held-results list and "Correct a result".
 *
 * A row the typo guard (lib/resultGuard.ts) refuses is NOT stored in
 * `histories`. It is written to `audit_logs` as a `result_held` row so it is
 * never lost, and shows in Admin until the operator closes it. Closing writes
 * a `result_hold_closed` row; nothing is ever deleted.
 *
 * Every function takes an `io` so the Admin app (ops key) and the command-line
 * import (service role) share one implementation. Paths are PostgREST paths.
 */
import { guardResults, keyOnly, type GuardResult, type Held, type ResultRow } from './resultGuard';

export interface Io {
  get<T>(path: string): Promise<T>;
  post(path: string, body: unknown, prefer?: string): Promise<unknown>;
  patch(path: string, body: unknown): Promise<unknown>;
}
export type LedgerRow = ResultRow & { game: string };
export const todayET = (now = new Date()): string => now.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
export const combosetOf = (digits: string) => `{${digits.split('').sort().join(',')}}`;
const KEEP = 'Double Draw, keep both' as const;

/** Stored results for the given dates, paged past the 1,000-row cap. */
export async function storedFor(io: Io, dates: string[]): Promise<(ResultRow & { id: string; game: string })[]> {
  const out: (ResultRow & { id: string; game: string })[] = [];
  const uniq = [...new Set(dates)].filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d));
  for (let i = 0; i < uniq.length; i += 20) {
    const part = uniq.slice(i, i + 20).join(',');
    for (let off = 0; ; off += 1000) {
      const page = await io.get<(ResultRow & { id: string; game: string })[]>(`/rest/v1/histories?date_et=in.(${part})&jurisdiction=not.is.null&select=id,jurisdiction,game,date_et,session,result_digits&order=id&limit=1000&offset=${off}`);
      out.push(...page);
      if (page.length < 1000) break;
    }
  }
  return out;
}

/**
 * Run the guard over an import. Returns the rows that may be stored. If the
 * stored rows cannot be read, the guard cannot judge duplicates: it throws,
 * and the caller must stop the import (fail safe — nothing unguarded goes in).
 */
export async function guardImport<T extends LedgerRow>(io: Io, rows: T[], now = new Date()): Promise<GuardResult<T>> {
  // IMPORT-INC-1: the stored rows are always read. Switch off = no schedule checks, but the key rule still holds:
  // a repeat is "already in", a different value is a conflict, held, never written.
  const existing = await storedFor(io, rows.map(r => r.date_et));
  if (!(await guardEnabled(io))) return { ...keyOnly(rows, existing), off: true, existing } as GuardResult<T> & { off: true; existing: typeof existing };
  return { ...guardResults(rows, existing, todayET(now)), existing } as GuardResult<T> & { existing: typeof existing };
}

/** Write held rows to the list. Returns how many were written. */
export async function recordHeld(io: Io, held: Held<LedgerRow>[], meta: { importId?: string; source: string }): Promise<number> {
  if (!held.length) return 0;
  await io.post('/rest/v1/audit_logs', held.map(h => ({
    actor_id: null, action: 'result_held',
    target: `${h.row.jurisdiction}|${h.row.date_et}|${h.row.session}|${h.row.result_digits}`,
    payload_meta: {
      row: { jurisdiction: h.row.jurisdiction, game: h.row.game, date_et: h.row.date_et, session: h.row.session, result_digits: h.row.result_digits },
      reason: h.reason, detail: h.detail, action: h.action ?? null, import_id: meta.importId ?? null, source: meta.source,
    },
  })));
  return held.length;
}

export interface OpenHold { id: string; created_at: string; row: LedgerRow; reason: string; detail: string; action: string | null }
interface LogRow { id: string; action: string; created_at: string; payload_meta: any }

/** Held rows not yet closed, newest first. The same row held twice shows once. */
export async function listOpenHolds(io: Io): Promise<OpenHold[]> {
  const logs = await io.get<LogRow[]>(`/rest/v1/audit_logs?action=in.(result_held,result_hold_closed)&select=id,action,created_at,payload_meta&order=created_at.desc&limit=1000`);
  const closed = new Set<string>();
  for (const l of logs) if (l.action === 'result_hold_closed') for (const id of l.payload_meta?.hold_ids ?? []) closed.add(id);
  const seen = new Set<string>();
  const open: OpenHold[] = [];
  for (const l of logs) {
    if (l.action !== 'result_held' || closed.has(l.id) || !l.payload_meta?.row) continue;
    const r = l.payload_meta.row as LedgerRow;
    const k = `${r.jurisdiction}|${r.date_et}|${r.session}|${r.result_digits}`;
    if (seen.has(k)) continue;
    seen.add(k);
    open.push({ id: l.id, created_at: l.created_at, row: r, reason: l.payload_meta.reason, detail: l.payload_meta.detail, action: l.payload_meta.action ?? null });
  }
  return open;
}

/** Every log id holding the same row as `hold` (so one close clears repeats of it). */
async function sameRowIds(io: Io, hold: OpenHold): Promise<string[]> {
  const t = `${hold.row.jurisdiction}|${hold.row.date_et}|${hold.row.session}|${hold.row.result_digits}`;
  const rows = await io.get<{ id: string }[]>(`/rest/v1/audit_logs?action=eq.result_held&target=eq.${encodeURIComponent(t)}&select=id`);
  return [...new Set([hold.id, ...rows.map(r => r.id)])];
}

/** Close a hold without storing the row ("not a real result"). */
export async function dismissHold(io: Io, hold: OpenHold): Promise<void> {
  await io.post('/rest/v1/audit_logs', { actor_id: null, action: 'result_hold_closed', target: hold.id, payload_meta: { hold_ids: await sameRowIds(io, hold), how: 'dismissed', row: hold.row } });
}

/** "Double Draw, keep both": store the held second result beside the first, then close the hold. */
export async function keepBothDoubleDraw(io: Io, hold: OpenHold, now = new Date()): Promise<void> {
  if (hold.action !== KEEP) throw new Error('This held row is not a Double Draw hold.');
  const k = `${hold.row.jurisdiction}|${hold.row.date_et}|${hold.row.session}`;
  const existing = await storedFor(io, [hold.row.date_et]);
  const g = guardResults([hold.row], existing, todayET(now), new Set([k]));
  if (g.held.length) throw new Error(g.held[0].detail);
  if (g.accepted.length) {
    await io.post('/rest/v1/histories?on_conflict=jurisdiction,game,date_et,session,result_digits',
      [{ ...hold.row, comboset_sorted: combosetOf(hold.row.result_digits), source: 'lotterypost_manual' }], 'resolution=merge-duplicates,return=minimal');
  }
  await io.post('/rest/v1/audit_logs', { actor_id: null, action: 'result_hold_closed', target: hold.id, payload_meta: { hold_ids: await sameRowIds(io, hold), how: 'double_draw_keep_both', row: hold.row } });
}

/**
 * "Store it anyway" (Ledger 12/14): store a held row exactly as pasted, whatever
 * the reason it was held. A real result must never stay out of the data waiting
 * on a code change. The reason typed by the operator is logged.
 */
export async function storeAnyway(io: Io, hold: OpenHold, why: string, by = 'admin app'): Promise<void> {
  const reason = why.trim();
  if (reason.length < 3) throw new Error('Type a short reason first. It is logged.');
  if (!/^[0-9]{3}$/.test(hold.row.result_digits)) throw new Error('This row is not three digits and cannot be stored as a result. Close it instead.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(hold.row.date_et) || !['midday', 'evening'].includes(hold.row.session) || !hold.row.jurisdiction || !hold.row.game) throw new Error('This row is missing a stream, game, date or session and cannot be stored. Close it instead.');
  await io.post('/rest/v1/histories?on_conflict=jurisdiction,game,date_et,session,result_digits',
    [{ ...hold.row, comboset_sorted: combosetOf(hold.row.result_digits), source: 'lotterypost_manual' }], 'resolution=merge-duplicates,return=minimal');
  await io.post('/rest/v1/audit_logs', { actor_id: null, action: 'result_hold_closed', target: hold.id,
    payload_meta: { hold_ids: await sameRowIds(io, hold), how: 'stored_anyway', by, why: reason, held_for: hold.reason, row: hold.row } });
}

// ── The guard switch ────────────────────────────────────────────────────────
// One switch for every import surface, kept as the newest `result_guard_switch`
// row in the audit log (so every flip is on record). No row = ON. If the switch
// cannot be read, the guard stays ON.
export async function guardEnabled(io: Io): Promise<boolean> {
  try {
    const rows = await io.get<{ payload_meta: { on?: boolean } | null }[]>('/rest/v1/audit_logs?action=eq.result_guard_switch&select=payload_meta&order=created_at.desc&limit=1');
    return rows[0]?.payload_meta?.on !== false;
  } catch { return true; }
}
export async function setGuardEnabled(io: Io, on: boolean, by = 'admin app'): Promise<void> {
  await io.post('/rest/v1/audit_logs', { actor_id: null, action: 'result_guard_switch', target: on ? 'on' : 'off', payload_meta: { on, by } });
}

// ── Correct a result ────────────────────────────────────────────────────────
export interface StoredResult { id: string; jurisdiction: string; game: string; date_et: string; session: 'midday' | 'evening'; result_digits: string; discrepancy: string | null }
export type Grade = 'none' | 'box' | 'straight';
export interface GradedTouch { scope: string; rank: number | null; posted_order: string | null; /** the grade now stored */ stored: Grade; /** the grade the corrected results give */ after: Grade }
export interface CorrectionPreview { row: StoredResult; newDigits: string; /** Board rows whose grade hangs on this result, before and after. */ touched: GradedTouch[]; /** True when some grade would be different after re-grading. */ gradeChanges: boolean }

export async function findResults(io: Io, jurisdiction: string, date_et: string): Promise<StoredResult[]> {
  return io.get<StoredResult[]>(`/rest/v1/histories?jurisdiction=eq.${encodeURIComponent(jurisdiction)}&date_et=eq.${date_et}&select=id,jurisdiction,game,date_et,session,result_digits,discrepancy&order=session.desc,created_at,id`);
}

/** The grade a posted number earns against a day's results (straight beats box). */
export function gradeOf(posted: string, scope: string, results: { session: string; result_digits: string }[]): Grade {
  const mine = results.filter(r => scope === 'allday' || r.session === scope);
  if (mine.some(r => r.result_digits === posted)) return 'straight';
  const set = combosetOf(posted);
  return mine.some(r => combosetOf(r.result_digits) === set) ? 'box' : 'none';
}

/** What a correction would touch. Nothing is written. */
export async function previewCorrection(io: Io, row: StoredResult, newDigits: string): Promise<CorrectionPreview> {
  if (!/^[0-9]{3}$/.test(newDigits)) throw new Error('A result is exactly three digits, 0 to 9.');
  if (newDigits === row.result_digits) throw new Error('That is the result already stored.');
  const day = await storedFor(io, [row.date_et]);
  if (day.some(r => r.id !== row.id && r.jurisdiction === row.jurisdiction && r.session === row.session && r.result_digits === newDigits)) throw new Error(`${newDigits} is already stored for this draw. Nothing to correct.`);
  const after = day.map(r => (r.id === row.id ? { ...r, result_digits: newDigits } : r));
  const at = await io.get<{ scope: string; rank: number | null; posted_order: string | null; hit_box: boolean | null; hit_straight: boolean | null }[]>(
    `/rest/v1/adaptive_tracking?slate_date=eq.${row.date_et}&select=scope,rank,posted_order,hit_box,hit_straight&order=scope,rank`);
  const touched: GradedTouch[] = [];
  for (const a of at) {
    if (!a.posted_order || !(a.scope === 'allday' || a.scope === row.session)) continue;
    const stored: Grade = a.hit_straight ? 'straight' : a.hit_box ? 'box' : 'none';
    const next = gradeOf(a.posted_order, a.scope, after);
    const hangsOnRow = combosetOf(a.posted_order) === combosetOf(row.result_digits) || combosetOf(a.posted_order) === combosetOf(newDigits);
    if (hangsOnRow || stored !== next && gradeOf(a.posted_order, a.scope, day) !== next) touched.push({ scope: a.scope, rank: a.rank, posted_order: a.posted_order, stored, after: next });
  }
  return { row, newDigits, touched, gradeChanges: touched.some(t => t.stored !== t.after) };
}

/** Save the correction: new digits, old → new logged on the row and in the audit log. Grades are NOT touched here. */
export async function saveCorrection(io: Io, p: CorrectionPreview, now = new Date()): Promise<void> {
  const line = `${now.toISOString()} corrected ${p.row.result_digits} -> ${p.newDigits}`;
  await io.patch(`/rest/v1/histories?id=eq.${p.row.id}`, {
    result_digits: p.newDigits, comboset_sorted: combosetOf(p.newDigits),
    discrepancy: p.row.discrepancy ? `${p.row.discrepancy}; ${line}` : line,
  });
  await io.post('/rest/v1/audit_logs', { actor_id: null, action: 'result_corrected', target: `${p.row.jurisdiction}|${p.row.date_et}|${p.row.session}`,
    payload_meta: { history_id: p.row.id, old: p.row.result_digits, new: p.newDigits, graded_rows_touched: p.touched.length, grade_changes: p.gradeChanges } });
}
