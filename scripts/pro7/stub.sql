-- PRO7-1: what its migration reads beyond GIFT-PRO-1's stand-ins, so OPS-ALERTS-1's real file can stand under it. THROWAWAY local Postgres only.
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS raw_user_meta_data jsonb, ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE public.marketing_reels ADD COLUMN IF NOT EXISTS created_at timestamptz, ADD COLUMN IF NOT EXISTS posted_at timestamptz; ALTER TABLE public.pro_claims ADD COLUMN IF NOT EXISTS status text, ADD COLUMN IF NOT EXISTS user_id uuid;
ALTER TABLE public.pro_subscribers ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now();
ALTER TABLE public.list_mail_sends ADD COLUMN IF NOT EXISTS account_id uuid;
ALTER TABLE public.web_leads ADD COLUMN IF NOT EXISTS stream text, ADD COLUMN IF NOT EXISTS source_page text, ADD COLUMN IF NOT EXISTS source_tag text, ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now(), ADD COLUMN IF NOT EXISTS unsubscribed_at timestamptz;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS states text[], ADD COLUMN IF NOT EXISTS home_stream text;
ALTER TABLE public.internal_accounts ADD COLUMN IF NOT EXISTS added_at timestamptz DEFAULT now();
CREATE TABLE IF NOT EXISTS public.member_signup_source (user_id uuid, source_tag text);
CREATE TABLE IF NOT EXISTS public.reel_runs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), day_et date, ended_at timestamptz, ok boolean, said text);
CREATE TABLE IF NOT EXISTS public.workflow_runs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), day_et date, ended_at timestamptz, ok boolean, step int);
CREATE TABLE IF NOT EXISTS public.list_mail_teasers (day_et date, mail text, state text, partly boolean DEFAULT false, why text);
CREATE TABLE IF NOT EXISTS public.member_visit_days (user_id uuid, day_et date); CREATE TABLE IF NOT EXISTS public.marketing_reels (created_at timestamptz, posted_at timestamptz); CREATE TABLE IF NOT EXISTS public.pro_claims (user_id uuid, status text);
CREATE FUNCTION public.boards_stored(p_day date) RETURNS int LANGUAGE sql STABLE AS $$ SELECT 3 $$;
CREATE FUNCTION public.reel_lanes_missing(p_day date) RETURNS text[] LANGUAGE sql STABLE AS $$ SELECT '{}'::text[] $$;
CREATE FUNCTION public.board_opens_at(p_date date, p_scope text, p_tier text) RETURNS timestamptz LANGUAGE sql STABLE AS $$ SELECT (p_date + time '08:30') AT TIME ZONE 'America/New_York' $$;
CREATE FUNCTION public.member_boards(p_from date, p_to date) RETURNS TABLE (slate_date date, scope text, rank int) LANGUAGE sql STABLE AS $$ SELECT NULL::date, ''::text, 1 WHERE false $$;
CREATE OR REPLACE FUNCTION public.console_list_mail_self(p uuid) RETURNS text LANGUAGE sql STABLE AS $$ SELECT ''::text $$;
-- the live phrase P1's file adds to the switch list; that file itself needs the whole mail chain
DO $$ DECLARE d text := pg_get_functiondef('public.console_switches(uuid)'::regprocedure); BEGIN EXECUTE replace(d, '''mail_l1'', ''mail_f1''', '''mail_p1'', ''mail_l1'', ''mail_f1'''); END $$;
INSERT INTO public.operator_switches (key) VALUES ('mail_p1') ON CONFLICT DO NOTHING;
