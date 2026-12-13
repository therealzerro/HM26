-- MKT-99 (Ledger ruling 3 on MKT-95, 2026-12-13): per-subscriber price schedule.
--
-- ⚠ NOT APPLIED. Written 2026-12-13; the Supabase MCP and the management token
-- were both unavailable that session. The app does NOT need it: lib/proPricing
-- derives the same schedule from date_subscribed when these columns are absent.
-- Applying it only makes the schedule explicit in the table (and lets one
-- member's switch date be corrected by hand). Apply via MCP apply_migration.
--
-- Rule (MKT-95 A1): subscribed on/after 2026-12-12 → 4.99 from day one;
-- subscribed before → old price until the first billing day-of-month strictly
-- after 2026-12-12, then 4.99.

alter table public.pro_subscribers
  add column if not exists price_effective_date date,
  add column if not exists prior_price_usd numeric;

comment on column public.pro_subscribers.price_effective_date is 'First day monthly_price_usd applies to this member (MKT-99). NULL = derive from date_subscribed.';
comment on column public.pro_subscribers.prior_price_usd is 'Price the member paid before price_effective_date; NULL when they never paid another price.';

alter table public.pro_subscribers alter column monthly_price_usd set default 4.99;

-- Backfill, active rows only. Billing day = subscribe day-of-month, clamped to
-- the month's length. December 2026 if that day is after the 12th, else January 2027.
update public.pro_subscribers s
set prior_price_usd = s.monthly_price_usd,
    monthly_price_usd = 4.99,
    price_effective_date = case
      when extract(day from s.date_subscribed) > 12
        then make_date(2026, 12, least(extract(day from s.date_subscribed)::int, 31))
      else make_date(2027, 1, extract(day from s.date_subscribed)::int)
    end
where s.status = 'active'
  and s.date_subscribed < date '2026-12-12'
  and s.price_effective_date is null;

update public.pro_subscribers s
set monthly_price_usd = 4.99,
    price_effective_date = s.date_subscribed
where s.status = 'active'
  and s.date_subscribed >= date '2026-12-12'
  and s.price_effective_date is null;

-- The generated columns funnel_daily_snapshots.gross_mrr / net_mrr are left in
-- place and are no longer displayed anywhere (they assume one price for the
-- whole roster). Dropping them is a separate, optional cleanup.
