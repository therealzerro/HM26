/**
 * Draw times the operator types in the console (Ledger 12/18 12:40 and 1:20 AM). Pure rules, no I/O: read by the console (as he types)
 * and by the site build (before it prints). The database function repeats them (2026_12_18_typed_draw_times.sql); a test holds the lists equal.
 * Only the streams whose time could not be read on the lottery's own page are here (NO_TIME in site/drawTimes.ts). Draw names, days and
 * zones come from fixed lists, so no free text of ours reaches a public page.
 * The typed times are shown in a state's draw schedule and nowhere else. Cutoffs are never typed here and never printed.
 */
export const TYPED_STATES: Record<string, { name: string; zone: TypedZone }> = {
  AZ: { name: 'Arizona', zone: 'MT' }, CA: { name: 'California', zone: 'PT' }, CO: { name: 'Colorado', zone: 'MT' }, CT: { name: 'Connecticut', zone: 'ET' }, IL: { name: 'Illinois', zone: 'CT' },
  IA: { name: 'Iowa', zone: 'CT' }, KS: { name: 'Kansas', zone: 'CT' }, LA: { name: 'Louisiana', zone: 'CT' }, MO: { name: 'Missouri', zone: 'CT' }, NE: { name: 'Nebraska', zone: 'CT' }, NY: { name: 'New York', zone: 'ET' },
  NC: { name: 'North Carolina', zone: 'ET' }, OK: { name: 'Oklahoma', zone: 'CT' }, ON: { name: 'Ontario', zone: 'ET' }, QC: { name: 'Quebec', zone: 'ET' }, TN: { name: 'Tennessee', zone: 'CT' },
  WV: { name: 'West Virginia', zone: 'ET' }, 'W.Canada': { name: 'Western Canada', zone: 'MT' },
};
export const TYPED_ZONES = ['ET', 'CT', 'MT', 'PT'] as const;
export type TypedZone = typeof TYPED_ZONES[number];
export const TYPED_NAMES = ['Morning', 'Midday', 'Day', 'Daytime', 'Evening', 'Night', 'Daily draw'] as const;
export const TYPED_DAYS = ['daily', 'Monday to Saturday', 'Monday to Friday', 'Sunday'] as const;
export const TYPED_MAX = 5;

/** `at` is 24-hour, HH:MM, in the state's own zone. */
export interface TypedDraw { name: string; at: string; days: string }
export interface TypedTimes { stream: string; zone: string; draws: TypedDraw[]; /** the day he typed them, YYYY-MM-DD Eastern */ typed_on: string }

/** "15:00" as a lottery writes it: "3:00 p.m." */
export const clock12 = (at: string): string => { const [h, m] = at.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a.m.' : 'p.m.'}`; };

/** A refusal in plain words, or null when the times are fine. An empty list is fine: it takes the state's times away. */
export function typedRefusal(t: Pick<TypedTimes, 'stream' | 'zone' | 'draws'>): string | null {
  if (!Object.hasOwn(TYPED_STATES, t.stream)) return 'That state is not typed here: its times were read on the lottery\'s own page.';
  if (!(TYPED_ZONES as readonly string[]).includes(t.zone)) return 'Choose the time zone.';
  if (t.draws.length > TYPED_MAX) return `At most ${TYPED_MAX} draws.`;
  const seen = new Set<string>();
  for (const d of t.draws) {
    if (!(TYPED_NAMES as readonly string[]).includes(d.name)) return 'Choose the name of each draw.';
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.at)) return 'Enter the time of each draw.';
    if (!(TYPED_DAYS as readonly string[]).includes(d.days)) return 'Choose the days of each draw.';
    if (seen.has(`${d.name}|${d.days}`)) return 'Two draws have the same name and the same days.';
    seen.add(`${d.name}|${d.days}`);
  }
  return null;
}
