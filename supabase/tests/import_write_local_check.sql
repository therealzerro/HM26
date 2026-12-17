-- OPS-15 D2 + D3, checked on a THROWAWAY local Postgres only (scripts/sqlcheck/run.sh). Never on live: it writes results.
-- sh scripts/sqlcheck/run.sh supabase/tests/import_write_local_stubs.sql supabase/migrations/2026_12_17_ops15c_switches.sql supabase/migrations/2026_12_17_ops15d1_import_preview.sql supabase/migrations/2026_12_17_ops15d2_import_write_correct.sql supabase/tests/import_write_local_check.sql
\pset format unaligned
\pset tuples_only on
CREATE OR REPLACE FUNCTION pg_temp.ok(p_name text, p_pass boolean) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN p_pass THEN 'PASS ' ELSE 'FAIL ' END || p_name $$;
CREATE OR REPLACE FUNCTION pg_temp.try(q text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN EXECUTE q; RETURN 'OK'; EXCEPTION WHEN others THEN RETURN SQLSTATE || ' ' || SQLERRM; END $$;
INSERT INTO public.internal_accounts VALUES ('00000000-0000-4000-8000-0000000000ff', 'operator');
CREATE TEMP TABLE w AS SELECT $$SELECT public.console_import_write('00000000-0000-4000-8000-0000000000ff', '2026-12-10', 'midday',
  '[{"jurisdiction":"FL","game":"Pick 3","date_et":"2026-12-10","session":"midday","result_digits":"312"},{"jurisdiction":"TX","game":"Pick 3","date_et":"2026-12-10","session":"midday","result_digits":"045"}]',
  '[{"row":{"jurisdiction":"GA","game":"Cash 3","date_et":"2026-12-10","session":"midday","result_digits":"777"},"reason":"over-max","detail":"x"}]',
  '[{"jurisdiction":"MD","game":"Pick 3","date_et":"2026-12-10","session":"midday","result_digits":"111"}]', 2, false, '')$$ AS q;
SELECT pg_temp.ok('switch off: refused, nothing written', (SELECT pg_temp.try(q) LIKE 'P0001 The import write switch is off%' FROM w) AND NOT EXISTS (SELECT 1 FROM public.histories));
SELECT pg_temp.ok('preview read says write off', NOT (public.console_import_stored('00000000-0000-4000-8000-0000000000ff', '2026-12-10')->>'write_on')::boolean);
UPDATE public.operator_switches SET is_on = true WHERE key = 'import_write';
SELECT pg_temp.ok('preview read says write on', (public.console_import_stored('00000000-0000-4000-8000-0000000000ff', '2026-12-10')->>'write_on')::boolean);
SELECT pg_temp.ok('count changed: refused', pg_temp.try(replace((SELECT q FROM w), ', 2, false', ', 3, false')) LIKE 'P0001 The count changed%');
SELECT pg_temp.ok('a row for another draw: refused', pg_temp.try(replace((SELECT q FROM w), '"date_et":"2026-12-10","session":"midday","result_digits":"045"', '"date_et":"2026-12-09","session":"midday","result_digits":"045"')) LIKE 'P0001 A row is not for this draw%');
SELECT pg_temp.ok('first import: OK', (SELECT pg_temp.try(q) = 'OK' FROM w));
SELECT pg_temp.ok('two rows stored, source and import id set, comboset sorted', (SELECT count(*) = 2 AND bool_and(source = 'lotterypost_manual' AND import_id IS NOT NULL) FROM public.histories)
  AND (SELECT comboset_sorted = '{1,2,3}' FROM public.histories WHERE jurisdiction = 'FL'));
SELECT pg_temp.ok('imports row completed', (SELECT count(*) = 1 AND bool_and(status = 'completed' AND type = 'ledger' AND scope = 'midday' AND counts = 2) FROM public.imports));
SELECT pg_temp.ok('held row logged as result_held, import_ledger logged', (SELECT count(*) FILTER (WHERE action = 'result_held') = 1 AND count(*) FILTER (WHERE action = 'import_ledger') = 1 FROM public.audit_logs));
SELECT pg_temp.ok('operator_log results_imported', (SELECT count(*) = 1 FROM public.operator_log WHERE action = 'results_imported' AND target = '2026-12-10|midday' AND (meta->>'rows')::int = 2));
SELECT pg_temp.ok('Maryland skipped while its table is missing', (SELECT (meta->>'page_only')::int = 0 FROM public.operator_log WHERE action = 'results_imported'));
SELECT pg_temp.ok('second import, no correction: refused', (SELECT pg_temp.try(q) LIKE 'P0001 Results for this draw are already in (2 rows)%' FROM w));
SELECT pg_temp.ok('second import, correction, no reason: refused', pg_temp.try(replace((SELECT q FROM w), ', 2, false', ', 2, true')) LIKE 'P0001 A reason is required%');
SELECT pg_temp.ok('second import, correction with reason: OK, no duplicate rows', pg_temp.try(replace(replace((SELECT q FROM w), ', 2, false', ', 2, true'), ', '''')', ', ''late fix'')')) = 'OK'
  AND (SELECT count(*) = 2 FROM public.histories));
SELECT pg_temp.ok('writes nothing to boards', NOT EXISTS (SELECT 1 FROM public.adaptive_tracking));
-- D3
INSERT INTO public.adaptive_tracking (slate_date, scope, rank, posted_order, hit_box, hit_straight) VALUES ('2026-12-10', 'midday', 1, '312', true, true), ('2026-12-10', 'allday', 2, '999', false, false);
CREATE TEMP TABLE f AS SELECT public.console_result_find('00000000-0000-4000-8000-0000000000ff', 'fl', '2026-12-10') AS j;
SELECT pg_temp.ok('find: one FL row, the day, two board rows', (SELECT jsonb_array_length(j->'rows') = 1 AND jsonb_array_length(j->'day') = 2 AND jsonb_array_length(j->'boards') = 2 FROM f));
CREATE TEMP TABLE fid AS SELECT (j->'rows'->0->>'id')::uuid AS id FROM f;
SELECT pg_temp.ok('correct: no reason refused', pg_temp.try(format($$SELECT public.console_result_correct('00000000-0000-4000-8000-0000000000ff', %L, '312', '321', '')$$, (SELECT id FROM fid))) LIKE 'P0001 A reason%');
SELECT pg_temp.ok('correct: stale old value refused', pg_temp.try(format($$SELECT public.console_result_correct('00000000-0000-4000-8000-0000000000ff', %L, '999', '321', 'typo')$$, (SELECT id FROM fid))) LIKE 'P0001 That result changed%');
SELECT pg_temp.ok('correct: bad digits refused', pg_temp.try(format($$SELECT public.console_result_correct('00000000-0000-4000-8000-0000000000ff', %L, '312', '32', 'typo')$$, (SELECT id FROM fid))) LIKE 'P0001 A result is exactly%');
SELECT pg_temp.ok('correct: OK', pg_temp.try(format($$SELECT public.console_result_correct('00000000-0000-4000-8000-0000000000ff', %L, '312', '321', 'typo on the page')$$, (SELECT id FROM fid))) = 'OK');
SELECT pg_temp.ok('corrected row: digits, comboset, discrepancy note', (SELECT result_digits = '321' AND comboset_sorted = '{1,2,3}' AND discrepancy LIKE '%corrected 312 -> 321' FROM public.histories WHERE id = (SELECT id FROM fid)));
SELECT pg_temp.ok('correction logged twice (audit + operator)', (SELECT count(*) = 1 FROM public.audit_logs WHERE action = 'result_corrected') AND (SELECT count(*) = 1 FROM public.operator_log WHERE action = 'result_corrected' AND reason = 'typo on the page'));
SELECT pg_temp.ok('board grades untouched by the correction itself', (SELECT bool_and(hit_straight) FROM public.adaptive_tracking WHERE scope = 'midday'));
UPDATE public.operator_switches SET is_on = false WHERE key = 'import_write';
SELECT pg_temp.ok('switch off: correction refused', pg_temp.try(format($$SELECT public.console_result_correct('00000000-0000-4000-8000-0000000000ff', %L, '321', '312', 'back')$$, (SELECT id FROM fid))) LIKE 'P0001 The import write switch is off%');
SELECT pg_temp.ok('not an operator: 42501', pg_temp.try($$SELECT public.console_result_find(gen_random_uuid(), 'FL', '2026-12-10')$$) LIKE '42501%');
SELECT q AS wq FROM w \gset
SET ROLE authenticated;
SELECT pg_temp.ok('authenticated: write closed', pg_temp.try(:'wq') LIKE '42501%');
SELECT pg_temp.ok('authenticated: correct closed', pg_temp.try($$SELECT public.console_result_correct('00000000-0000-4000-8000-0000000000ff', gen_random_uuid(), '1', '2', 'xxx')$$) LIKE '42501%');
RESET ROLE; SET ROLE anon;
SELECT pg_temp.ok('anon: find closed', pg_temp.try($$SELECT public.console_result_find('00000000-0000-4000-8000-0000000000ff', 'FL', '2026-12-10')$$) LIKE '42501%');
RESET ROLE;
