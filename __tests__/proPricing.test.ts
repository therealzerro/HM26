import { PRO_PRICE_CHANGE_DATE, PRO_PRICE_USD } from '@/constants/proOffer';
import { expectedGrossForMonth, firstRenewalAfter, grossSummary, priceOn, priceSchedule, renewalDateInMonth } from '@/lib/proPricing';
import { MAX_CHURN_SHARE, maskIdentity, planReconcile } from '@/lib/rosterReconcile';

const OLD = 2; // a made-up earlier price — the real ones live in the roster, never in code
const sub = (date_subscribed: string, monthly_price_usd = OLD, status = 'active') => ({ status, date_subscribed, monthly_price_usd });

describe('billing dates', () => {
  it('bills on the subscribe day-of-month, clamped to month end', () => {
    expect(renewalDateInMonth('2026-08-07', 2026, 12)).toBe('2026-12-07');
    expect(renewalDateInMonth('2026-08-31', 2027, 2)).toBe('2027-02-28');
    expect(renewalDateInMonth('2026-08-31', 2026, 11)).toBe('2026-11-30');
  });
  it('first renewal strictly after the change date', () => {
    expect(PRO_PRICE_CHANGE_DATE).toBe('2026-12-12');
    expect(firstRenewalAfter('2026-08-13', PRO_PRICE_CHANGE_DATE)).toBe('2026-12-13');
    expect(firstRenewalAfter('2026-08-07', PRO_PRICE_CHANGE_DATE)).toBe('2027-01-07');
    expect(firstRenewalAfter('2026-08-12', PRO_PRICE_CHANGE_DATE)).toBe('2027-01-12'); // renewed ON the change day at the old price
    expect(firstRenewalAfter('2026-05-31', PRO_PRICE_CHANGE_DATE)).toBe('2026-12-31');
    expect(firstRenewalAfter('2026-10-31', '2027-01-31')).toBe('2027-02-28');
  });
});

describe('price schedule', () => {
  it('existing member: old price until the first renewal after the change, new price from it', () => {
    const s = sub('2026-08-19');
    expect(priceSchedule(s)).toEqual({ prior: OLD, price: PRO_PRICE_USD, effective: '2026-12-19', source: 'derived' });
    expect(priceOn(s, '2026-12-13')).toBe(OLD);
    expect(priceOn(s, '2026-12-18')).toBe(OLD);
    expect(priceOn(s, '2026-12-19')).toBe(PRO_PRICE_USD);
    expect(priceOn(s, '2027-03-01')).toBe(PRO_PRICE_USD);
  });
  it('new member (on or after the change date): new price from day one, whatever the stored default says', () => {
    for (const d of ['2026-12-12', '2026-12-20']) {
      const s = sub(d, OLD);
      expect(priceSchedule(s)).toEqual({ prior: null, price: PRO_PRICE_USD, effective: d, source: 'derived' });
      expect(priceOn(s, d)).toBe(PRO_PRICE_USD);
    }
  });
  it('stored schedule columns win over the derived rule', () => {
    const s = { ...sub('2026-08-19', PRO_PRICE_USD), price_effective_date: '2027-02-19', prior_price_usd: OLD };
    expect(priceSchedule(s)).toEqual({ prior: OLD, price: PRO_PRICE_USD, effective: '2027-02-19', source: 'stored' });
    expect(priceOn(s, '2027-01-01')).toBe(OLD);
    expect(priceOn(s, '2027-02-19')).toBe(PRO_PRICE_USD);
  });
  it('stored and derived agree once the migration backfill has run', () => {
    const derived = sub('2026-09-03');
    const sch = priceSchedule(derived);
    const stored = { ...derived, monthly_price_usd: sch.price, price_effective_date: sch.effective, prior_price_usd: sch.prior };
    for (const d of ['2026-12-12', '2027-01-02', '2027-01-03', '2027-06-01']) expect(priceOn(stored, d)).toBe(priceOn(derived, d));
  });
});

describe('gross summary', () => {
  const roster = [sub('2026-08-13'), sub('2026-08-19'), sub('2026-05-02', 1), sub('2026-12-14'), sub('2026-07-01', OLD, 'churned')];
  it('mixed-price month: counts each side and the day the last member switches', () => {
    const g = grossSummary(roster, '2026-12-15');
    expect(g.active).toBe(4);
    expect(g.onNewPrice).toBe(2); // 8/13 renewed 12/13, and the 12/14 joiner
    expect(g.onOldPrice).toBe(2);
    expect(g.grossToday).toBeCloseTo(PRO_PRICE_USD * 2 + OLD + 1, 2);
    expect(g.grossAtFullSwitch).toBeCloseTo(PRO_PRICE_USD * 4, 2);
    expect(g.lastSwitchDate).toBe('2027-01-02');
    expect(g.mixed).toBe(true);
  });
  it('after the last switch every active member is on the current price', () => {
    const g = grossSummary(roster, '2027-01-02');
    expect(g.onOldPrice).toBe(0);
    expect(g.mixed).toBe(false);
    expect(g.lastSwitchDate).toBeNull();
    expect(g.grossToday).toBe(g.grossAtFullSwitch);
  });
  it('expected billings by month use the price in force on each billing day', () => {
    // December: 8/13 bills 12/13 (new), 8/19 bills 12/19 (new), 5/2 billed 12/2 (old 1), 12/14 joiner (new)
    expect(expectedGrossForMonth(roster, '2026-12')).toEqual({ gross: Math.round((PRO_PRICE_USD * 3 + 1) * 100) / 100, renewals: 4 });
    // November: only the three who had joined, all at their old price
    expect(expectedGrossForMonth(roster, '2026-11')).toEqual({ gross: OLD * 2 + 1, renewals: 3 });
    expect(expectedGrossForMonth(roster, '2027-01')).toEqual({ gross: Math.round(PRO_PRICE_USD * 4 * 100) / 100, renewals: 4 });
  });
});

describe('roster reconcile plan', () => {
  const roster = [
    { id: '1', email: 'a@example.com', facebook_name: null, date_subscribed: '2026-10-15', status: 'active' },
    { id: '2', email: 'b@example.com', facebook_name: 'Bravo Two', date_subscribed: '2026-08-07', status: 'active' },
    { id: '3', email: 'c@example.com', facebook_name: 'Charlie Three', date_subscribed: '2026-08-08', status: 'churned' },
    { id: '4', email: 'd@example.com', facebook_name: 'Delta Four', date_subscribed: '2026-08-09', status: 'active' },
    { id: '5', email: 'e@example.com', facebook_name: 'Echo Five', date_subscribed: '2026-08-10', status: 'churned' },
  ];
  const parsed = [
    { email: 'a@example.com', date_subscribed: '2026-08-04', facebook_name: 'Alpha One' },
    { email: 'b@example.com', date_subscribed: '2026-08-07', facebook_name: 'Bravo Two' },
    { email: 'c@example.com', date_subscribed: '2026-08-08', facebook_name: 'Charlie Three' },
    { email: 'new@example.com', date_subscribed: '2026-11-21', facebook_name: 'New Person' },
  ];
  const plan = planReconcile(parsed, roster);
  it('sorts every export row into new / matched / re-activated', () => {
    expect(plan.create.map(p => p.email)).toEqual(['new@example.com']);
    expect(plan.matched.map(m => [m.row.id, m.changes])).toEqual([['1', ['date 2026-10-15 → 2026-08-04', 'name added']], ['2', []]]);
    expect(plan.reactivate.map(r => r.row.id)).toEqual(['3']);
    expect(plan.ambiguous).toEqual([]);
  });
  it('lists active members absent from the export as churn, never the already-churned', () => {
    expect(plan.churn.map(r => r.id)).toEqual(['4']);
    expect(plan.activeBefore).toBe(3);
    expect(plan.activeAfter).toBe(4);
    expect(plan.churnShare).toBeCloseTo(1 / 3, 5);
    expect(plan.churnShare).toBeLessThan(MAX_CHURN_SHARE);
  });
  it('a name-only row links by display name; two same-named roster rows is ambiguous', () => {
    const p2 = planReconcile([{ facebook_name: 'delta  four', date_subscribed: '2026-08-09' }], roster);
    expect(p2.matched.map(m => m.row.id)).toEqual(['4']);
    const twins = [...roster, { id: '6', email: 'f@example.com', facebook_name: 'Delta Four', date_subscribed: '2026-09-01', status: 'active' }];
    expect(planReconcile([{ facebook_name: 'Delta Four', date_subscribed: '2026-08-09' }], twins).ambiguous).toHaveLength(1);
  });
  it('an empty export would churn everyone — over the guard', () => {
    expect(planReconcile([], roster).churnShare).toBe(1);
  });
  it('masks identities', () => {
    expect(maskIdentity('alpha.one@example.com')).toBe('al•••@example.com');
  });
});

describe('headcount vs roster (Meta active is the headcount)', () => {
  const { grossWithHeadcount, headcountLine, parseMetaActive, ALL_SWITCHED_BY } = require('@/lib/proPricing');
  const roster = [
    { status: 'active', date_subscribed: '2026-08-20', monthly_price_usd: 2 },
    { status: 'active', date_subscribed: '2026-09-25', monthly_price_usd: 2 },
    { status: 'active', date_subscribed: '2026-05-28', monthly_price_usd: 1 },
    { status: 'churned', date_subscribed: '2026-08-01', monthly_price_usd: 2 },
  ];
  it('counts members Meta reports but the roster does not, at the most common old price, as an estimate', () => {
    const h = grossWithHeadcount(roster, { count: 5, as_of: '2026-12-11' }, '2026-12-13');
    expect(h.onRoster).toBe(3);
    expect(h.unknown).toBe(2);
    expect(h.unknownPrice).toBe(2);
    expect(h.grossToday).toBe(5 + 2 * 2);
    expect(h.estimate).toBe(true);
    expect(headcountLine(h)).toBe('Meta active: 5 · on roster: 3');
  });
  it('moves the unknown members to the current price once every old member has renewed', () => {
    const { PRO_PRICE_USD } = require('@/constants/proOffer');
    expect(ALL_SWITCHED_BY).toBe('2027-01-12');
    const h = grossWithHeadcount(roster, { count: 5, as_of: '2026-12-11' }, '2027-01-12');
    expect(h.unknownPrice).toBe(PRO_PRICE_USD);
  });
  it('is the plain roster figure with no Meta count, or when the roster is not smaller', () => {
    const a = grossWithHeadcount(roster, null, '2026-12-13');
    expect(a.estimate).toBe(false);
    expect(a.grossToday).toBe(a.roster.grossToday);
    expect(headcountLine(a)).toBe('Meta active: not entered · on roster: 3');
    expect(grossWithHeadcount(roster, { count: 2, as_of: '2026-12-11' }, '2026-12-13').unknown).toBe(0);
  });
  it('reads the stored count and rejects junk', () => {
    expect(parseMetaActive('{"count":44,"as_of":"2026-12-11"}')).toEqual({ count: 44, as_of: '2026-12-11' });
    expect(parseMetaActive({ count: 'x', as_of: '2026-12-11' })).toBeNull();
    expect(parseMetaActive({ count: 44, as_of: '12/11' })).toBeNull();
  });
});
