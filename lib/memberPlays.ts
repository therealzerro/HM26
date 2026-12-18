/**
 * WEB-2 section 4 — the Played log. CTA-2 item 2: Free logs too and reads back 7 days; older plays are kept (constants/ladder.ts). Plan docs/plans/WEB2_S4_PLAYED_LOG.md, accepted by Ledger 12/16 7:06 PM with change 2:
 * a play closes at its draw's bet cutoff (the server's play_close_at), never when the result is entered.
 *
 * The SERVER decides every rule (migrations 2026_12_17_web2_s4_played_log.sql and 2026_12_17_cta2_ladder.sql): how far back a member reads, which draws are open, the
 * close, the grade. Nothing here widens it. The helpers below only describe what came back, and refuse early what the server
 * would refuse anyway, so a member is told at once.
 * Words: no money, no win, hit or luck; a match is "Your played number matched."
 */
import { defaultDeps, type Deps, type MemberSession } from './memberAuth';
import { localSource } from './memberSource';
import { LADDER } from '@/constants/ladder';
import { STREAMS } from '@/site/streams';
import { drawOf } from './memberMatch';

export type PlayKind = 'straight' | 'any_order';
export type PlaySession = 'midday' | 'evening';
export type PlayGrade = 'straight' | 'any_order' | 'none' | 'pending';
export type PlaySource = 'signal' | 'number_book' | 'typed';
export interface Play {
  id: string; digits: string; kind: PlayKind; jurisdiction: string; session: PlaySession; draw_date: string; source: PlaySource;
  close_at: string; open: boolean; grade: PlayGrade; results: string[]; created_at: string;
}
export interface PlaySlot { draw_date: string; session: PlaySession; close_at: string; open: boolean; refusal: string | null }
export interface PlayPrefs { share: boolean; asked: boolean; tag: string }
export interface TickerPlay { tag: string; digits: string; grade: 'straight' | 'any_order'; jurisdiction: string; session: PlaySession; draw_date: string }
export interface PlaysByDay { key: string; logged: number; matched: number; straight: number }
export interface ConsolePlays { members: number; sharing: number; by_day: PlaysByDay[] }

export const PLAY_COPY = {
  button: 'I played this',
  sheetTitle: 'Log a played number',
  number: 'Number', kind: 'How', straight: 'Straight (exact order)', anyOrder: 'Any order',
  state: 'State', change: 'Change', draw: 'Draw', today: 'Today', tomorrow: 'Tomorrow',
  midday: 'Midday', evening: 'Evening', closed: 'Closed', noDraw: 'No draw',
  save: 'Save', saving: 'Saving...', saved: 'Saved to My Numbers.', edit: 'Save changes', remove: 'Remove', cancel: 'Cancel', done: 'Done',
  closeRule: 'Plays close at the draw\'s cutoff, before it is drawn. After that a play cannot be added, changed or removed.',
  allClosed: 'Every draw you can log for this state is closed now.',
  needDigits: 'Enter three digits.', needState: 'Choose your state first.', failed: 'Could not save. Try again.',
  notHere: 'The Played log is in the web app.', notYet: 'The Played log is not open yet.',
  about: 'Log the numbers you play. The record grades them.',
  kept: (n: number) => `${n} older ${n === 1 ? 'play is' : 'plays are'} kept`,
  keptLine: `Free shows the last ${LADDER.logDays} days. Pro opens all of it.`,
  weekStarted: 'Your Pro week started with this play.',
  title: 'My plays', tab: 'My Numbers', empty: 'No plays yet. Tap "I played this" on a number to log one.',
  views: { list: 'List', calendar: 'Calendar', states: 'By state' },
  grade: { straight: 'STRAIGHT MATCH', any_order: 'ANY-ORDER MATCH', none: 'NO MATCH', pending: 'WAITING FOR THE DRAW' } as Record<PlayGrade, string>,
  matched: 'Your played number matched.',
  drawn: (d: string) => `Drawn: ${d}`,
  open: 'Open until the cutoff',
  totals: (n: number, s: number, a: number) => `${n} ${n === 1 ? 'play' : 'plays'} · ${s} straight ${s === 1 ? 'match' : 'matches'} · ${a} any-order`,
  totalsNote: 'Your own log. Only you see these totals.',
  shareTitle: 'Show this match in the ticker?',
  shareAsk: (tag: string) => `It would show as Member ••${tag}, with the number and the draw. No name or email is shown.`,
  shareYes: 'Yes, show it', shareNo: 'Not now',
  shareSetting: 'Show my matches in the ticker', shareOn: (tag: string) => `On: shown as Member ••${tag}.`, shareOff: 'Off.',
  tickerLead: 'PLAYED NUMBER',
  tickerLine: (tag: string, draw: string, digits: string) => `Member ••${tag} · ${draw} · ${digits}`,
  ofState: (n: number, m: number) => `${n} ${n === 1 ? 'play' : 'plays'} · ${m} matched`,
} as const;

export class PlayRefused extends Error { constructor(message: string, readonly status: number) { super(message); } }

/** The server's own words on a refusal (a rule it states), else a plain failure. */
async function call<T>(s: MemberSession, fn: string, args: Record<string, unknown>, d: Deps): Promise<T> {
  // The phone app has no Played log: its source answers 404 for these calls.
  const local = localSource();
  if (local) { try { return (await local.answer(fn, args)) as T; } catch { throw new PlayRefused(PLAY_COPY.notHere, 404); } }
  const res = await d.fetch(`${d.url}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: d.anonKey, Authorization: `Bearer ${s.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
  });
  const text = await res.text();
  // 404 = the server function is not there yet (its migration is not applied).
  if (res.status === 404) throw new PlayRefused(PLAY_COPY.notYet, 404);
  if (!res.ok) {
    let said: { code?: string; message?: string } = {};
    try { said = JSON.parse(text); } catch { /* not JSON */ }
    // P0001 = a rule stated in plain words; 42501 = not Pro / not signed in, also in plain words.
    throw new PlayRefused(said.code === 'P0001' || said.code === '42501' ? String(said.message ?? PLAY_COPY.failed) : PLAY_COPY.failed, res.status);
  }
  return (text ? JSON.parse(text) : null) as T;
}

export const getPlaySlots = (s: MemberSession, stream: string, d: Deps = defaultDeps()) => call<PlaySlot[] | null>(s, 'member_play_slots', { p_stream: stream }, d);
export const savePlay = (s: MemberSession, p: { id?: string | null; digits: string; kind: PlayKind; stream: string; session: PlaySession; date: string; source: PlaySource }, d: Deps = defaultDeps()) =>
  call<{ id: string; close_at: string; pro_week?: boolean }>(s, 'member_play_save', { p_id: p.id ?? null, p_digits: p.digits, p_kind: p.kind, p_stream: p.stream, p_session: p.session, p_date: p.date, p_source: p.source }, d);
export const deletePlay = (s: MemberSession, id: string, d: Deps = defaultDeps()) => call<null>(s, 'member_play_delete', { p_id: id }, d);
export const getPlays = (s: MemberSession, from: string, to: string, d: Deps = defaultDeps()) => call<Play[]>(s, 'member_plays', { p_from: from, p_to: to }, d);
export const getPlayPrefs = (s: MemberSession, d: Deps = defaultDeps()) => call<PlayPrefs | null>(s, 'member_play_prefs', {}, d);
export const setPlayShare = (s: MemberSession, on: boolean, d: Deps = defaultDeps()) => call<PlayPrefs>(s, 'member_play_share', { p_on: on }, d);
export const getTickerPlays = (s: MemberSession, date: string, d: Deps = defaultDeps()) => call<TickerPlay[]>(s, 'ticker_plays', { p_date: date }, d);

/** Three digits, nothing else. */
export const playDigits = (raw: string): string | null => (/^[0-9]{3}$/.test(raw.trim()) ? raw.trim() : null);
/** A slot is open only while the server said so AND its close has not passed on this device's clock since. */
export const slotOpen = (x: Pick<PlaySlot, 'open' | 'close_at'>, now: number): boolean => x.open && now < Date.parse(x.close_at);
/** The first draw still open, in order: today Midday, today Evening, tomorrow Midday, tomorrow Evening. */
export const nextOpenSlot = (slots: readonly PlaySlot[], now: number): PlaySlot | null =>
  [...slots].sort((a, b) => a.draw_date.localeCompare(b.draw_date) || (a.session === b.session ? 0 : a.session === 'midday' ? -1 : 1)).find(x => slotOpen(x, now)) ?? null;
export const isMatch = (g: PlayGrade): g is 'straight' | 'any_order' => g === 'straight' || g === 'any_order';
/** The member's own totals, for their own page only. */
export const playTotals = (plays: readonly Play[]) => ({
  n: plays.length, straight: plays.filter(p => p.grade === 'straight').length, anyOrder: plays.filter(p => p.grade === 'any_order').length,
});
/** Plays and matches for each state, most plays first. */
export const playsByState = (plays: readonly Play[]): { code: string; name: string; n: number; matched: number }[] => {
  const m = new Map<string, { n: number; matched: number }>();
  for (const p of plays) { const x = m.get(p.jurisdiction) ?? { n: 0, matched: 0 }; x.n++; if (isMatch(p.grade)) x.matched++; m.set(p.jurisdiction, x); }
  return [...m].map(([code, x]) => ({ code, name: STREAMS.find(s => s.code === code)?.name ?? code, ...x })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
};
/** The draw's name as the record writes it ("Florida Midday"). */
export const playDraw = (p: { jurisdiction: string; session: PlaySession }) => drawOf(p);
