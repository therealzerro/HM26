-- OPS-15 B: console TODAY, checked on a THROWAWAY local Postgres only (scripts/sqlcheck/run.sh). Never on live: it writes made-up rows.
-- sh scripts/sqlcheck/run.sh supabase/tests/console_today_local_stubs.sql supabase/migrations/2026_12_17_ops15b_console_today.sql supabase/tests/console_today_local_check.sql
\pset format unaligned
\pset tuples_only on
CREATE OR REPLACE FUNCTION pg_temp.ok(p_name text, p_pass boolean) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN p_pass THEN 'PASS ' ELSE 'FAIL ' END || p_name $$;
INSERT INTO public.internal_accounts VALUES ('00000000-0000-4000-8000-0000000000ff', 'operator');
-- made-up day: today ET, boards allday + midday set, midday imported for some states, one grading run
CREATE TEMP TABLE d AS SELECT (now() AT TIME ZONE 'America/New_York')::date AS t;
INSERT INTO public.adaptive_tracking (slate_date, scope, rank, posted_order, created_at)
  SELECT d.t, s, r, '123', now() - interval '5 hours' FROM d, unnest(ARRAY['allday', 'midday']) s, generate_series(1, 6) r;
INSERT INTO public.adaptive_tracking (slate_date, scope, rank, posted_order, created_at) SELECT d.t, 'evening', r, '123', now() FROM d, generate_series(1, 4) r;
INSERT INTO public.histories (date_et, jurisdiction, session, result_digits, comboset_sorted, created_at)
  SELECT d.t, x, 'midday', '456', '456', now() - interval '2 hours' FROM d, unnest(ARRAY['FL', 'GA', 'TX']) x;
INSERT INTO public.hit_detection_runs (date, run_at, error_count, errors) SELECT d.t, now() - interval '1 hour', 0, '{}' FROM d;
INSERT INTO public.hit_detection_runs (date, run_at, error_count, errors) SELECT d.t - 3, now() - interval '3 days', 2, ARRAY['scope evening: timeout'] FROM d;
INSERT INTO public.pro_claims (user_id, status) VALUES (gen_random_uuid(), 'pending'), (gen_random_uuid(), 'done');
CREATE TEMP TABLE o AS SELECT public.console_today('00000000-0000-4000-8000-0000000000ff') AS j;
SELECT pg_temp.ok('boards: allday and midday set, evening not whole', (SELECT j->'boards'->0->>'set_at' IS NOT NULL AND j->'boards'->1->>'set_at' IS NOT NULL AND j->'boards'->2->>'set_at' IS NULL FROM o));
SELECT pg_temp.ok('boards: not late (set before the results)', (SELECT (j->'boards'->1->>'late')::boolean = false FROM o));
SELECT pg_temp.ok('midday import: 3 rows, 3 states', (SELECT (j->'imports'->0->>'rows')::int = 3 AND (j->'imports'->0->>'states')::int = 3 AND j->'imports'->0->>'session' = 'midday' FROM o));
SELECT pg_temp.ok('midday: expected = streams with a midday cutoff', (SELECT (j->'imports'->0->>'expected')::int = (SELECT count(DISTINCT stream) FROM public.draw_cutoffs WHERE cutoff_et < '16:00' AND NOT ((SELECT extract(isodow FROM t) = 7 FROM d) AND no_sunday)) FROM o));
SELECT pg_temp.ok('midday: missing lists the others, not FL', (SELECT jsonb_array_length(j->'imports'->0->'missing') = (j->'imports'->0->>'expected')::int - 3 AND NOT (j->'imports'->0->'missing' ? 'FL') FROM o));
SELECT pg_temp.ok('TX midday has two draws: one row is odd', (SELECT j->'imports'->0->'odd' @> '[{"stream":"TX","n":1,"draws":2}]' FROM o));
SELECT pg_temp.ok('midday graded after the last row', (SELECT (j->'imports'->0->>'graded')::boolean FROM o));
SELECT pg_temp.ok('evening: no rows, not graded', (SELECT (j->'imports'->1->>'rows')::int = 0 AND NOT (j->'imports'->1->>'graded')::boolean FROM o));
SELECT pg_temp.ok('claims waiting = 1', (SELECT (j->>'claims')::int = 1 FROM o));
SELECT pg_temp.ok('no link or roster table: null, said "not counted yet"', (SELECT j->'links' = 'null'::jsonb AND j->'roster' = 'null'::jsonb FROM o));
SELECT pg_temp.ok('one fault, the grading run with errors', (SELECT jsonb_array_length(j->'faults') = 1 AND j->'faults'->0->>'what' = 'grading' FROM o));
-- a new result after the grading run: no longer graded
INSERT INTO public.histories (date_et, jurisdiction, session, result_digits, comboset_sorted, created_at) SELECT d.t, 'NY', 'midday', '789', '789', now() FROM d;
SELECT pg_temp.ok('a result after the run: midday not graded', (SELECT NOT (public.console_today('00000000-0000-4000-8000-0000000000ff')->'imports'->0->>'graded')::boolean));
-- a board set after a result of its part of the day: late
UPDATE public.adaptive_tracking SET created_at = now() WHERE scope = 'midday';
SELECT pg_temp.ok('board set after a result: late', (SELECT (public.console_today('00000000-0000-4000-8000-0000000000ff')->'boards'->1->>'late')::boolean));
-- link and roster tables present
CREATE TABLE public.sign_in_link_hours (hour timestamptz, n int); INSERT INTO public.sign_in_link_hours VALUES (date_trunc('hour', now()), 12);
CREATE TABLE public.pro_subscribers (email text, status text); INSERT INTO public.pro_subscribers VALUES ('a@x.test', 'active'), ('b@x.test', 'active'), ('c@x.test', 'ended');
INSERT INTO auth.users (id, email, last_sign_in_at) VALUES (gen_random_uuid(), 'A@x.test', now());
SELECT pg_temp.ok('links today 12 of 300', (SELECT (j->'links'->>'today')::int = 12 AND (j->'links'->>'cap')::int = 300 FROM (SELECT public.console_today('00000000-0000-4000-8000-0000000000ff') j) z));
SELECT pg_temp.ok('roster 1 of 2 signed in', (SELECT (j->'roster'->>'on_roster')::int = 2 AND (j->'roster'->>'signed_in')::int = 1 FROM (SELECT public.console_today('00000000-0000-4000-8000-0000000000ff') j) z));
-- not an operator
CREATE OR REPLACE FUNCTION pg_temp.refused(q text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN EXECUTE q; RETURN 'OK'; EXCEPTION WHEN others THEN RETURN SQLSTATE; END $$;
SELECT pg_temp.ok('not an operator: 42501', pg_temp.refused($$SELECT public.console_today(gen_random_uuid())$$) = '42501');
SET ROLE authenticated; SELECT pg_temp.ok('authenticated cannot call it', pg_temp.refused($$SELECT public.console_today('00000000-0000-4000-8000-0000000000ff')$$) = '42501'); RESET ROLE;
SET ROLE anon; SELECT pg_temp.ok('anon cannot call it', pg_temp.refused($$SELECT public.console_today('00000000-0000-4000-8000-0000000000ff')$$) = '42501'); RESET ROLE;
