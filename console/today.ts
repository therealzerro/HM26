/**
 * OPS-15 B: the TODAY screen's lines, from one read (console_today + the publishes console-pro reads from GitHub).
 * Each line is "done", "not yet" or "check". Pure: no clock of its own beyond the `now` it is given, so it is tested.
 */
import type { ConsoleToday } from './types';
import { COPY } from './copy';

export type TodayState = 'done' | 'not_yet' | 'check';
export interface TodayLine { key: string; label: string; state: TodayState; said: string }

const T = COPY.today;
const at = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
const day = (iso: string) => new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
/** A sign-in link count at or above this share of the day's cap is a "check". */
export const LINKS_WARN = 0.8;

export function todayLines(t: ConsoleToday, now: number): TodayLine[] {
  const out: TodayLine[] = [];
  for (const b of t.boards) {
    const label = fill(T.board, { scope: T.scope[b.scope] });
    out.push(!b.set_at ? { key: 'b|' + b.scope, label, state: 'not_yet', said: T.boardNone }
      : { key: 'b|' + b.scope, label, state: b.late ? 'check' : 'done', said: fill(b.late ? T.boardLate : T.boardSet, { at: at(b.set_at) }) });
  }
  for (const i of t.imports) {
    const label = fill(T.results, { session: T.scope[i.session] });
    const odd = i.odd.map(o => `${o.stream} ${o.n}/${o.draws}`);
    const state: TodayState = i.rows === 0 ? 'not_yet' : i.missing.length || odd.length ? 'check' : 'done';
    const parts = [i.rows === 0 ? T.resultsNone : fill(T.resultsGot, { rows: i.rows, states: i.states, expected: i.expected, at: i.last_at ? at(i.last_at) : '' })];
    if (i.rows > 0 && i.missing.length) parts.push(fill(T.missing, { n: i.missing.length, list: i.missing.join(', ') }));
    if (odd.length) parts.push(fill(T.odd, { list: odd.join(', ') }));
    out.push({ key: 'r|' + i.session, label, state, said: parts.join(' ') });
    const g = fill(T.grading, { session: T.scope[i.session] });
    out.push(i.rows === 0 ? { key: 'g|' + i.session, label: g, state: 'not_yet', said: T.gradeWait }
      : i.grade_errors ? { key: 'g|' + i.session, label: g, state: 'check', said: T.gradeErrors }
      : i.graded ? { key: 'g|' + i.session, label: g, state: 'done', said: fill(T.graded, { at: i.graded_at ? at(i.graded_at) : '' }) }
      : { key: 'g|' + i.session, label: g, state: 'not_yet', said: T.gradeNot });
  }
  for (const [k, run] of [['site', t.publishes?.site], ['app', t.publishes?.app]] as const) {
    const label = T.publish[k];
    if (!t.publishes) { out.push({ key: 'p|' + k, label, state: 'check', said: T.publishUnread }); continue; }
    if (!run) { out.push({ key: 'p|' + k, label, state: 'check', said: T.publishNone }); continue; }
    const v = { at: day(run.at), commit: run.sha };
    out.push(run.status !== 'completed' ? { key: 'p|' + k, label, state: 'not_yet', said: fill(T.publishRunning, v) }
      : run.conclusion === 'success' ? { key: 'p|' + k, label, state: 'done', said: fill(T.publishDone, v) }
      : { key: 'p|' + k, label, state: 'check', said: fill(T.publishFailed, v) });
  }
  out.push(!t.links ? { key: 'links', label: T.links, state: 'not_yet', said: T.notCounted }
    : { key: 'links', label: T.links, state: t.links.today >= t.links.cap * LINKS_WARN ? 'check' : 'done', said: fill(T.linksSaid, { n: t.links.today, cap: t.links.cap }) });
  out.push({ key: 'claims', label: T.claims, state: t.claims ? 'check' : 'done', said: t.claims ? fill(T.claimsWaiting, { n: t.claims }) : T.claimsNone });
  out.push(!t.roster ? { key: 'roster', label: T.roster, state: 'not_yet', said: T.notCounted }
    : { key: 'roster', label: T.roster, state: t.roster.signed_in >= t.roster.on_roster ? 'done' : 'not_yet', said: fill(T.rosterSaid, { n: t.roster.signed_in, of: t.roster.on_roster }) });
  const recent = t.faults.filter(f => now - Date.parse(f.at) < 24 * 3600e3).length;
  out.push({ key: 'faults', label: T.faults, state: recent ? 'check' : 'done', said: recent ? fill(T.faultsRecent, { n: recent }) : T.faultsNone });
  return out;
}

/** The last five faults, newest first: grading runs with errors and failed publish runs. */
export function lastFaults(t: ConsoleToday): ConsoleToday['faults'] {
  return [...t.faults, ...(t.publishes?.failed ?? [])].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 5);
}
export const faultWords = (f: ConsoleToday['faults'][number]) =>
  f.what === 'grading' ? fill(T.faultGrading, { date: f.date ?? '', n: f.errors ?? 0, first: f.first ?? '' }) : fill(T.faultRun, { what: T.publish[f.what as 'site' | 'app'] ?? f.what });
export { day as todayStamp };
