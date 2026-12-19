/**
 * REEL-ORDER-1 (the operator, 12/19 4:17 AM ET; `verify` at place 5 and always made, his word the same morning): the one order the reels are
 * built, stored and listed in. It is the order he posts them. The list is reelOrder.json. The run script, the console page, its time left and
 * the tests all read it: to move a reel, move its line there.
 * `step` is the part of the run that makes it. Two kinds with one step are made together and stored in this order.
 * verify_midday has its own button and is in no morning run.
 */
import { FREE_NEXT_DAY, FREE_TIME, PRO_TIME, type OpenScope } from './openTimes';
import list from './reelOrder.json';
export const REEL_ORDER: readonly { kind: string; step: string }[] = list;
/** The steps of the morning run, in order. */
export const RUN_STEPS: readonly string[] = [...new Set(REEL_ORDER.map(r => r.step))].filter(s => s !== 'verify_midday');
/** The lane a step belongs to: what a run asks for, and what its key may store. */
export const laneOf = (step: string): string => step.replace(/_public$/, '');
/** Where a kind stands. One we do not know comes last. */
export const reelRank = (kind: string): number => { const i = REEL_ORDER.findIndex(r => r.kind === kind); return i < 0 ? REEL_ORDER.length : i; };
/** OPEN-TIMES-1 part 6: when the reel's board opens to the people it is for. Null where no board opens (the match reels, the record). It locks nothing. */
export function opensLine(kind: string): string | null {
  const m = /^(allday|midday|evening)_(free|pro|public)$/.exec(kind); if (!m) return null;
  const scope = m[1] as OpenScope, at = (t: string) => `opens ${t.replace(' ', '\u00a0')}`;
  return m[2] === 'pro' ? at(PRO_TIME) : at(FREE_TIME[scope]) + (FREE_NEXT_DAY[scope] ? ' next\u00a0day' : '');
}
