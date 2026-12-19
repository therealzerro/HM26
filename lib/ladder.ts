/**
 * CTA-2 item 3: the Pro sheet opens at the moment a Free member reaches for a tool, and its top line says what they reached for with
 * their OWN counts (member_ladder_facts). Never after a miss or a near miss, never on a timer: only a tap opens it, and no line here
 * knows a grade. Where a count is not known the line leaves it out; nothing is made up.
 */
import { LADDER } from '@/constants/ladder';
import { STREAMS } from '@/site/streams';
import { defaultDeps, type Deps, type MemberSession } from './memberAuth';
import { memberRpc } from './memberData';

/** The triggers, each counted under its own origin (lib/memberCount.ts). The covered boards keep the origin `board`. */
export const REACHES = ['log', 'track', 'track_state', 'search_days', 'search_state', 'states'] as const;
export type Reach = typeof REACHES[number];
export interface LadderFacts { plays_week: number; week_state: string | null; week_state_n: number | null; plays_kept: number; tracked: number; home: string | null }
export interface ReachTop { line: string; button: string }

export const getLadderFacts = (s: MemberSession, d: Deps = defaultDeps()) => memberRpc<LadderFacts | null>(s, 'member_ladder_facts', {}, d);

const nameOf = (code: string | null | undefined) => STREAMS.find(s => s.code === code)?.name ?? null;
const plays = (n: number) => `${n} ${n === 1 ? 'play' : 'plays'}`;

export const REACH_BUTTON: Record<Reach, string> = {
  log: 'Keep my log going', track: 'Track this number too', track_state: 'Track this number too', search_days: 'Search the full history', search_state: 'Search every state', states: 'Keep more states',
};
export function reachTop(r: Reach, f: LadderFacts | null): ReachTop {
  const home = nameOf(f?.home), week = f && f.plays_week > 0 && nameOf(f.week_state) ? f : null;
  const line = r === 'log'
    ? (week ? `You logged ${plays(week.plays_week)}${week.week_state_n === week.plays_week ? ` in ${nameOf(week.week_state)}` : ''} this week. Keep your log going.`
      : f && f.plays_kept > 0 ? `${plays(f.plays_kept)} older than ${LADDER.logDays} days ${f.plays_kept === 1 ? 'is' : 'are'} kept on your log. Pro opens ${f.plays_kept === 1 ? 'it' : 'them'}.`
      : `Free shows the last ${LADDER.logDays} days of your log. Pro keeps all of it open.`)
    : r === 'track'
    ? `You track ${LADDER.trackedFree} numbers. Pro tracks up to ${LADDER.trackedPro}, in every state.`
    : r === 'track_state'
    ? `${f && f.tracked > 0 ? `You track ${f.tracked} ${f.tracked === 1 ? 'number' : 'numbers'}. ` : ''}Pro tracks a number in any state, or in every state at once.`
    : r === 'search_days'
    ? `You have the last ${LADDER.searchDays} days. Pro opens the full history, every state.`
    : r === 'states'
    ? `Free keeps ${LADDER.statesFree} states. Pro keeps ${LADDER.statesPro}.`
    : `${home ? `Your search covers ${home}, the last ${LADDER.searchDays} days. ` : ''}Pro searches every state and the full history.`;
  return { line, button: REACH_BUTTON[r] };
}
