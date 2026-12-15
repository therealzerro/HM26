-- MKT-111 (Ledger 2026-12-15) — landing pages v3: ENERGY on the site's board view, and the one
-- read-only function behind the new site-board edge function.
-- STATUS: APPLIED 2026-12-15 about 3:00 PM Eastern on the operator's yes ("go ahead with 2-4"), this file alone, by the
-- management API; history row 20261215195931 mkt111_site_board. Never with "db push".
--
-- READ-ONLY, ADDITIVE. No engine file, no engine table and no engine row is touched: the view only
-- reads a value the engine already stored with each posted number (adaptive_tracking.energy_score).
--
-- 1. site_public_boards gains ONE column at the end, `energy`. Everything else in the view is the
--    live definition, unchanged (release clock, whole board of six, posted on its own day before
--    any of its draws was on record). Who may read the view does not change: not the public key.
-- 2. site_board_today(p_net_key, p_member): today's All-Day board as the site may show it, from that
--    same view, so the release time and the late-board rule cannot drift from the pages.
--      p_member false -> the number posted 1st only.   p_member true -> all six.
--    It also counts the call against the caller's network (a one-way hash; 120 an hour), in the
--    attempts table the email box already uses. Returns {state:'limited'} | {state:'none'} (before
--    release, or no posted board today) | {state:'ok', date, set_at, before, rows:[{rank,n,e}]}.
--    `before` is the page's "before the day's draws" test: set earlier than the day's first cutoff
--    (Sunday skips the draws that do not run on Sunday), the same rule the site build uses.
--    Callable by the service role only (the site-board edge function, after it checked the token).

create or replace view public.site_public_boards as
 with picks as (
         select a.slate_date, a.scope, a.rank, a.posted_order,
            min(a.created_at) as first_row_at,
            max(a.energy_score) as energy
           from adaptive_tracking a
          where a.posted_order is not null and (a.scope = any (array['allday'::text, 'midday'::text, 'evening'::text])) and a.slate_date >= '2026-04-09'::date and site_board_released(a.slate_date, a.scope)
          group by a.slate_date, a.scope, a.rank, a.posted_order
        ), whole as (
         select picks.slate_date, picks.scope, min(picks.first_row_at) as board_set_at
           from picks
          group by picks.slate_date, picks.scope
         having count(*) = 6 and count(distinct picks.rank) = 6 and min(picks.rank) = 1 and max(picks.rank) = 6
        ), posted as (
         select w_1.slate_date, w_1.scope, w_1.board_set_at
           from whole w_1
          where (w_1.board_set_at at time zone 'America/New_York'::text)::date <= w_1.slate_date and not (exists ( select 1
                   from histories h
                  where h.date_et = w_1.slate_date and h.jurisdiction is not null and (w_1.scope = 'allday'::text or h.session = w_1.scope) and h.created_at < w_1.board_set_at))
        )
 select p.slate_date, p.scope, p.rank, p.posted_order, w.board_set_at, p.energy
   from picks p
     join posted w using (slate_date, scope);

create or replace function public.site_board_today(p_net_key text, p_member boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  d date := (now() at time zone 'America/New_York')::date;
  n int; r jsonb; s timestamptz; first_cut time; s_et timestamp;
begin
  if p_net_key is not null then
    select count(*) into n from web_lead_attempts where bucket = p_net_key and at > now() - interval '1 hour';
    if n >= 120 then return jsonb_build_object('state', 'limited'); end if;   -- mirrors BOARD_LIMIT in the tests
    insert into web_lead_attempts (bucket) values (p_net_key);
  end if;
  select jsonb_agg(jsonb_build_object('rank', b.rank, 'n', b.posted_order, 'e', b.energy) order by b.rank), min(b.board_set_at)
    into r, s
    from site_public_boards b
   where b.slate_date = d and b.scope = 'allday' and (coalesce(p_member, false) or b.rank = 1);
  if r is null then return jsonb_build_object('state', 'none'); end if;
  select min(c.cutoff_et) into first_cut from draw_cutoffs c where not (extract(dow from d) = 0 and c.no_sunday);
  s_et := s at time zone 'America/New_York';
  return jsonb_build_object('state', 'ok', 'date', d, 'set_at', s, 'rows', r,
    'before', s_et::date < d or (s_et::date = d and s_et::time < coalesce(first_cut, time '09:53')));
end $$;
revoke all on function public.site_board_today(text, boolean) from public, anon, authenticated;
grant execute on function public.site_board_today(text, boolean) to service_role;

-- ROLLBACK
--   drop function public.site_board_today(text, boolean);
--   The view: a column cannot be dropped with "create or replace"; to remove `energy`, run
--   "drop view public.site_public_boards;" and re-create it from 2026_12_14_mkt107_site_late_board_rule.sql,
--   then re-grant as that file does. Leaving the extra column in place harms nothing.
