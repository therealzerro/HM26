-- IMPORT-INC-1, checked on a THROWAWAY local Postgres only (scripts/sqlcheck/run.sh). Never on live: it writes results.
-- sh scripts/sqlcheck/run.sh supabase/tests/import_write_local_stubs.sql supabase/migrations/2026_12_17_ops15c_switches.sql supabase/migrations/2026_12_17_ops15d1_import_preview.sql supabase/migrations/2026_12_17_ops15d2_import_write_correct.sql supabase/migrations/2026_12_17_import_inc_1.sql supabase/tests/import_inc_local_check.sql
\pset format unaligned
\pset tuples_only on
CREATE OR REPLACE FUNCTION pg_temp.ok(p_name text, p_pass boolean) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN p_pass THEN 'PASS ' ELSE 'FAIL ' END || p_name $$;
CREATE OR REPLACE FUNCTION pg_temp.try(q text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN EXECUTE q; RETURN 'OK'; EXCEPTION WHEN others THEN RETURN SQLSTATE || ' ' || SQLERRM; END $$;
CREATE OR REPLACE FUNCTION pg_temp.w(p_rows text, p_held text, p_count int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.console_import_write('00000000-0000-4000-8000-0000000000ff', '2026-12-10', 'midday', p_rows::jsonb, p_held::jsonb, '[]'::jsonb, p_count, false, '') $$;
INSERT INTO public.internal_accounts VALUES ('00000000-0000-4000-8000-0000000000ff', 'operator');
UPDATE public.operator_switches SET is_on = true WHERE key = 'import_write';
CREATE TEMP TABLE r AS SELECT
  '[{"jurisdiction":"FL","game":"Pick 3","date_et":"2026-12-10","session":"midday","result_digits":"312"},{"jurisdiction":"TX","game":"Pick 3","date_et":"2026-12-10","session":"midday","result_digits":"045"}]'::text AS two,
  '[{"jurisdiction":"GA","game":"Cash 3","date_et":"2026-12-10","session":"midday","result_digits":"777"}]'::text AS ga;
CREATE TEMP TABLE snap AS SELECT 0 AS n;
SELECT pg_temp.ok('1. first paste (2 states): 2 written', (SELECT (pg_temp.w(two, '[]', 2)->>'written')::int = 2 FROM r));
CREATE TEMP TABLE after1 AS SELECT id, jurisdiction, result_digits, import_id, source FROM public.histories;
SELECT pg_temp.ok('2. the same paste again, no correction: not refused, 0 written', (SELECT (pg_temp.w(two, '[]', 2)->>'written')::int = 0 FROM r));
SELECT pg_temp.ok('3. ... and a third time: 0 written', (SELECT (pg_temp.w(two, '[]', 2)->>'written')::int = 0 FROM r));
SELECT pg_temp.ok('4. after three pastes the stored rows are exactly the first two, never rewritten (same ids, same import id)',
  (SELECT count(*) = 2 FROM public.histories) AND NOT EXISTS (SELECT 1 FROM public.histories h JOIN after1 a USING (id) WHERE h.import_id IS DISTINCT FROM a.import_id OR h.result_digits <> a.result_digits));
-- (a write and a count in one statement share one snapshot: the write goes first, on its own)
CREATE TEMP TABLE r5 AS SELECT pg_temp.w(ga, '[]', 1) AS j FROM r;
SELECT pg_temp.ok('5. a new state for the same draw, no correction: 1 written (an increment)', (SELECT (j->>'written')::int = 1 FROM r5) AND (SELECT count(*) = 3 FROM public.histories));
SELECT pg_temp.ok('6. nothing new and nothing held: zeros, no import record', (SELECT import_count FROM (SELECT count(*) AS import_count FROM public.imports) c) = (SELECT count(*) FROM public.imports)
  AND (pg_temp.w('[]', '[]', 0)->>'written')::int = 0 AND (pg_temp.w('[]', '[]', 0)->>'import_id') IS NULL);
CREATE TEMP TABLE before7 AS SELECT (SELECT count(*) FROM public.histories) h, (SELECT count(*) FROM public.audit_logs WHERE action = 'result_held') held;
CREATE TEMP TABLE r7 AS SELECT pg_temp.w('[]', '[{"row":{"jurisdiction":"FL","game":"Pick 3","date_et":"2026-12-10","session":"midday","result_digits":"999"},"reason":"over-max","detail":"already holds 312"}]', 0) AS j;
SELECT pg_temp.ok('7. a conflicting paste (held by the guard): writes nothing, the hold is recorded, the stored value stands',
  (SELECT (j->>'written')::int = 0 FROM r7)
  AND (SELECT count(*) FROM public.histories) = (SELECT h FROM before7)
  AND (SELECT count(*) FROM public.audit_logs WHERE action = 'result_held') = (SELECT held FROM before7) + 1
  AND (SELECT result_digits FROM public.histories WHERE jurisdiction = 'FL') = '312');
SELECT pg_temp.ok('8. count check still guards the preview', pg_temp.try($$SELECT pg_temp.w('[{"jurisdiction":"OH","game":"Pick 3","date_et":"2026-12-10","session":"midday","result_digits":"123"}]', '[]', 2)$$) LIKE 'P0001 The count changed%');
SELECT pg_temp.ok('9. write switch off: still refused', (SELECT pg_temp.try('UPDATE public.operator_switches SET is_on = false WHERE key = ''import_write''') = 'OK')
  AND pg_temp.try($$SELECT pg_temp.w('[]', '[]', 0)$$) LIKE 'P0001 The import write switch is off%');
