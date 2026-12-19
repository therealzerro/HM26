/**
 * CTA-2 items 2 and 7: tracked numbers ("Tell me when my number draws"). The list lives on the account; the SERVER decides the limits
 * and which rows are on (supabase/migrations/2026_12_17_cta2_ladder.sql, 2026_12_19_member_states.sql). The alert is a list in the app, on Home and in My plays; no
 * email is sent. A draw is listed only when it came after the member began tracking, and only as a fact: drawn, where, when.
 * The Number Book (lib/myNumbers.ts, lists on the device) is unchanged and is not this.
 */
import { defaultDeps, type Deps, type MemberSession } from './memberAuth';
import { memberRpc } from './memberData';
import { STATES_COPY } from '@/constants/myStatesCopy';
import { STREAMS } from '@/site/streams';

export interface TrackedDraw { date: string; stream: string; session: 'midday' | 'evening'; digits: string }
/**
 * WEBAPP-UI-3 item 1: where a tracked number is looked for. 'mine' = "Your state(s)" as it stands each time; 'all' = every state (Pro); 'pick' =
 * the states in `picked`. "When it is drawn" means drawn there and nowhere else: the server lists no other draw.
 */
export type TrackMode = 'mine' | 'all' | 'pick';
/** active false = over what Free has, kept and paused. */
export interface Tracked { id: string; digits: string; mode: TrackMode; picked: string[]; since: string; active: boolean; draws: TrackedDraw[];
  /** MYNUM-MATCH-1: every draw of it since it was tracked, counted once each, and the newest of them. Absent before that migration. */ straight?: number; box?: number; matches?: TrackedDraw[] }
/** The one rule: the same order is a straight; the same digits in any other order are a box; anything else is neither. A draw is never both. */
export const matchType = (tracked: string, drawn: string): 'straight' | 'box' | null =>
  (drawn === tracked ? 'straight' : [...drawn].sort().join('') === [...tracked].sort().join('') ? 'box' : null);
export type TrackAnswer = { ok: true; already?: boolean } | { ok: false; why: 'count' | 'state' | 'home' | 'full' };
export interface NumberDraws { pro: boolean; need_state?: boolean; stream?: string | null; from?: string; n?: number; rows?: { date_et: string; jurisdiction: string; session: 'midday' | 'evening'; result_digits: string }[] }

export const getTracked = (s: MemberSession, d: Deps = defaultDeps()) => memberRpc<Tracked[]>(s, 'member_tracked_list', {}, d);
export const addTracked = (s: MemberSession, digits: string, mode: TrackMode, picked: readonly string[] = [], d: Deps = defaultDeps()) => memberRpc<TrackAnswer>(s, 'member_track_save', { p_digits: digits, p_mode: mode, p_states: mode === 'pick' ? picked : [] }, d);
export const removeTracked = (s: MemberSession, id: string, d: Deps = defaultDeps()) => memberRpc<{ ok: boolean }>(s, 'member_track_remove', { p_id: id }, d);
export const getNumberDraws = (s: MemberSession, digits: string, d: Deps = defaultDeps()) => memberRpc<NumberDraws>(s, 'member_number_draws', { p_digits: digits }, d);

export const TRACK_COPY = {
  button: 'Track this number', more: 'Track a number', title: 'Track a number', sub: 'You see it here and on Home when it is drawn.',
  list: 'Tracked numbers', none: 'No tracked numbers yet. Add one to see here when it is drawn.', add: 'Track', 
  where: 'Where', addState: 'Add a state', needPick: 'Add a state first.', number: 'Number', saved: 'Tracked.', already: 'Already tracked.', needDigits: 'Enter three digits.', needState: 'Choose your state on Profile first.',
  full: 'Your list is full. Remove one first.', failed: 'Could not save. Try again.', notYet: 'Tracked numbers are not open yet.',
  remove: 'Stop tracking', done: 'Done', close: 'Close', paused: 'Kept, not checked on Free.',
  alerts: 'Your tracked numbers', drawn: 'Drawn', quiet: 'Not drawn since you started tracking it.', quietWeek: 'Not drawn in the last 7 days.',
  type: { straight: 'Straight', box: 'Box' }, since: (d: string) => `Since ${d}`, showAll: (n: number) => `Show all ${n}`, showLess: 'Show fewer', newest: (n: number) => `The newest ${n} are listed.`,
  rule: 'Straight: drawn in the same order. Box: the same digits in any other order. Each draw counts once.',
} as const;

const name = (code: string) => STREAMS.find(s => s.code === code)?.name ?? code;
/** "My state(s)", "All states", or the picked states by name. */
export const trackedPlace = (t: Pick<Tracked, 'mode' | 'picked'>): string => (t.mode === 'pick' ? t.picked.map(name).join(', ') : STATES_COPY.scope[t.mode]);
export interface DrawnAlert { key: string; tracked: string; draw: TrackedDraw; place: string; type: 'straight' | 'box' }
/** Every draw of a tracked number, newest first; one line per draw even when a number is tracked for a state and for every state. */
export function drawnAlerts(list: readonly Tracked[]): DrawnAlert[] {
  const out = new Map<string, DrawnAlert>();
  for (const t of list) if (t.active) for (const [i, d] of t.draws.entries()) {
    const key = `${t.digits}|${d.date}|${d.stream}|${d.session}|${d.digits}|${t.draws.slice(0, i).filter(x => x.date === d.date && x.stream === d.stream && x.session === d.session && x.digits === d.digits).length}`;
    const typed = t.digits; // the member's own number, not an engine row
    if (!out.has(key)) out.set(key, { key, tracked: typed, draw: d, place: name(d.stream), type: matchType(typed, d.digits) ?? 'box' });
  }
  return [...out.values()].sort((a, b) => b.draw.date.localeCompare(a.draw.date) || (a.draw.session === b.draw.session ? a.place.localeCompare(b.place) : a.draw.session === 'evening' ? -1 : 1));
}
