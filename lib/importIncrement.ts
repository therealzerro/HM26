/**
 * ORDER IMPORT-INC-1 (Ledger 12/16 11:18 PM): partial results imports, in increments, safe to repeat.
 * Pure. Shared by the three imports (Admin, `npm run import:results`, console IMPORT) so all three say the same thing:
 *   new · already in · conflicts held · states still missing, for every draw in the paste.
 * Grading after an import touches only the draws that got new rows (that part of the day, and All-Day). Never a board regen.
 */
import { CONFLICT_REASONS, STREAM_RULES, type GuardResult, type ResultRow, type Session } from './resultGuard';

export interface DrawKey { date: string; session: Session }
export interface IncrementReport {
  newRows: number;
  alreadyIn: number;
  conflicts: number;
  /** Typo-guard holds (bad digits, no such draw, …): held too, but not a conflict with a stored value. */
  otherHolds: number;
  missing: { date: string; session: Session; states: string[] }[];
}

const isSunday = (date: string) => new Date(date + 'T12:00:00Z').getUTCDay() === 0;

/** The streams that draw on this date and session and have no row among `rows` (stored + new). */
export function missingStates(date: string, session: Session, rows: readonly ResultRow[]): string[] {
  const have = new Set(rows.filter(r => r.date_et === date && r.session === session).map(r => r.jurisdiction));
  return Object.entries(STREAM_RULES)
    .filter(([code, r]) => r.sessions.includes(session) && !(isSunday(date) && r.noSunday?.includes(session)) && !have.has(code))
    .map(([code]) => code).sort();
}

const drawsOf = (rows: readonly ResultRow[]): DrawKey[] =>
  [...new Set(rows.map(r => `${r.date_et}|${r.session}`))].sort().map(k => ({ date: k.split('|')[0], session: k.split('|')[1] as Session }));

/** What to grade: each draw that got a new row → its part of the day and All-Day, once per date. Nothing new → nothing. */
export function gradeTargets(stored: readonly ResultRow[]): { date: string; scope: 'midday' | 'evening' | 'allday' }[] {
  const out: { date: string; scope: 'midday' | 'evening' | 'allday' }[] = [];
  for (const d of drawsOf(stored)) {
    out.push({ date: d.date, scope: d.session });
    if (!out.some(o => o.date === d.date && o.scope === 'allday')) out.push({ date: d.date, scope: 'allday' });
  }
  return out.sort((a, b) => (a.date + a.scope).localeCompare(b.date + b.scope));
}

/** The import result, from the guard's split and the rows that were stored before. */
export function incrementReport(g: Pick<GuardResult, 'accepted' | 'held' | 'repeats'>, existing: readonly ResultRow[]): IncrementReport {
  const conflicts = g.held.filter(h => CONFLICT_REASONS.includes(h.reason)).length;
  const after = [...existing, ...g.accepted];
  const draws = drawsOf([...g.accepted, ...g.repeats, ...g.held.map(h => h.row)].filter(r => r.session === 'midday' || r.session === 'evening'));
  return {
    newRows: g.accepted.length, alreadyIn: g.repeats.length, conflicts, otherHolds: g.held.length - conflicts,
    missing: draws.map(d => ({ ...d, states: missingStates(d.date, d.session, after) })),
  };
}

/** The same four lines in the Admin result and the command import. */
export function incrementLines(r: IncrementReport): string[] {
  return [
    `New: ${r.newRows}. Already in: ${r.alreadyIn}. Conflicts held: ${r.conflicts}.${r.otherHolds ? ` Other holds: ${r.otherHolds}.` : ''}`,
    ...r.missing.map(m => `Still missing, ${m.date} ${m.session}: ${m.states.length ? `${m.states.length} (${m.states.join(', ')})` : 'none'}`),
    ...(r.conflicts ? ['A conflict is never written over a stored result. Change one only with a correction.'] : []),
  ];
}
