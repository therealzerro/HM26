-- Checks 2026_12_17_cta2_week.sql on the throwaway database. Run after the ladder's own stubs and migration:
-- sh scripts/sqlcheck/run.sh supabase/tests/pro_week_local_stubs.sql supabase/tests/cta2_ladder_local_stubs.sql supabase/migrations/2026_12_17_pro_week_1.sql \
--   supabase/migrations/2026_12_17_web2_s4_played_log.sql supabase/migrations/2026_12_17_cta2_ladder.sql supabase/migrations/2026_12_17_cta2_week.sql supabase/tests/cta2_week_local_check.sql
GRANT anon TO postgres;
CREATE TEMP TABLE outw (k text, ok boolean, said text); GRANT ALL ON outw TO authenticated, anon;
DO $$
DECLARE u uuid := '00000000-0000-0000-0000-0000000000e1'; o uuid := '00000000-0000-0000-0000-0000000000e2';
  t date := (now() AT TIME ZONE 'America/New_York')::date; su date := t - extract(isodow FROM t)::int; mo date := su - 6; j jsonb;
  mk text := 'INSERT INTO public.member_plays (user_id, digits, kind, jurisdiction, session, draw_date, source, close_at, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,''typed'', $6::timestamp AT TIME ZONE ''UTC'', $6::timestamp AT TIME ZONE ''UTC'' - interval ''1 day'', $6::timestamp AT TIME ZONE ''UTC'' - interval ''1 day'')';
BEGIN
  INSERT INTO auth.users (id, email) VALUES (u, 'week1@example.test'), (o, 'week2@example.test');
  DELETE FROM public.histories;
  INSERT INTO public.histories (date_et, jurisdiction, game, session, result_digits, comboset_sorted) VALUES
    (mo, 'GA', 'g', 'evening', '123', '{1,2,3}'), (su, 'GA', 'g', 'midday', '321', '{1,2,3}'), (su, 'NJ', 'g', 'evening', '213', '{1,2,3}'), (mo - 1, 'GA', 'g', 'evening', '123', '{1,2,3}'), (su + 1, 'GA', 'g', 'evening', '123', '{1,2,3}');
  EXECUTE mk USING u, '123', 'straight', 'GA', 'evening', mo;       -- exact
  EXECUTE mk USING u, '123', 'straight', 'GA', 'midday', su;        -- same digits, other order
  EXECUTE mk USING u, '999', 'any_order', 'GA', 'evening', mo;      -- no match
  EXECUTE mk USING u, '555', 'any_order', 'GA', 'evening', mo + 2;  -- no result held
  EXECUTE mk USING u, '123', 'straight', 'GA', 'evening', mo - 1;   -- the week before
  EXECUTE mk USING u, '123', 'straight', 'GA', 'evening', su + 1;   -- this week
  EXECUTE mk USING o, '123', 'straight', 'GA', 'evening', mo;       -- another member
  INSERT INTO public.member_tracked (user_id, digits, jurisdiction, created_at) VALUES (u, '132', 'GA', (mo + 2)::timestamptz), (u, '132', NULL, (mo + 2)::timestamptz);
  PERFORM set_config('test.uid', u::text, false);
  j := public.member_week();
  INSERT INTO outw VALUES ('Free: own count and state only', j = jsonb_build_object('pro', false, 'from', mo, 'to', su, 'plays', 4, 'state', 'GA'), j::text);
  INSERT INTO public.pro_entitlements (user_id, source, expires_at, created_by) VALUES (u, 'facebook', NULL, 'check');
  j := public.member_week();
  INSERT INTO outw VALUES ('Pro: Monday to Sunday, 4 plays, 1 straight, 1 any order, 1 waiting', (j->>'pro')::boolean AND (j->>'from')::date = mo AND (j->>'to')::date = su
    AND (j->>'plays')::int = 4 AND (j->>'straight')::int = 1 AND (j->>'any_order')::int = 1 AND (j->>'waiting')::int = 1, j::text);
  INSERT INTO outw VALUES ('the window is a Monday and a Sunday, both past', extract(isodow FROM mo) = 1 AND extract(isodow FROM su) = 7 AND su < t, mo || ' ' || su);
  INSERT INTO outw VALUES ('tracked: only draws after tracking began, each draw once', jsonb_array_length(j->'draws') = 2 AND (j->>'tracked')::int = 2, j->>'draws');
END $$;
SET ROLE anon;
INSERT INTO outw SELECT 'anon is refused', NOT has_function_privilege('anon', 'public.member_week()', 'EXECUTE'), NULL;
RESET ROLE;
SELECT CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END, k, CASE WHEN ok THEN '' ELSE said END FROM outw ORDER BY ok, k;
SELECT count(*) FILTER (WHERE ok) || ' of ' || count(*) || ' pass' FROM outw;
