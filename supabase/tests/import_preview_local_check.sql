-- OPS-15 D1: console_import_stored, checked on a THROWAWAY local Postgres only (scripts/sqlcheck/run.sh). Never on live: it writes made-up rows.
-- sh scripts/sqlcheck/run.sh supabase/tests/import_preview_local_stubs.sql supabase/migrations/2026_12_17_ops15d1_import_preview.sql supabase/tests/import_preview_local_check.sql
\pset format unaligned
\pset tuples_only on
CREATE OR REPLACE FUNCTION pg_temp.ok(p_name text, p_pass boolean) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN p_pass THEN 'PASS ' ELSE 'FAIL ' END || p_name $$;
CREATE OR REPLACE FUNCTION pg_temp.try(q text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN EXECUTE q; RETURN 'OK'; EXCEPTION WHEN others THEN RETURN SQLSTATE || ' ' || SQLERRM; END $$;
INSERT INTO public.internal_accounts VALUES ('00000000-0000-4000-8000-0000000000ff', 'operator');
INSERT INTO public.histories (date_et, jurisdiction, game, session, result_digits, comboset_sorted) VALUES
  ('2026-12-10', 'FL', 'Pick 3', 'midday', '123', '{1,2,3}'), ('2026-12-10', 'FL', 'Pick 3', 'evening', '456', '{4,5,6}'),
  ('2026-12-10', NULL, NULL, 'midday', '999', '{9,9,9}'), ('2026-12-11', 'GA', 'Cash 3', 'midday', '777', '{7,7,7}');
SELECT pg_temp.ok('two state rows for the date, the national row left out', (SELECT jsonb_array_length(public.console_import_stored('00000000-0000-4000-8000-0000000000ff', '2026-12-10')->'rows') = 2));
SELECT pg_temp.ok('row carries the fields the guard reads', (SELECT public.console_import_stored('00000000-0000-4000-8000-0000000000ff', '2026-12-10')->'rows' @> '[{"jurisdiction":"FL","game":"Pick 3","session":"midday","result_digits":"123"}]'));
SELECT pg_temp.ok('guard on with no switch row', (SELECT (public.console_import_stored('00000000-0000-4000-8000-0000000000ff', '2026-12-10')->>'guard_on')::boolean));
INSERT INTO public.audit_logs (action, payload_meta, created_at) VALUES ('result_guard_switch', '{"on": false}', now() - interval '1 day');
SELECT pg_temp.ok('guard off when the newest switch row says off', (SELECT NOT (public.console_import_stored('00000000-0000-4000-8000-0000000000ff', '2026-12-10')->>'guard_on')::boolean));
INSERT INTO public.audit_logs (action, payload_meta) VALUES ('result_guard_switch', '{"on": true}');
SELECT pg_temp.ok('guard on again with a newer on row', (SELECT (public.console_import_stored('00000000-0000-4000-8000-0000000000ff', '2026-12-10')->>'guard_on')::boolean));
SELECT pg_temp.ok('a far future date is refused', pg_temp.try($$SELECT public.console_import_stored('00000000-0000-4000-8000-0000000000ff', '2030-01-01')$$) LIKE 'P0001 Choose a date%');
SELECT pg_temp.ok('writes nothing (read twice, same counts)', (SELECT count(*) = 4 FROM public.histories) AND (SELECT count(*) = 2 FROM public.audit_logs));
SELECT pg_temp.ok('not an operator: 42501', pg_temp.try($$SELECT public.console_import_stored(gen_random_uuid(), '2026-12-10')$$) LIKE '42501%');
SET ROLE authenticated; SELECT pg_temp.ok('authenticated cannot call it', pg_temp.try($$SELECT public.console_import_stored('00000000-0000-4000-8000-0000000000ff', '2026-12-10')$$) LIKE '42501%'); RESET ROLE;
SET ROLE anon; SELECT pg_temp.ok('anon cannot call it', pg_temp.try($$SELECT public.console_import_stored('00000000-0000-4000-8000-0000000000ff', '2026-12-10')$$) LIKE '42501%'); RESET ROLE;
