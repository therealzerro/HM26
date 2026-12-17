/**
 * OPS-15 B: the TODAY screen's lines, from one read (console_today + the publishes console-pro reads from GitHub).
 * Each line is "done", "not yet" or "check". Pure: no clock of its own beyond the `now` it is given, so it is tested.
 */
import type { ConsoleToday, TodayMore } from './types';
import { COPY } from './copy';

/** `check` is red and says "needs you": only for what the operator must act on. `note` = worth knowing, nothing to do (CONSOLE-2 part B). */
export type TodayState = 'done' | 'not_yet' | 'check' | 'note';
export interface TodayLine { key: string; label: string; state: TodayState; said: string }

const T = COPY.today;
const at = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
const day = (iso: string) => new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
/** A sign-in link count at or above this share of the day's cap is a "check". */
export const LINKS_WARN = 0.8;

/** After this time (Eastern) a day with nothing handed off needs the operator: the same 10:00 AM as the posting reminder. */
export const REELS_BY = 10 * 60;
const etMinutes = (ms: number) => { const p = new Date(ms).toLocaleTimeString('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit' }).split(':'); return (Number(p[0]) % 24) * 60 + Number(p[1]); };
/** ONTIME-1: late by the one rule (set after a draw's bet cutoff), naming the draws that had already closed, by part of the day. */
function boardSaid(b: ConsoleToday['boards'][number]): string {
  const when = { at: at(b.set_at!) };
  if (!b.late_draws) return fill(T.boardUnknown, when);
  if (!b.late) return fill(T.boardSet, when);
  if (b.after_draw) return fill(T.boardAfter, when);
  const draws = (['midday', 'evening'] as const).map(p => [p, b.late_draws!.filter(d => d.endsWith('|' + p)).map(d => d.split('|')[0])] as const).filter(x => x[1].length)
    .map(([p, s]) => `${T.part[p]} ${s.join(', ')}`).join('; ');
  return fill(b.late_draws.length === 1 ? T.boardLateOne : T.boardLate, { ...when, n: b.late_draws.length, draws });
}
/** `more` undefined = not asked; null = its migration is not applied. */
export function todayLines(t: ConsoleToday, now: number, more?: TodayMore | null): TodayLine[] {
  const out: TodayLine[] = [];
  for (const b of t.boards) {
    const label = fill(T.board, { scope: T.scope[b.scope] });
    out.push(!b.set_at ? { key: 'b|' + b.scope, label, state: 'not_yet', said: T.boardNone }
      : { key: 'b|' + b.scope, label, state: !b.late_draws || b.late ? 'note' : 'done', said: boardSaid(b) });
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
    if (!t.publishes) { out.push({ key: 'p|' + k, label, state: 'note', said: T.publishUnread }); continue; }
    if (!run) { out.push({ key: 'p|' + k, label, state: 'note', said: T.publishNone }); continue; }
    const behind = k === 'site' && typeof t.publishes.behind === 'number' ? ' · ' + (t.publishes.behind ? fill(T.behind, { n: t.publishes.behind }) : T.current) : '';
    const v = { at: day(run.at), commit: run.sha };
    out.push(run.status !== 'completed' ? { key: 'p|' + k, label, state: 'not_yet', said: fill(T.publishRunning, v) }
      : run.conclusion === 'success' ? { key: 'p|' + k, label, state: 'done', said: fill(T.publishDone, v) + behind }
      : { key: 'p|' + k, label, state: 'check', said: fill(T.publishFailed, v) });
  }
  out.push(!t.links ? { key: 'links', label: T.links, state: 'not_yet', said: T.notCounted }
    : { key: 'links', label: T.links, state: t.links.today >= t.links.cap * LINKS_WARN ? 'check' : 'done', said: fill(T.linksSaid, { n: t.links.today, cap: t.links.cap }) });
  out.push({ key: 'claims', label: T.claims, state: t.claims ? 'check' : 'done', said: t.claims ? fill(T.claimsWaiting, { n: t.claims }) : T.claimsNone });
  out.push(!t.roster ? { key: 'roster', label: T.roster, state: 'not_yet', said: T.notCounted }
    : { key: 'roster', label: T.roster, state: t.roster.signed_in >= t.roster.on_roster ? 'done' : 'not_yet', said: fill(T.rosterSaid, { n: t.roster.signed_in, of: t.roster.on_roster }) });
  if (more === null) out.push({ key: 'more', label: T.moreLabel, state: 'note', said: T.moreOff });
  if (more) {
    const r = more.reels, v = { n: r.posted, ready: r.ready, at: r.last_at ? at(r.last_at) : '' };
    out.push({ key: 'reels', label: T.reels, state: r.posted ? 'done' : etMinutes(now) >= REELS_BY ? 'check' : 'not_yet', said: fill(r.posted ? T.reelsSaid : T.reelsNone, v) });
    out.push({ key: 'mail', label: T.mail, state: 'note', said: T.mailOff });   // Ledger 12/17 4:55 PM: left unconnected, no key asked for
    out.push({ key: 'accounts', label: T.accounts, state: 'done', said: fill(T.accountsSaid, { n: more.accounts.made, came: more.accounts.came }) });
    out.push({ key: 'waiting', label: T.waiting, state: more.waiting.length ? 'note' : 'done', said: more.waiting.length ? fill(T.waitingSaid, { n: more.waiting.length }) : T.waitingNone });
    out.push({ key: 'unread', label: T.unread, state: more.unread ? 'check' : 'done', said: more.unread ? fill(T.unreadSaid, { n: more.unread }) : T.unreadNone });
  }
  const recent = t.faults.filter(f => now - Date.parse(f.at) < 24 * 3600e3).length;
  out.push({ key: 'faults', label: T.faults, state: recent ? 'check' : 'done', said: recent ? fill(T.faultsRecent, { n: recent }) : T.faultsNone });
  return out;
}

/** Is everything fine? One line: nothing needs the operator, or what does. */
export function todaySummary(lines: TodayLine[]): { fine: boolean; said: string } {
  const need = lines.filter(l => l.state === 'check').map(l => l.label);
  return need.length ? { fine: false, said: fill(need.length === 1 ? T.needsOne : T.needs, { n: need.length, list: need.join(', ') }) } : { fine: true, said: T.fine };
}

/** The last five faults, newest first: grading runs with errors and failed publish runs. */
export function lastFaults(t: ConsoleToday): ConsoleToday['faults'] {
  return [...t.faults, ...(t.publishes?.failed ?? [])].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 5);
}
export const faultWords = (f: ConsoleToday['faults'][number]) =>
  f.what === 'grading' ? fill(T.faultGrading, { date: f.date ?? '', n: f.errors ?? 0, first: f.first ?? '' }) : fill(T.faultRun, { what: T.publish[f.what as 'site' | 'app'] ?? f.what });
export { day as todayStamp };
