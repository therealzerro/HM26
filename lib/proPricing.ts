/**
 * proPricing — MKT-99 (Ledger ruling 3 on MKT-95, 2026-12-13).
 *
 * One rule for what each Pro subscriber pays on a given day:
 *   - subscribed on or after the price change (PRO_PRICE_CHANGE_DATE) → the
 *     new price from day one;
 *   - subscribed before it → their old price until their first renewal day
 *     AFTER the change date, the new price from that renewal on.
 * Meta bills monthly on the subscribe day-of-month (clamped to month end).
 *
 * The roster stores each member's price in `monthly_price_usd`. Two optional
 * columns make the schedule explicit (migration 2026_12_13_pro_subscriber_
 * price_schedule.sql): `price_effective_date` and `prior_price_usd`. When they
 * are present they WIN; when they are absent (migration not applied yet) the
 * schedule is derived from `date_subscribed` and `monthly_price_usd` is read
 * as the member's price before the change. Either way the answer is the same.
 *
 * GROSS figures here are list prices. NET revenue is never computed from a
 * per-renewal constant — it is Meta's imported earnings (fb_earnings_daily).
 */
import { PRO_PRICE_CHANGE_DATE, PRO_PRICE_USD } from '@/constants/proOffer';

export interface PricedSubscriber {
  status: string;
  date_subscribed: string; // YYYY-MM-DD
  monthly_price_usd: number | string | null;
  price_effective_date?: string | null;
  prior_price_usd?: number | string | null;
}

export interface PriceSchedule {
  /** Price before `effective`; null when the member never paid another price. */
  prior: number | null;
  /** Price from `effective` on. */
  price: number;
  /** First day `price` applies (YYYY-MM-DD). */
  effective: string;
  /** 'stored' = read from the schedule columns; 'derived' = computed from the rule. */
  source: 'stored' | 'derived';
}

const num = (v: number | string | null | undefined): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate(); // m is 1-based
}

/** The billing date in `year`-`month` (1-based) for a member who subscribed on `dateSubscribed`. */
export function renewalDateInMonth(dateSubscribed: string, year: number, month: number): string {
  const dom = Number(dateSubscribed.slice(8, 10));
  const d = Math.min(dom, daysInMonth(year, month));
  return `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** First billing date strictly after `after` (and after the subscribe date itself). */
export function firstRenewalAfter(dateSubscribed: string, after: string): string {
  const floor = after > dateSubscribed ? after : dateSubscribed;
  let y = Number(floor.slice(0, 4));
  let m = Number(floor.slice(5, 7));
  for (let i = 0; i < 14; i++) {
    const r = renewalDateInMonth(dateSubscribed, y, m);
    if (r > floor) return r;
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return floor; // unreachable
}

export function priceSchedule(s: PricedSubscriber): PriceSchedule {
  const stored = s.price_effective_date ?? null;
  if (stored) {
    return { prior: num(s.prior_price_usd), price: num(s.monthly_price_usd) ?? PRO_PRICE_USD, effective: stored, source: 'stored' };
  }
  if (s.date_subscribed >= PRO_PRICE_CHANGE_DATE) {
    return { prior: null, price: PRO_PRICE_USD, effective: s.date_subscribed, source: 'derived' };
  }
  return {
    prior: num(s.monthly_price_usd),
    price: PRO_PRICE_USD,
    effective: firstRenewalAfter(s.date_subscribed, PRO_PRICE_CHANGE_DATE),
    source: 'derived',
  };
}

/** What the member's subscription costs on `day`. */
export function priceOn(s: PricedSubscriber, day: string): number {
  const sch = priceSchedule(s);
  return day >= sch.effective || sch.prior === null ? sch.price : sch.prior;
}

export interface GrossSummary {
  active: number;
  /** Sum of each active member's price on `day`. */
  grossToday: number;
  /** Sum once every active member is on the current price. */
  grossAtFullSwitch: number;
  onNewPrice: number;
  onOldPrice: number;
  /** Day the last active member moves to the current price; null when all have. */
  lastSwitchDate: string | null;
  /** True while some active members have not reached their switch date yet. */
  mixed: boolean;
}

export function grossSummary(rows: PricedSubscriber[], day: string): GrossSummary {
  const active = rows.filter(r => r.status === 'active');
  let grossToday = 0, grossAtFullSwitch = 0, onNew = 0, onOld = 0;
  let last: string | null = null;
  for (const r of active) {
    const sch = priceSchedule(r);
    grossToday += priceOn(r, day);
    grossAtFullSwitch += sch.price;
    if (day >= sch.effective || sch.prior === null) onNew++;
    else { onOld++; if (!last || sch.effective > last) last = sch.effective; }
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return { active: active.length, grossToday: r2(grossToday), grossAtFullSwitch: r2(grossAtFullSwitch), onNewPrice: onNew, onOldPrice: onOld, lastSwitchDate: last, mixed: onOld > 0 };
}

/**
 * List-price billings expected in a calendar month (YYYY-MM) from the CURRENT
 * active roster: one renewal per member on their billing date, at the price in
 * force that day. A member who joined inside the month is billed on the join
 * day instead. Members who joined after the month are not counted.
 */
export function expectedGrossForMonth(rows: PricedSubscriber[], month: string): { gross: number; renewals: number } {
  const y = Number(month.slice(0, 4)), m = Number(month.slice(5, 7));
  let gross = 0, renewals = 0;
  for (const r of rows) {
    if (r.status !== 'active') continue;
    const joinMonth = r.date_subscribed.slice(0, 7);
    if (joinMonth > month) continue;
    const billed = joinMonth === month ? r.date_subscribed : renewalDateInMonth(r.date_subscribed, y, m);
    gross += priceOn(r, billed);
    renewals++;
  }
  return { gross: Math.round(gross * 100) / 100, renewals };
}
