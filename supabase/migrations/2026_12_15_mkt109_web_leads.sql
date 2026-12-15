-- MKT-109 (Ledger order, operator rulings 2026-12-15) — ONE list of web sign-ups.
-- NOT APPLIED until the operator says yes. Nothing here sends an email.
--
-- What it adds:
--   1. public.web_leads           one row per address that asked for the daily email
--   2. public.web_lead_attempts   short-lived rows for the rate limit (kept one day)
--   3. public.web_lead_add(...)   the ONLY writer: rate limit + insert, one transaction
--   4. public.web_leads_summary() counts by day, by state and by source tag, for the operator's Admin
--
-- Who can touch it: the service role only. No policy exists for the public key or for a
-- signed-in member, on either table, and both functions are closed to them.

create table if not exists public.web_leads (
  id                    bigint generated always as identity primary key,
  email                 text        not null,
  stream                text,                 -- the site's page name of the state or province ("florida", "tri-state"); null = none
  source_page           text        not null, -- site_home | site_today | site_free | site_stream | join
  source_tag            text,                 -- from ?src= (letters, digits, underscore, 24 at most); null = none
  consent_text_version  text        not null, -- which consent sentence was on the page
  created_at            timestamptz not null default now(),
  confirmed_at          timestamptz,          -- null until a confirm step exists (not built)
  unsubscribed_at       timestamptz,          -- null until unsubscribe exists (not built; required before any send)
  constraint web_leads_email_lower check (email = lower(email)),
  constraint web_leads_source_page check (source_page in ('site_home','site_today','site_free','site_stream','join')),
  constraint web_leads_source_tag  check (source_tag is null or source_tag ~ '^[A-Za-z0-9_]{1,24}$')
);
create unique index if not exists web_leads_email_key on public.web_leads (email);
create index if not exists web_leads_created_idx on public.web_leads (created_at);

create table if not exists public.web_lead_attempts (
  bucket text        not null,  -- a one-way hash of the address or of the network; never the value itself
  at     timestamptz not null default now()
);
create index if not exists web_lead_attempts_idx on public.web_lead_attempts (bucket, at);

alter table public.web_leads         enable row level security;
alter table public.web_lead_attempts enable row level security;
revoke all on public.web_leads, public.web_lead_attempts from public, anon, authenticated;
grant select, insert, update, delete on public.web_leads, public.web_lead_attempts to service_role;

-- The only writer. Returns 'added', 'already' (address was on the list) or 'limited'.
create or replace function public.web_lead_add(
  p_email text, p_stream text, p_source_page text, p_source_tag text, p_consent text, p_email_key text, p_net_key text
) returns text
language plpgsql security definer set search_path = public as $$
declare n_addr int; n_net int; v_id bigint;
begin
  delete from web_lead_attempts where at < now() - interval '1 day';
  select count(*) into n_addr from web_lead_attempts where bucket = p_email_key and at > now() - interval '1 hour';
  select count(*) into n_net  from web_lead_attempts where p_net_key is not null and bucket = p_net_key and at > now() - interval '1 hour';
  if n_addr >= 3 or n_net >= 10 then return 'limited'; end if;      -- mirrors LIMITS in _shared/webLead.ts
  insert into web_lead_attempts (bucket) values (p_email_key);
  if p_net_key is not null then insert into web_lead_attempts (bucket) values (p_net_key); end if;
  insert into web_leads (email, stream, source_page, source_tag, consent_text_version)
  values (lower(p_email), p_stream, p_source_page, p_source_tag, p_consent)
  on conflict (email) do nothing
  returning id into v_id;
  return case when v_id is null then 'already' else 'added' end;    -- an address already listed is left as it was
end $$;

-- Counts only: no address leaves the table through this.
create or replace function public.web_leads_summary(p_days int default 30)
returns table (kind text, key text, n bigint)
language sql security definer set search_path = public stable as $$
  select 'day', to_char((created_at at time zone 'America/New_York')::date, 'YYYY-MM-DD'), count(*) from web_leads
    where created_at > now() - make_interval(days => p_days) group by 2
  union all select 'stream', coalesce(stream, '(none)'), count(*) from web_leads group by 2
  union all select 'source_tag', coalesce(source_tag, '(none)'), count(*) from web_leads group by 2
  union all select 'source_page', source_page, count(*) from web_leads group by 2
  union all select 'total', 'all', count(*) from web_leads
$$;

revoke all on function public.web_lead_add(text, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.web_leads_summary(int) from public, anon, authenticated;
grant execute on function public.web_lead_add(text, text, text, text, text, text, text) to service_role;
grant execute on function public.web_leads_summary(int) to service_role;

-- ROLLBACK (nothing else depends on these):
--   drop function if exists public.web_leads_summary(int);
--   drop function if exists public.web_lead_add(text, text, text, text, text, text, text);
--   drop table if exists public.web_lead_attempts;
--   drop table if exists public.web_leads;
