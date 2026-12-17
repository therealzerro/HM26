/**
 * MKT-107 B3 (amended by Ledger 2026-12-14) — the typo guard.
 *
 * Publishing on every import means a paste error would go public. Each NEW
 * result row is checked here; a failing row is HELD (the rest of the import
 * goes through) and listed for the operator. Pure: no network, no storage.
 *
 * Wired into both imports through lib/heldResults.ts. The schedule below was
 * derived from the rows on record (4/9/2026 → 12/12/2026) and agrees with the
 * operator's schedule list of 12/13/2026 on every stream.
 */
export type Session = 'midday' | 'evening';
export interface ResultRow { jurisdiction: string; date_et: string; session: Session; result_digits: string }

export interface StreamRule {
  sessions: Session[];
  /** Most results one (date, session) may hold. Default 1. */
  max?: Partial<Record<Session, number>>;
  /** Sessions with no Sunday draw. */
  noSunday?: Session[];
  /** A second, different result on one (date, session) may be a real Double Draw: held with a keep-both action. */
  doubleDraw?: boolean;
}

const both: Session[] = ['midday', 'evening'];
const eve: Session[] = ['evening'];
const TWO = 'AR AZ CA CO CT DC DE FL GA IA ID IL IN KS KY ME,NH,VT MI MO MS NC NJ NM NY OH ON PA SC TN TX VA WI'.split(' ');
const ONE = 'LA MN NE OK QC W.Canada WA WV'.split(' ');

/** Derived from data; confirmed against the operator's list 12/13/2026. */
export const STREAM_RULES: Record<string, StreamRule> = {
  ...Object.fromEntries(TWO.map(c => [c, { sessions: both }])),
  ...Object.fromEntries(ONE.map(c => [c, { sessions: eve }])),
  TX: { sessions: both, max: { midday: 2, evening: 2 }, noSunday: ['midday', 'evening'] },
  GA: { sessions: both, max: { evening: 2 } },
  DC: { sessions: both, max: { evening: 2 } },
  TN: { sessions: both, max: { midday: 2 }, noSunday: ['midday'] },
  AR: { sessions: both, noSunday: ['midday'] },
  SC: { sessions: both, noSunday: ['midday'] },
  WV: { sessions: eve, noSunday: ['evening'] },
  NJ: { sessions: both, doubleDraw: true },
  NC: { sessions: both, doubleDraw: true },
  MI: { sessions: both, doubleDraw: true },
};

export type HoldReason = 'bad-digits' | 'unknown-stream' | 'bad-date' | 'future-date' | 'no-such-session' | 'no-sunday-draw' | 'over-max' | 'double-draw';
export interface Held<T extends ResultRow = ResultRow> { row: T; reason: HoldReason; detail: string; /** The one extra action Admin offers for this hold, if any. */ action?: 'Double Draw, keep both' }
export interface GuardResult<T extends ResultRow = ResultRow> { accepted: T[]; held: Held<T>[]; /** Rows already stored, digit for digit: nothing to add, nothing to hold. */ repeats: T[] }

const keyOf = (r: ResultRow) => `${r.jurisdiction}|${r.date_et}|${r.session}`;
export const maxFor = (code: string, session: Session) => STREAM_RULES[code]?.max?.[session] ?? 1;

function validDate(d: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = new Date(d + 'T12:00:00Z');
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
}

/**
 * @param incoming rows from this import, in paste order
 * @param existing rows already stored for the same streams and dates
 * @param todayET  today's date in Eastern time (YYYY-MM-DD)
 * @param keepBoth keys ("NJ|2026-07-09|midday") the operator has cleared as Double Draw
 */
/**
 * IMPORT-INC-1 (Ledger 12/16 11:18 PM): the key rule alone, for when the typo guard is switched off. A row whose stream, draw and
 * date already hold the same digits is a repeat ("already in"); a different value where the stream is full is HELD as a
 * conflict, never written. Only a correction (OPS-15 D3) changes a stored value. No schedule checks here: those are the typo guard's.
 */
export function keyOnly<T extends ResultRow>(incoming: T[], existing: ResultRow[]): GuardResult<T> {
  const stored = new Map<string, Set<string>>();
  for (const r of existing) { const k = keyOf(r); if (!stored.has(k)) stored.set(k, new Set()); stored.get(k)!.add(r.result_digits); }
  const out: GuardResult<T> = { accepted: [], held: [], repeats: [] };
  for (const row of incoming) {
    const k = keyOf(row), have = stored.get(k) ?? new Set<string>();
    if (have.has(row.result_digits)) { out.repeats.push(row); continue; }
    const max = maxFor(row.jurisdiction, row.session);
    if (have.size >= max) {
      out.held.push({ row, reason: 'over-max', detail: `${row.jurisdiction} ${row.date_et} ${row.session} already holds ${[...have].join(', ')}. Not overwritten: change it with a correction.` });
      continue;
    }
    have.add(row.result_digits); stored.set(k, have);
    out.accepted.push(row);
  }
  return out;
}
/** IMPORT-INC-1: the holds that are conflicts with a stored value (the rest are typo-guard holds). */
export const CONFLICT_REASONS: readonly HoldReason[] = ['over-max', 'double-draw'];

export function guardResults<T extends ResultRow>(incoming: T[], existing: ResultRow[], todayET: string, keepBoth: ReadonlySet<string> = new Set()): GuardResult<T> {
  const stored = new Map<string, Set<string>>();
  for (const r of existing) { const k = keyOf(r); if (!stored.has(k)) stored.set(k, new Set()); stored.get(k)!.add(r.result_digits); }
  const out: GuardResult<T> = { accepted: [], held: [], repeats: [] };
  const hold = (row: T, reason: HoldReason, detail: string, action?: Held['action']) => out.held.push({ row, reason, detail, ...(action ? { action } : {}) });

  for (const row of incoming) {
    const rule = STREAM_RULES[row.jurisdiction];
    if (!/^[0-9]{3}$/.test(row.result_digits ?? '')) { hold(row, 'bad-digits', 'A result is exactly three digits, 0 to 9.'); continue; }
    if (!rule) { hold(row, 'unknown-stream', `"${row.jurisdiction}" is not one of the 39 streams.`); continue; }
    if (!validDate(row.date_et)) { hold(row, 'bad-date', `"${row.date_et}" is not a date.`); continue; }
    if (row.date_et > todayET) { hold(row, 'future-date', `${row.date_et} is after today (${todayET}).`); continue; }
    if (!rule.sessions.includes(row.session)) { hold(row, 'no-such-session', `${row.jurisdiction} has no ${row.session} draw.`); continue; }
    if (rule.noSunday?.includes(row.session) && new Date(row.date_et + 'T12:00:00Z').getUTCDay() === 0) {
      hold(row, 'no-sunday-draw', `${row.jurisdiction} has no Sunday ${row.session} draw.`); continue;
    }
    const k = keyOf(row);
    const have = stored.get(k) ?? new Set<string>();
    if (have.has(row.result_digits)) { out.repeats.push(row); continue; }
    const max = maxFor(row.jurisdiction, row.session) + (keepBoth.has(k) ? 1 : 0);
    if (have.size >= max) {
      const others = [...have].join(', ');
      if (rule.doubleDraw && have.size === 1 && !keepBoth.has(k)) hold(row, 'double-draw', `${row.jurisdiction} ${row.date_et} ${row.session} already holds ${others}. A second result is kept only as a Double Draw.`, 'Double Draw, keep both');
      else hold(row, 'over-max', `${row.jurisdiction} ${row.date_et} ${row.session} already holds ${others}; this stream takes ${maxFor(row.jurisdiction, row.session)} there.`);
      continue;
    }
    have.add(row.result_digits); stored.set(k, have);
    out.accepted.push(row);
  }
  return out;
}
