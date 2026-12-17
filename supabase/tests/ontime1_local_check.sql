-- ONTIME-1 step 2, checked on a THROWAWAY local Postgres only: sh scripts/sqlcheck/ontime1.sh. Never on live: it writes made-up rows.
\pset format unaligned
\pset tuples_only on
CREATE OR REPLACE FUNCTION pg_temp.ok(p_name text, p_pass boolean) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN p_pass THEN 'PASS ' ELSE 'FAIL ' END || p_name $$;
INSERT INTO public.internal_accounts VALUES ('00000000-0000-4000-8000-0000000000ff', 'operator');
CREATE TEMP TABLE d AS SELECT (now() AT TIME ZONE 'America/New_York')::date AS t;
-- All-Day at 7:00 AM; Midday at 1:10 PM, between midday cutoffs; Evening at 11:58 PM, after every cutoff. NO result is stored at all.
INSERT INTO public.adaptive_tracking (slate_date, scope, rank, posted_order, created_at)
  SELECT d.t, x.s, r, '12' || r, (d.t + x.at) AT TIME ZONE 'America/New_York'
  FROM d, (VALUES ('allday', TIME '07:00'), ('midday', TIME '13:10'), ('evening', TIME '23:58')) x(s, at), generate_series(1, 6) r;
CREATE TEMP TABLE b AS SELECT x.* FROM jsonb_to_recordset((SELECT public.console_today('00000000-0000-4000-8000-0000000000ff')->'boards')) x(scope text, set_at timestamptz, late boolean, after_draw boolean, late_draws jsonb);
SELECT pg_temp.ok('All-Day set at 7:00 AM is on time and names no draw', (SELECT NOT late AND NOT after_draw AND late_draws = '[]' FROM b WHERE scope = 'allday'));
SELECT pg_temp.ok('Midday set at 1:10 PM is late with no result stored (the old test said on time)', (SELECT late AND NOT after_draw FROM b WHERE scope = 'midday'));
SELECT pg_temp.ok('it names exactly the midday draws whose cutoff was before 1:10 PM', (SELECT late_draws FROM b WHERE scope = 'midday') =
  (SELECT jsonb_agg(s || '|midday' ORDER BY s) FROM (SELECT c.stream AS s FROM public.draw_cutoffs c WHERE c.cutoff_et < TIME '16:00' GROUP BY 1 HAVING max(c.cutoff_et) <= TIME '13:10') q));
SELECT pg_temp.ok('and at least one midday draw was still open', (SELECT jsonb_array_length(late_draws) FROM b WHERE scope = 'midday') BETWEEN 1 AND (SELECT count(DISTINCT stream) - 1 FROM public.draw_cutoffs WHERE cutoff_et < TIME '16:00'));
SELECT pg_temp.ok('Evening set at 11:58 PM came after every draw it covers', (SELECT late AND after_draw FROM b WHERE scope = 'evening'));
-- the old test's case: a result stored before an on-time board does not make it late
INSERT INTO public.histories (date_et, jurisdiction, session, result_digits, comboset_sorted, created_at) SELECT d.t, 'FL', 'midday', '123', '123', (d.t + TIME '06:00') AT TIME ZONE 'America/New_York' FROM d;
SELECT pg_temp.ok('a result stored before an on-time board does not mark it late', (SELECT NOT (x->>'late')::boolean FROM jsonb_array_elements(public.console_today('00000000-0000-4000-8000-0000000000ff')->'boards') x WHERE x->>'scope' = 'allday'));
SELECT pg_temp.ok('a board not set yet is not late', (SELECT bool_and(NOT (x->>'late')::boolean) FROM jsonb_array_elements((SELECT public.console_today('00000000-0000-4000-8000-0000000000ff')->'boards')) x WHERE x->>'set_at' IS NULL) IS NOT FALSE);
SELECT pg_temp.ok('member_board_times no longer has after_results', pg_get_function_result('public.member_board_times()'::regprocedure) = 'TABLE(slate_date date, scope text, board_set_at timestamp with time zone, after_draw boolean, late_draws text[], no_marks boolean)');
SELECT set_config('test.uid', '00000000-0000-4000-8000-000000000001', false);
SELECT pg_temp.ok('member_board_times: the two boards after 8:31 AM, with the rule''s answer', (SELECT count(*) = 2 AND bool_and(scope <> 'allday') AND bool_or(after_draw) AND bool_and(cardinality(late_draws) > 0) FROM public.member_board_times()));
SELECT pg_temp.ok('member_board_times: closed to anon, open to a signed-in member', NOT has_function_privilege('anon', 'public.member_board_times()', 'EXECUTE') AND has_function_privilege('authenticated', 'public.member_board_times()', 'EXECUTE'));
SELECT pg_temp.ok('console_today: service role only', NOT has_function_privilege('authenticated', 'public.console_today(uuid)', 'EXECUTE') AND has_function_privilege('service_role', 'public.console_today(uuid)', 'EXECUTE'));
SELECT pg_temp.ok('the definition is written on the rule', obj_description('public.board_before_draw(timestamptz, date, text, text)'::regprocedure) LIKE '%visible in the app%Facebook posting or hand-off time never counts%');
