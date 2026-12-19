-- The check of 2026_12_19_covered_matches_type_only.sql. Made-up rows on a THROWAWAY local Postgres only.
\set ON_ERROR_STOP 1
GRANT authenticated TO postgres;
CREATE TEMP TABLE out (k text, ok boolean); GRANT ALL ON out TO PUBLIC;
DO $$
DECLARE d date := (now() AT TIME ZONE 'America/New_York')::date; s text; free uuid := gen_random_uuid(); pro uuid := gen_random_uuid();
BEGIN
  INSERT INTO public.t_pro VALUES (pro); INSERT INTO public.t_released VALUES ('allday');
  FOREACH s IN ARRAY ARRAY['allday', 'midday', 'evening'] LOOP
    INSERT INTO public.adaptive_tracking (slate_date, scope, rank, posted_order, combo_set)
    SELECT d, s, i, (ARRAY['413', '527', '639', '742', '856', '968'])[i], (ARRAY['{1,3,4}', '{2,5,7}', '{3,6,9}', '{2,4,7}', '{5,6,8}', '{6,8,9}'])[i] FROM generate_series(1, 6) i;
  END LOOP;
  INSERT INTO public.histories (date_et, jurisdiction, session, result_digits, comboset_sorted) VALUES
    (d, 'NJ', 'evening', '639', '{3,6,9}'), (d, 'FL', 'evening', '693', '{3,6,9}'), (d, 'GA', 'evening', '275', '{2,5,7}'), (d, 'FL', 'midday', '314', '{1,3,4}'), (d, 'ZZ', 'evening', '856', '{5,6,8}');
  PERFORM set_config('test.uid', free::text, true);
  CREATE TEMP TABLE f AS SELECT * FROM public.member_matches(d, d);
  INSERT INTO out SELECT 'Free, Evening covered: one row per number, the best type (one exact, one any order)', count(*) = 2 AND count(*) FILTER (WHERE match_type = 'straight') = 1 FROM f WHERE scope = 'evening';
  INSERT INTO out SELECT 'Free, Midday covered: one any-order row', count(*) = 1 AND bool_and(match_type = 'box') FROM f WHERE scope = 'midday';
  INSERT INTO out SELECT 'a covered row holds no digit, place, state or draw', bool_and(rank IS NULL AND posted_order ~ '^#+$' AND jurisdiction = '' AND result_digits = '' AND session = scope) FROM f WHERE scope <> 'allday';
  INSERT INTO out SELECT 'no digit of any kind in a covered row but its date', bool_and(concat(scope, rank, posted_order, jurisdiction, session, result_digits, match_type) !~ '[0-9]') FROM f WHERE scope <> 'allday';
  INSERT INTO out SELECT 'the open All-Day board is as before: number, place, state, draw', count(*) = 4 AND bool_and(rank IS NOT NULL AND posted_order ~ '^[0-9]{3}$' AND result_digits ~ '^[0-9]{3}$' AND jurisdiction <> '') FROM f WHERE scope = 'allday';
  INSERT INTO out SELECT 'a draw with no cutoff on file is not in it', NOT bool_or(jurisdiction = 'ZZ') AND count(*) FILTER (WHERE scope = 'evening') = 2 FROM f;
  INSERT INTO out SELECT 'signed out: nothing', (SELECT count(*) FROM (SELECT set_config('test.uid', '', true)) x, LATERAL public.member_matches(d, d) m WHERE x IS NOT NULL) = 0;
  PERFORM set_config('test.uid', pro::text, true);
  INSERT INTO out SELECT 'Pro gets every board whole: no covered row', count(*) = 8 AND bool_and(rank IS NOT NULL AND posted_order ~ '^[0-9]{3}$') FROM public.member_matches(d, d);
  PERFORM set_config('test.uid', free::text, true);
  INSERT INTO public.t_nomarks VALUES ('evening'); INSERT INTO out SELECT 'a board that carries no mark gives no row', count(*) = 0 FROM public.member_matches(d, d) WHERE scope = 'evening'; DELETE FROM public.t_nomarks;
  INSERT INTO public.t_released VALUES ('evening'); INSERT INTO out SELECT 'opened to Free: the numbers come', count(*) = 3 AND bool_and(posted_order ~ '^[0-9]{3}$' AND rank IS NOT NULL) FROM public.member_matches(d, d) WHERE scope = 'evening';
  DELETE FROM public.t_released WHERE scope = 'evening'; DELETE FROM public.adaptive_tracking WHERE scope = 'evening' AND rank = 6;
  INSERT INTO out SELECT 'a board not stored whole gives no row', count(*) = 0 FROM public.member_matches(d, d) WHERE scope = 'evening';
  INSERT INTO out VALUES ('the grants are kept: members yes, signed out no', has_function_privilege('authenticated', 'public.member_matches(date, date)', 'EXECUTE') AND NOT has_function_privilege('anon', 'public.member_matches(date, date)', 'EXECUTE'));
END $$;
SELECT CASE WHEN ok THEN 'PASS ' ELSE 'FAIL ' END || k AS " " FROM out;
SELECT count(*) FILTER (WHERE ok) || ' of ' || count(*) || ' pass' AS " " FROM out;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM out WHERE ok IS NOT TRUE) THEN RAISE EXCEPTION 'check failed'; END IF; END $$;
