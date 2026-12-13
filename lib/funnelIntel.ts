/**
 * funnelIntel — the data layer behind Admin → Funnel Intelligence
 * (ENH-FUNNEL-06, 2026-12-12).
 *
 * Pure functions over the four imported Meta series (Page daily, free group
 * daily, Pro group daily, earnings daily) and the Pro roster. Nothing here
 * fetches; the screen hands rows in. Every figure is a count or a sum of what
 * Meta exported — no modelling, no projection. Where a figure rests on an
 * assumption (list prices vs Meta's net) the caller labels it.
 *
 * Admin-only. None of this feeds the engine.
 */
import { priceOn, priceSchedule, renewalDateInMonth, type PricedSubscriber } from '@/lib/proPricing';

const DAY_MS = 86400000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
export const shiftDay = (day: string, n: number) => iso(new Date(new Date(day + 'T00:00:00Z').getTime() + n * DAY_MS));
const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

// ── Unified daily series ─────────────────────────────────────────────────────

export interface DayPoint {
  day: string;
  views: number | null;        // Page: media views
  viewers: number | null;      // Page: unique viewers that day
  visits: number | null;       // Page: profile visits
  follows: number | null;      // Page: new follows
  interactions: number | null; // Page: content interactions
  freeMembers: number | null;  // free group: total members
  freeJoins: number | null;    // free group: approved requests / joined
  freePending: number | null;
  freeActive: number | null;   // free group: members who viewed
  proMembers: number | null;   // Pro group: total members
  proActive: number | null;
  proComments: number | null;
  subsUsd: number | null;      // Meta payout: subscriptions (net)
  totalUsd: number | null;     // Meta payout: all tools (net)
}

export type MetricKey = Exclude<keyof DayPoint, 'day'>;
/** flow = add the days up; level = a standing count, read the last day; money = flow in dollars. */
export type MetricKind = 'flow' | 'level' | 'money';
export interface MetricDef { key: MetricKey; label: string; kind: MetricKind; source: SourceKey; group: string }
export type SourceKey = 'page' | 'free' | 'pro' | 'earnings';

export const METRICS: MetricDef[] = [
  { key: 'views', label: 'Page views', kind: 'flow', source: 'page', group: 'Page' },
  { key: 'viewers', label: 'Viewers (daily unique)', kind: 'flow', source: 'page', group: 'Page' },
  { key: 'visits', label: 'Page visits', kind: 'flow', source: 'page', group: 'Page' },
  { key: 'follows', label: 'New follows', kind: 'flow', source: 'page', group: 'Page' },
  { key: 'interactions', label: 'Content interactions', kind: 'flow', source: 'page', group: 'Page' },
  { key: 'freeMembers', label: 'Free group members', kind: 'level', source: 'free', group: 'Free group' },
  { key: 'freeJoins', label: 'Free group joins', kind: 'flow', source: 'free', group: 'Free group' },
  { key: 'freePending', label: 'Free group pending requests', kind: 'level', source: 'free', group: 'Free group' },
  { key: 'freeActive', label: 'Free group members who viewed', kind: 'flow', source: 'free', group: 'Free group' },
  { key: 'proMembers', label: 'Pro group members', kind: 'level', source: 'pro', group: 'Pro group' },
  { key: 'proActive', label: 'Pro group active members', kind: 'flow', source: 'pro', group: 'Pro group' },
  { key: 'proComments', label: 'Pro group comments', kind: 'flow', source: 'pro', group: 'Pro group' },
  { key: 'subsUsd', label: 'Subscription payouts (net)', kind: 'money', source: 'earnings', group: 'Revenue' },
  { key: 'totalUsd', label: 'All payouts (net)', kind: 'money', source: 'earnings', group: 'Revenue' },
];
export const metricDef = (k: MetricKey): MetricDef => METRICS.find(m => m.key === k) as MetricDef;

export interface SeriesInput {
  page: { day: string; media_views?: unknown; viewers_unique?: unknown; page_visits?: unknown; follows_new?: unknown; content_interactions?: unknown }[];
  free: GroupRowLike[];
  pro: GroupRowLike[];
  earn: { earn_date: string; subscriptions_usd?: unknown; total_usd?: unknown }[];
}
interface GroupRowLike { day: string; total_members?: unknown; pending_members?: unknown; approved_requests?: unknown; joined?: unknown; active_members?: unknown; comments?: unknown }

const blank = (day: string): DayPoint => ({
  day, views: null, viewers: null, visits: null, follows: null, interactions: null,
  freeMembers: null, freeJoins: null, freePending: null, freeActive: null,
  proMembers: null, proActive: null, proComments: null, subsUsd: null, totalUsd: null,
});

/** One row per calendar day that any source has, oldest first. Missing stays null (never 0). */
export function buildDailySeries(input: SeriesInput): DayPoint[] {
  const m = new Map<string, DayPoint>();
  const at = (day: string) => { let p = m.get(day); if (!p) { p = blank(day); m.set(day, p); } return p; };
  for (const r of input.page) {
    const p = at(r.day);
    p.views = num(r.media_views); p.viewers = num(r.viewers_unique); p.visits = num(r.page_visits);
    p.follows = num(r.follows_new); p.interactions = num(r.content_interactions);
  }
  for (const r of input.free) {
    const p = at(r.day);
    p.freeMembers = num(r.total_members); p.freePending = num(r.pending_members);
    p.freeJoins = num(r.joined) ?? num(r.approved_requests); p.freeActive = num(r.active_members);
  }
  for (const r of input.pro) {
    const p = at(r.day);
    p.proMembers = num(r.total_members); p.proActive = num(r.active_members); p.proComments = num(r.comments);
  }
  for (const r of input.earn) {
    const p = at(r.earn_date);
    p.subsUsd = num(r.subscriptions_usd); p.totalUsd = num(r.total_usd);
  }
  return [...m.values()].sort((a, b) => (a.day < b.day ? -1 : 1));
}

// ── Ranges and comparisons ───────────────────────────────────────────────────

export const RANGE_OPTIONS = [7, 14, 30, 60, 90] as const;
export type RangeDays = typeof RANGE_OPTIONS[number];

/** Last day any row has a value for the metric (sources end on different days). */
export function lastDayWith(series: DayPoint[], key: MetricKey): string | null {
  for (let i = series.length - 1; i >= 0; i--) if (series[i][key] !== null) return series[i].day;
  return null;
}

/** Rows with `from < day <= to`. */
export const between = (series: DayPoint[], from: string, to: string) => series.filter(p => p.day > from && p.day <= to);

function reduceMetric(rows: DayPoint[], key: MetricKey, kind: MetricKind): { value: number | null; days: number } {
  const have = rows.filter(r => r[key] !== null);
  if (!have.length) return { value: null, days: 0 };
  if (kind === 'level') return { value: have[have.length - 1][key] as number, days: have.length };
  return { value: have.reduce((a, r) => a + (r[key] as number), 0), days: have.length };
}

export interface MetricSummary {
  key: MetricKey;
  /** The window ends on the metric's own last day, not on today. */
  end: string | null;
  value: number | null;
  /** Same-length window immediately before. */
  prev: number | null;
  delta: number | null;
  deltaPct: number | null;
  /** Days in the window that carry a value (a short count means a thin window). */
  days: number;
  prevDays: number;
  /** Daily values across the window, oldest first, for the sparkline. */
  spark: number[];
}

export function summarize(series: DayPoint[], key: MetricKey, range: number): MetricSummary {
  const def = metricDef(key);
  const end = lastDayWith(series, key);
  if (!end) return { key, end: null, value: null, prev: null, delta: null, deltaPct: null, days: 0, prevDays: 0, spark: [] };
  const cur = between(series, shiftDay(end, -range), end);
  const before = between(series, shiftDay(end, -2 * range), shiftDay(end, -range));
  const a = reduceMetric(cur, key, def.kind);
  const b = reduceMetric(before, key, def.kind);
  const delta = a.value !== null && b.value !== null ? a.value - b.value : null;
  const deltaPct = delta !== null && b.value ? delta / Math.abs(b.value) : null;
  return {
    key, end, value: a.value, prev: b.value, delta, deltaPct, days: a.days, prevDays: b.days,
    spark: cur.filter(r => r[key] !== null).map(r => r[key] as number),
  };
}

// ── Rollups for the trend view ───────────────────────────────────────────────

export type Grain = 'day' | 'week' | 'month';
export interface Bucket { label: string; from: string; to: string; value: number | null; days: number }

/** ISO week start (Monday) of a day. */
export function weekStart(day: string): string {
  const d = new Date(day + 'T00:00:00Z');
  const dow = (d.getUTCDay() + 6) % 7;
  return shiftDay(day, -dow);
}

export function rollup(series: DayPoint[], key: MetricKey, range: number, grain: Grain): Bucket[] {
  const def = metricDef(key);
  const end = lastDayWith(series, key);
  if (!end) return [];
  const rows = between(series, shiftDay(end, -range), end).filter(r => r[key] !== null);
  const groups = new Map<string, DayPoint[]>();
  for (const r of rows) {
    const k = grain === 'day' ? r.day : grain === 'week' ? weekStart(r.day) : r.day.slice(0, 7);
    const g = groups.get(k); if (g) g.push(r); else groups.set(k, [r]);
  }
  return [...groups.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, g]) => {
    const red = reduceMetric(g, key, def.kind);
    return {
      label: grain === 'day' ? k.slice(5) : grain === 'week' ? `wk ${k.slice(5)}` : k,
      from: g[0].day, to: g[g.length - 1].day, value: red.value, days: red.days,
    };
  });
}

// ── The funnel itself ────────────────────────────────────────────────────────

export interface Stage { key: string; label: string; value: number | null; /** value ÷ the stage above. */ stepRate: number | null; note?: string }
export interface FunnelView { from: string; to: string; stages: Stage[] }

/**
 * Views → viewers → page visits → free-group joins → new Pro members, over one
 * window ending on the last day the PAGE series has. New Pro comes from the
 * roster's subscribe dates. "Viewers" is the sum of daily unique viewers, so a
 * person who watched on three days counts three times.
 */
export function funnelStages(series: DayPoint[], subs: { date_subscribed: string }[], range: number): FunnelView | null {
  const end = lastDayWith(series, 'views') ?? lastDayWith(series, 'freeJoins');
  if (!end) return null;
  const from = shiftDay(end, -range);
  const rows = between(series, from, end);
  const sum = (k: MetricKey) => reduceMetric(rows, k, 'flow').value;
  const newPro = subs.filter(s => s.date_subscribed > from && s.date_subscribed <= end).length;
  const raw: Array<[string, string, number | null, string?]> = [
    ['views', 'Page views', sum('views')],
    ['viewers', 'Viewers', sum('viewers'), 'daily uniques added up'],
    ['visits', 'Page visits', sum('visits')],
    ['freeJoins', 'Free group joins', sum('freeJoins')],
    ['newPro', 'New Pro members', newPro, 'roster subscribe dates'],
  ];
  const stages: Stage[] = raw.map(([key, label, value, note], i) => {
    const above = i > 0 ? raw[i - 1][2] : null;
    return { key, label, value, stepRate: value !== null && above ? value / above : null, note };
  });
  return { from: shiftDay(from, 1), to: end, stages };
}

// ── Subscribers: cohorts ─────────────────────────────────────────────────────

export interface Cohort { month: string; joined: number; active: number; churned: number; retained: number }

/** By subscribe month, newest first: how many joined and how many of them are still active on the roster. */
export function cohorts(subs: { date_subscribed: string; status: string }[]): Cohort[] {
  const m = new Map<string, Cohort>();
  for (const s of subs) {
    const k = s.date_subscribed.slice(0, 7);
    const c = m.get(k) ?? { month: k, joined: 0, active: 0, churned: 0, retained: 0 };
    c.joined++;
    if (s.status === 'active') c.active++; else if (s.status === 'churned') c.churned++;
    m.set(k, c);
  }
  return [...m.values()].map(c => ({ ...c, retained: c.joined ? c.active / c.joined : 0 })).sort((a, b) => (a.month < b.month ? 1 : -1));
}

// ── Revenue: billing days against Meta's payouts ─────────────────────────────

export interface LedgerDay {
  day: string;
  /** Active roster members whose billing day this is. */
  billings: number;
  /** Their list prices that day, added up. */
  listGross: number;
  /** Of those, how many are expected to be on the current price that day. */
  onNewPrice: number;
  /** Meta's subscription payout posted that day; null = not imported yet. */
  metaNet: number | null;
}

/**
 * One row per day in [from, to]: who on the active roster bills that day at
 * what list price, next to what Meta paid. Meta posts a day or so around the
 * billing date, so read several days together. Members Meta counts but the
 * roster does not name are not in `billings`.
 */
export function renewalLedger(
  subs: (PricedSubscriber & { date_subscribed: string })[],
  earn: { earn_date: string; subscriptions_usd?: unknown }[],
  from: string,
  to: string,
): LedgerDay[] {
  const paid = new Map(earn.map(e => [e.earn_date, num(e.subscriptions_usd)]));
  const out: LedgerDay[] = [];
  for (let day = from; day <= to; day = shiftDay(day, 1)) {
    const y = Number(day.slice(0, 4)), mo = Number(day.slice(5, 7));
    let billings = 0, listGross = 0, onNew = 0;
    for (const s of subs) {
      if (s.status !== 'active' || s.date_subscribed > day) continue;
      const bill = s.date_subscribed.slice(0, 7) === day.slice(0, 7) ? s.date_subscribed : renewalDateInMonth(s.date_subscribed, y, mo);
      if (bill !== day) continue;
      const p = priceOn(s, day);
      billings++; listGross += p;
      const sch = priceSchedule(s);
      if (sch.prior === null || day >= sch.effective) onNew++;
    }
    out.push({ day, billings, listGross: Math.round(listGross * 100) / 100, onNewPrice: onNew, metaNet: paid.has(day) ? (paid.get(day) ?? null) : null });
  }
  return out;
}

// ── Data freshness ───────────────────────────────────────────────────────────

export interface SourceFreshness { source: SourceKey; label: string; where: string; last: string | null; first: string | null; days: number; ageDays: number | null; state: 'fresh' | 'aging' | 'stale' | 'empty' }

const SOURCE_META: Record<SourceKey, { label: string; where: string; probe: MetricKey }> = {
  page: { label: 'Page insights', where: 'Sub Import → 📊 Page', probe: 'views' },
  free: { label: 'Free group insights', where: 'Sub Import → 🔥 Insights', probe: 'freeJoins' },
  pro: { label: 'Pro group insights', where: 'Sub Import → 🔥 Insights', probe: 'proMembers' },
  earnings: { label: 'Meta earnings', where: 'Sub Import → 💵 Earnings', probe: 'subsUsd' },
};

/** Per source: first and last day held, days held, and how old the last day is against `today`. */
export function freshness(series: DayPoint[], today: string): SourceFreshness[] {
  return (Object.keys(SOURCE_META) as SourceKey[]).map((source) => {
    const { label, where, probe } = SOURCE_META[source];
    const have = series.filter(p => p[probe] !== null);
    const last = have.length ? have[have.length - 1].day : null;
    const ageDays = last ? Math.round((new Date(today + 'T00:00:00Z').getTime() - new Date(last + 'T00:00:00Z').getTime()) / DAY_MS) : null;
    const state = ageDays === null ? 'empty' : ageDays <= 3 ? 'fresh' : ageDays <= 8 ? 'aging' : 'stale';
    return { source, label, where, last, first: have.length ? have[0].day : null, days: have.length, ageDays, state };
  });
}

// ── Export ───────────────────────────────────────────────────────────────────

/** The unified series as CSV (no member data in it — counts and dollars only). */
export function seriesToCsv(series: DayPoint[]): string {
  const keys = METRICS.map(m => m.key);
  const head = ['day', ...keys].join(',');
  const lines = series.map(p => [p.day, ...keys.map(k => (p[k] === null ? '' : String(p[k])))].join(','));
  return [head, ...lines].join('\n') + '\n';
}

// ── Formatting shared by the panels ──────────────────────────────────────────

export function formatMetric(value: number | null, kind: MetricKind, full = false): string {
  if (value === null) return '—';
  if (kind === 'money') return `$${value.toFixed(2)}`;
  if (full) return Math.round(value).toLocaleString('en-US');
  const a = Math.abs(value);
  if (a >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (a >= 10_000) return `${(value / 1000).toFixed(1)}K`;
  return Math.round(value).toLocaleString('en-US');
}

export function formatDelta(s: MetricSummary, kind: MetricKind): string {
  if (s.delta === null) return 'no earlier period to compare';
  const sign = s.delta > 0 ? '+' : s.delta < 0 ? '−' : '±';
  const abs = formatMetric(Math.abs(s.delta), kind);
  const pct = s.deltaPct === null ? '' : ` (${sign}${Math.abs(s.deltaPct * 100).toFixed(0)}%)`;
  return `${sign}${abs}${pct} vs prior`;
}
