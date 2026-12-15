-- Ledger queued order 2026-12-15 12:47 PM, Part B4 + B5 — the log-in page on the join host.
-- STATUS: APPLIED 2026-12-15 1:41 PM ET on the operator's yes, alone, through the management API;
-- recorded in the migration history as 20261215184114 mkt110_b5_login_source. Never re-run with "db push".
--
-- 1. web_leads may hold a row from the log-in page's box (source_page 'join_login'). The one check
--    constraint is replaced by the same list plus that value. No row changes.
--
-- 2. Where a new member came from (?src= : fb_group, fb_page, email, …).
--    SHAPE CHOSEN: its own small table, filled by a trigger at the moment the account is created.
--      - The sign-in request carries the tag as sign-up data; the sign-in service keeps it on the new
--        account (raw_user_meta_data.src) and ignores it for an account that already exists, so a tag
--        is recorded for a NEW member only, once.
--      - A member can rewrite their own sign-up data later, so that field alone is not a record.
--        The trigger copies the tag into a table no member and no public key can read or write.
--      - Not chosen: a column on an existing member table (there is no one row per member at
--        sign-up), or a write from the page's server function (it would need the service key on the
--        join host, which holds no key of ours).
--    The trigger can never block a sign-up: any error inside it is swallowed and the account is made.
--    A tag that is not letters, digits or underscore (24 at most) is not stored at all.

alter table public.web_leads drop constraint web_leads_source_page;
alter table public.web_leads add constraint web_leads_source_page
  check (source_page in ('site_home','site_today','site_free','site_stream','join','join_login'));

create table if not exists public.member_signup_source (
  user_id    uuid        primary key references auth.users (id) on delete cascade,
  source_tag text        not null check (source_tag ~ '^[A-Za-z0-9_]{1,24}$'),
  created_at timestamptz not null default now()
);
alter table public.member_signup_source enable row level security;
revoke all on public.member_signup_source from public, anon, authenticated;
grant select, insert, delete on public.member_signup_source to service_role;

create or replace function public.member_signup_source_capture() returns trigger
language plpgsql security definer set search_path = public as $$
declare v text;
begin
  begin
    v := new.raw_user_meta_data ->> 'src';
    if v is not null and v ~ '^[A-Za-z0-9_]{1,24}$' then
      insert into member_signup_source (user_id, source_tag) values (new.id, v) on conflict (user_id) do nothing;
    end if;
  exception when others then
    null;  -- never stand between a person and their account
  end;
  return new;
end $$;
revoke all on function public.member_signup_source_capture() from public, anon, authenticated;

drop trigger if exists member_signup_source_capture on auth.users;
create trigger member_signup_source_capture after insert on auth.users
  for each row execute function public.member_signup_source_capture();

-- Counts only, for the operator. Never an address, never a member id.
create or replace function public.member_signup_sources_summary(p_days int default 30)
returns table (kind text, key text, n bigint)
language sql security definer set search_path = public stable as $$
  select 'source_tag', source_tag, count(*) from member_signup_source group by 2
  union all select 'day', to_char((created_at at time zone 'America/New_York')::date, 'YYYY-MM-DD'), count(*) from member_signup_source
    where created_at > now() - make_interval(days => p_days) group by 2
  union all select 'total', 'all', count(*) from member_signup_source
$$;
revoke all on function public.member_signup_sources_summary(int) from public, anon, authenticated;
grant execute on function public.member_signup_sources_summary(int) to service_role;

-- ROLLBACK
--   drop trigger if exists member_signup_source_capture on auth.users;
--   drop function public.member_signup_source_capture();
--   drop function public.member_signup_sources_summary(int);
--   drop table public.member_signup_source;
--   delete from public.web_leads where source_page = 'join_login';   -- only if any exist; ask first
--   alter table public.web_leads drop constraint web_leads_source_page;
--   alter table public.web_leads add constraint web_leads_source_page check (source_page in ('site_home','site_today','site_free','site_stream','join'));
