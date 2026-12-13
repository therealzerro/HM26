import { buildDailySeries, cohorts, freshness, funnelStages, renewalLedger, rollup, seriesToCsv, summarize, weekStart, formatDelta } from '@/lib/funnelIntel';
import { grossWithHeadcount } from '@/lib/proPricing';
import { PRO_PRICE_USD } from '@/constants/proOffer';

// Synthetic fixtures only.
const page = Array.from({ length: 20 }, (_, i) => ({ day: `2026-11-${String(i + 1).padStart(2, '0')}`, media_views: 100 + i, viewers_unique: 50, page_visits: 10, follows_new: 1, content_interactions: 5 }));
const free = page.map((p, i) => ({ day: p.day, total_members: 700 + i, pending_members: 2, approved_requests: 2, joined: null, active_members: 40, comments: 0 }));
const pro = page.slice(0, 18).map((p, i) => ({ day: p.day, total_members: 40 + (i > 9 ? 1 : 0), active_members: 5, comments: 1 }));
const earn = page.map(p => ({ earn_date: p.day, subscriptions_usd: '2.00', total_usd: '2.10' }));
const series = buildDailySeries({ page, free, pro, earn });

describe('funnelIntel', () => {
  it('merges every source by day and keeps missing values null', () => {
    expect(series).toHaveLength(20);
    expect(series[0]).toMatchObject({ day: '2026-11-01', views: 100, freeMembers: 700, freeJoins: 2, proMembers: 40, subsUsd: 2 });
    expect(series[19].proMembers).toBeNull();
  });
  it('sums a flow over the window and compares with the window before', () => {
    const s = summarize(series, 'views', 7);
    expect(s.end).toBe('2026-11-20');
    expect(s.value).toBe(113 + 114 + 115 + 116 + 117 + 118 + 119);
    expect(s.prev).toBe(106 + 107 + 108 + 109 + 110 + 111 + 112);
    expect(s.delta).toBe(49);
    expect(s.days).toBe(7);
    expect(formatDelta(s, 'flow')).toBe('+49 (+6%) vs prior');
  });
  it('reads a level at its own last day, not the series end', () => {
    const s = summarize(series, 'proMembers', 7);
    expect(s.end).toBe('2026-11-18');
    expect(s.value).toBe(41);
    expect(s.prev).toBe(41);
  });
  it('rolls up by week (Monday start) and month', () => {
    expect(weekStart('2026-11-04')).toBe('2026-11-02');
    const w = rollup(series, 'freeJoins', 14, 'week');
    expect(w.reduce((a, b) => a + (b.value ?? 0), 0)).toBe(28);
    expect(rollup(series, 'subsUsd', 14, 'month')).toHaveLength(1);
  });
  it('builds the funnel with step rates and roster-dated new Pro', () => {
    const f = funnelStages(series, [{ date_subscribed: '2026-11-15' }, { date_subscribed: '2026-10-01' }], 10);
    expect(f?.to).toBe('2026-11-20');
    expect(f?.stages.map(s => s.key)).toEqual(['views', 'viewers', 'visits', 'freeJoins', 'newPro']);
    expect(f?.stages[2].value).toBe(100);
    expect(f?.stages[3].stepRate).toBeCloseTo(0.2);
    expect(f?.stages[4].value).toBe(1);
  });
  it('groups the roster by subscribe month', () => {
    const c = cohorts([{ date_subscribed: '2026-08-02', status: 'active' }, { date_subscribed: '2026-08-09', status: 'churned' }, { date_subscribed: '2026-09-01', status: 'active' }]);
    expect(c[0]).toMatchObject({ month: '2026-09', joined: 1, active: 1, retained: 1 });
    expect(c[1]).toMatchObject({ month: '2026-08', joined: 2, active: 1, churned: 1, retained: 0.5 });
  });
  it('lines billing days up against payouts, with the expected price', () => {
    const subs = [
      { status: 'active', date_subscribed: '2026-08-13', monthly_price_usd: 2 },
      { status: 'active', date_subscribed: '2026-08-12', monthly_price_usd: 2 },
      { status: 'churned', date_subscribed: '2026-08-13', monthly_price_usd: 2 },
    ];
    const rows = renewalLedger(subs, [{ earn_date: '2026-12-12', subscriptions_usd: '1.40' }], '2026-12-12', '2026-12-13');
    expect(rows[0]).toMatchObject({ day: '2026-12-12', billings: 1, listGross: 2, onNewPrice: 0, metaNet: 1.4 });
    expect(rows[1]).toMatchObject({ day: '2026-12-13', billings: 1, listGross: PRO_PRICE_USD, onNewPrice: 1, metaNet: null });
  });
  it('grades each source by the age of its last day', () => {
    const f = freshness(series, '2026-11-22');
    expect(f.find(x => x.source === 'page')).toMatchObject({ last: '2026-11-20', ageDays: 2, state: 'fresh', days: 20 });
    expect(f.find(x => x.source === 'pro')).toMatchObject({ last: '2026-11-18', ageDays: 4, state: 'aging' });
    expect(freshness([], '2026-11-22')[0].state).toBe('empty');
  });
  it('exports one CSV row per day with blanks for missing values', () => {
    const lines = seriesToCsv(series).trim().split('\n');
    expect(lines).toHaveLength(21);
    expect(lines[0].startsWith('day,views,viewers')).toBe(true);
    expect(lines[20].split(',')[10]).toBe('');
  });
  it('trims gross when the roster has more active than Meta counts', () => {
    const roster = Array.from({ length: 5 }, () => ({ status: 'active', date_subscribed: '2026-08-20', monthly_price_usd: 2 }));
    const h = grossWithHeadcount(roster, { count: 3, as_of: '2026-12-11' }, '2026-12-13');
    expect(h.excess).toBe(2);
    expect(h.unknown).toBe(0);
    expect(h.grossToday).toBe(6);
    expect(h.estimate).toBe(true);
  });
});
