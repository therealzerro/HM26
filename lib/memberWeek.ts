/**
 * CTA-2 item 11: the member's last whole week, Monday to Sunday, shown from the next Monday. Titled "Last week" (Ledger 12/18 11:20 AM). The server counts (member_week()). Counts only, no
 * money. Free gets its own number of plays and nothing about a match, so the covered card cannot hint at one. The email is for when list
 * mail is on; nothing is sent from here.
 */
import { STREAMS } from '@/site/streams';
import { defaultDeps, type Deps, type MemberSession } from './memberAuth';
import { fmtShort, memberRpc } from './memberData';
import { drawOf } from './memberMatch';

export interface WeekDraw { tracked: string; date: string; stream: string; session: 'midday' | 'evening'; digits: string }
export interface MemberWeek { pro: boolean; from: string; to: string; plays: number; state: string | null; straight?: number; any_order?: number; waiting?: number; tracked?: number; draws?: WeekDraw[] }
export const getWeek = (s: MemberSession, d: Deps = defaultDeps()) => memberRpc<MemberWeek>(s, 'member_week', {}, d);

const nameOf = (c: string | null) => STREAMS.find(x => x.code === c)?.name ?? null;
const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
/** LEDGER CHECK (words). */
export const WEEK_COPY = {
  title: 'Last week', range: (w: MemberWeek) => `${fmtShort(w.from)} to ${fmtShort(w.to)}`,
  plays: (w: MemberWeek) => `${n(w.plays, 'play', 'plays')} logged${w.plays > 0 && nameOf(w.state) ? ` in ${nameOf(w.state)}` : ''}`,
  straight: (k: number) => n(k, 'straight match', 'straight matches'), any: (k: number) => n(k, 'any-order match', 'any-order matches'),
  waiting: (k: number) => `${n(k, 'play waits', 'plays wait')} for a result.`,
  tracked: (k: number) => (k === 0 ? 'None of your tracked numbers was drawn.' : `Your tracked numbers were drawn ${k === 1 ? 'once' : `${k} times`}:`),
  draw: (d: WeekDraw) => `${d.tracked}: ${drawOf({ jurisdiction: d.stream, session: d.session })} drew ${d.digits}, ${fmtShort(d.date)}`,
  note: 'Your own log. Only you see this. Past draws do not change future draws.',
  locked: 'Your matches and tracked numbers for the week, every Monday. Counts from your own log.',
} as const;
/** Nothing logged and nothing tracked: no card. Free: only when the member logged plays that week. */
export const weekShows = (w: MemberWeek | null): w is MemberWeek => !!w && (w.plays > 0 || (w.pro && (w.tracked ?? 0) > 0));
