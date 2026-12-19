-- Throwaway database only. A settable clock: every now() in the migration is read from app.now by the runner's copy.
DO $$ DECLARE r text; BEGIN FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role','site_build'] LOOP IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN EXECUTE 'CREATE ROLE ' || r; END IF; END LOOP; END $$;
CREATE SCHEMA IF NOT EXISTS auth; CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT '00000000-0000-4000-8000-000000000001'::uuid $$;
CREATE OR REPLACE FUNCTION public.is_pro() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT current_setting('t.pro', true) = 'yes' $$;
CREATE OR REPLACE FUNCTION public.member_history_from() RETURNS date LANGUAGE sql STABLE AS $$ SELECT DATE '2026-04-09' $$;
CREATE TABLE public.adaptive_tracking (slate_date date, scope text, rank int, posted_order text, energy_score int);
INSERT INTO public.adaptive_tracking SELECT DATE '2026-12-20', s, r, '12' || r, 90 + r FROM unnest(ARRAY['allday','midday','evening']) s, generate_series(1,6) r;
CREATE OR REPLACE FUNCTION public.triple_boards(date, date) RETURNS TABLE(posted_order text, allday int, midday int, evening int) LANGUAGE sql AS $$ SELECT '123'::text, 1, 2, 3 $$;
CREATE OR REPLACE FUNCTION public.t_now() RETURNS timestamptz LANGUAGE sql STABLE AS $$ SELECT current_setting('t.now')::timestamptz $$;
SET t.now = '2026-12-20 00:00+00'; SET t.pro = 'no';
