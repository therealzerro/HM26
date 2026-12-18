/** CONSOLE-3 part D, way 3: the steps from sign-up to Pro, out of the by-day counts Today already reads. Pure: tested. */
import type { TodayMore } from './types';

export type StepKey = 'made' | 'came' | 'week' | 'pro';
/** Each step with its share of the step it comes from. Pro is out of those who signed in: the free week is not on the way to it for everyone. */
export function visitSteps(days: TodayMore['counts']): { key: StepKey; n: number; share: string }[] {
  const sum = (k: StepKey) => days.reduce((n, d) => n + d[k], 0);
  const of: Record<StepKey, StepKey | null> = { made: null, came: 'made', week: 'came', pro: 'came' };
  return (Object.keys(of) as StepKey[]).map(key => { const from = of[key], base = from ? sum(from) : 0, n = sum(key); return { key, n, share: from && base ? `${Math.round((100 * n) / base)}%` : '' }; });
}
