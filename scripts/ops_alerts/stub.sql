-- OPS-ALERTS-1: the live columns its migration reads, on a THROWAWAY local Postgres only (after scripts/sqlcheck/stubs.sql).
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz, created_at timestamptz DEFAULT now());
ALTER TABLE public.internal_accounts ADD COLUMN added_at timestamptz DEFAULT now();
ALTER TABLE public.pro_entitlements ADD COLUMN id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ADD COLUMN starts_at timestamptz DEFAULT now(), ADD COLUMN note text, ADD COLUMN created_at timestamptz DEFAULT now();
CREATE TABLE public.web_leads (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, email text, stream text, source_page text, source_tag text, created_at timestamptz DEFAULT now(), unsubscribed_at timestamptz);
CREATE TABLE public.member_signup_source (user_id uuid, source_tag text); CREATE TABLE public.profiles (user_id uuid, states text[], home_stream text);
CREATE TABLE public.pro_gifts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, claimed_at timestamptz, days int, note text);
CREATE TABLE public.reel_runs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), day_et date, ended_at timestamptz, ok boolean, said text);
CREATE TABLE public.workflow_runs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), day_et date, ended_at timestamptz, ok boolean, step int);
CREATE TABLE public.list_mail_teasers (day_et date, mail text, state text, partly boolean DEFAULT false, why text);
CREATE TABLE public.list_mail_sends (day_et date, mail_id text, status text);
CREATE TABLE public.pro_subscribers (email text, status text, date_subscribed date, created_at timestamptz DEFAULT now());
CREATE TABLE public.member_visit_days (user_id uuid, day_et date); CREATE TABLE public.marketing_reels (created_at timestamptz, posted_at timestamptz); CREATE TABLE public.pro_claims (user_id uuid, status text);
CREATE FUNCTION public.boards_stored(p_day date) RETURNS int LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('t.boards', true), ''), '3')::int $$;
CREATE FUNCTION public.reel_lanes_missing(p_day date) RETURNS text[] LANGUAGE sql STABLE AS $$ SELECT coalesce(string_to_array(nullif(current_setting('t.lanes', true), ''), ','), '{}') $$;
CREATE FUNCTION public.board_opens_at(p_date date, p_scope text, p_tier text) RETURNS timestamptz LANGUAGE sql STABLE AS $$ SELECT CASE p_tier || ' ' || p_scope WHEN 'free allday' THEN p_date + time '09:30' WHEN 'free midday' THEN p_date + time '17:00'
  WHEN 'free evening' THEN p_date + 1 + time '09:30' ELSE p_date + time '08:30' END AT TIME ZONE 'America/New_York' $$;
-- what a Free member gets: t.free names the boards, 'today:allday,yesterday:evening', whatever the clock says
CREATE FUNCTION public.member_boards(p_from date, p_to date) RETURNS TABLE (slate_date date, scope text, rank int) LANGUAGE sql STABLE AS $$
  SELECT p_from, split_part(x, ':', 2), g FROM unnest(string_to_array(coalesce(current_setting('t.free', true), ''), ',')) x, generate_series(1, 6) g WHERE split_part(x, ':', 1) = p_from::text $$;
CREATE FUNCTION public.console_list_mail_self(p uuid) RETURNS text LANGUAGE plpgsql STABLE AS $$ BEGIN PERFORM public.console_require_operator(p); RETURN (SELECT email FROM auth.users WHERE id = p); END $$;
