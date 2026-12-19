-- OPEN-TIMES-1 part B, THROWAWAY local Postgres only: settable clock, made-up rows, and the site's three views in short (each reads the real release clock).
CREATE TABLE public.adaptive_tracking (slate_date date, scope text, rank int, posted_order text, combo_set text, energy_score int);
CREATE TABLE IF NOT EXISTS public.web_lead_attempts (bucket text, at timestamptz DEFAULT now());
CREATE FUNCTION public.t_now() RETURNS timestamptz LANGUAGE sql STABLE AS $$ SELECT current_setting('t.now')::timestamptz $$;
CREATE OR REPLACE FUNCTION public.is_pro() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE OR REPLACE FUNCTION public.member_history_from() RETURNS date LANGUAGE sql STABLE AS $$ SELECT DATE '2026-04-09' $$;
CREATE FUNCTION public.triple_boards(date, date) RETURNS TABLE(posted_order text, allday int, midday int, evening int) LANGUAGE sql AS $$ SELECT '123'::text, 1, 2, 3 $$;
SELECT set_config('t.now', '2026-12-20 00:00+00', false);
INSERT INTO public.adaptive_tracking SELECT d, s, i, (ARRAY['413','527','639','742','856','968'])[i], (ARRAY['134','257','369','247','568','689'])[i], 90 + i
  FROM unnest(ARRAY[DATE '2026-12-19', DATE '2026-12-20']) d, unnest(ARRAY['allday','midday','evening']) s, generate_series(1,6) i;
INSERT INTO public.histories (date_et, jurisdiction, session, result_digits, comboset_sorted) VALUES ('2026-12-19','NJ','evening','639','369'), ('2026-12-19','FL','evening','693','369'), ('2026-12-19','GA','midday','275','257'), ('2026-12-20','NJ','midday','413','134');
