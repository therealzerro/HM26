import { laneOf, REEL_ORDER, RUN_STEPS } from '../constants/reelOrder';
/**
 * About how long a reel run still needs (the operator, 12/18 10:05 PM). Pure. Minutes per reel are the middle of eight days of real runs
 * (12/11 to 12/18, the times the reels were stored). Once a whole run has finished, its own length scales them, so the guess learns the machine.
 */
const STEP_MINUTES: Readonly<Record<string, number>> = { verify: 10, verify_public: 6, allday: 11, allday_public: 5, midday: 10, evening: 9, record: 3 };
/** In the run's own order (REEL-ORDER-1). A step that makes two reels is over when its last one is stored. */
export const REEL_MINUTES: readonly (readonly [lane: string, kind: string, minutes: number])[] = RUN_STEPS.map(s => [laneOf(s), REEL_ORDER.filter(r => r.step === s).at(-1)!.kind, STEP_MINUTES[s]]);
/** Before the first reel: the machine starts, installs, checks the day and makes the two brief images. */
export const SETUP_MINUTES = 10;
const WHOLE = SETUP_MINUTES + REEL_MINUTES.reduce((n, r) => n + r[2], 0);
const scale = (last: number | null) => Math.min(3, Math.max(0.5, (last ?? WHOLE) / WHOLE));

/** The whole run, for the question before it starts. */
export function runMinutes(lanes: readonly string[], lastWhole: number | null): number {
  return Math.max(1, Math.round(scale(lastWhole) * (SETUP_MINUTES + REEL_MINUTES.filter(r => lanes.includes(r[0])).reduce((n, r) => n + r[2], 0))));
}
/** REEL-MIDDAY-1: fewer good runs than this and no time is said. */
export const MIDDAY_RUNS_NEEDED = 3;
/** The same-day run makes one reel, so its time left is its usual length less the time gone. */
export function middayLeft(pressedAt: string, usual: number, now: number): { minutes: number; share: number; over: boolean } {
  const gone = Math.max(0, (now - Date.parse(pressedAt)) / 60000), over = gone > usual * 1.5 + 2, left = Math.max(1, usual - gone);
  return { minutes: Math.ceil(left), share: Math.min(0.99, gone / (gone + left)), over };
}
export interface RunNow { pressed_at: string; lanes: readonly string[]; made: readonly { kind: string; at: string }[] }
export interface RunLeft { minutes: number; share: number; over: boolean; made: number; of: number }
/** What is left: every reel not made yet, less the time already spent on the one being made. A reel that comes after another was made means the earlier one is over, made or skipped. */
export function runLeft(run: RunNow, lastWhole: number | null, now: number): RunLeft {
  const k = scale(lastWhole), steps = [{ kind: '', min: SETUP_MINUTES * k }, ...REEL_MINUTES.filter(r => run.lanes.includes(r[0])).map(r => ({ kind: r[1], min: r[2] * k }))];
  const start = Date.parse(run.pressed_at); let at = 0, since = start;
  for (const m of run.made) { const i = steps.findIndex(s => s.kind === m.kind); if (i + 1 > at && i > 0) { at = i + 1; since = Date.parse(m.at); } }
  const spent = (now - since) / 60000, here = steps[at]?.min ?? 1;
  const over = spent > here * 1.5 + 2;                                                    // this step is well past its usual time
  const left = Math.max(1, Math.max(here - spent, 1) + steps.slice(at + 1).reduce((n, s) => n + s.min, 0));
  const gone = Math.max(0, (now - start) / 60000);
  return { minutes: Math.ceil(left), share: Math.min(0.99, gone / (gone + left)), over, made: new Set(run.made.map(m => m.kind)).size, of: run.lanes.reduce((n, l) => n + (({ verify: 2, allday: 3, midday: 2, evening: 2, record: 1 } as Record<string, number>)[l] ?? 0), 0) };
}
