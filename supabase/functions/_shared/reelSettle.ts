/**
 * REEL-MIDDAY-1 item 3 (the operator's first run, 12/19 3:19 AM ET: the machine was refused at the gate, could report nothing, and its row held the
 * button for 100 minutes). Pure: what to do with an open run, from its row and GitHub's own list of runs started since the press.
 * The lock stays safe: a run is let go only when GitHub shows no machine for it, or every one has ended. A machine still waiting is cancelled
 * first, and the run is closed at the next look. GitHub not read = nothing is closed.
 */
export interface OpenRun { pressed_at: string; began_at: string | null }
export interface Machine { id: number; status: string; created_at: string }
export type Settle = { do: 'keep' } | { do: 'cancel'; ids: number[] } | { do: 'close'; stage: 'key' | 'begin' | 'lost'; unbegun: boolean };
export const BEGIN_MINUTES = 5;
export function settle(run: OpenRun, machines: Machine[] | null, now: number, keyOk: boolean): Settle {
  const pressed = Date.parse(run.pressed_at), age = (now - pressed) / 60_000;
  if (!machines || age < 1) return { do: 'keep' };
  const mine = machines.filter(m => Date.parse(m.created_at) >= pressed - 10_000), live = mine.filter(m => m.status !== 'completed');
  const unbegun = !run.began_at, stage = unbegun ? (keyOk ? 'begin' : 'key') : 'lost';
  if (mine.length && !live.length) return { do: 'close', stage, unbegun };
  if (!unbegun || age < BEGIN_MINUTES) return { do: 'keep' };
  return live.length ? { do: 'cancel', ids: live.map(m => m.id) } : { do: 'close', stage, unbegun };
}
