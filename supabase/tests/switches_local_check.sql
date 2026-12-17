-- OPS-15 C: switches, checked on a THROWAWAY local Postgres only (scripts/sqlcheck/run.sh). Never on live: it changes switches.
-- sh scripts/sqlcheck/run.sh supabase/migrations/2026_12_17_ops15c_switches.sql supabase/tests/switches_local_check.sql
\pset format unaligned
\pset tuples_only on
CREATE OR REPLACE FUNCTION pg_temp.ok(p_name text, p_pass boolean) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN p_pass THEN 'PASS ' ELSE 'FAIL ' END || p_name $$;
CREATE OR REPLACE FUNCTION pg_temp.try(q text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN EXECUTE q; RETURN 'OK'; EXCEPTION WHEN others THEN RETURN SQLSTATE || ' ' || SQLERRM; END $$;
INSERT INTO public.internal_accounts VALUES ('00000000-0000-4000-8000-0000000000ff', 'operator');
\set op '''00000000-0000-4000-8000-0000000000ff'''
SELECT pg_temp.ok('five switches, all off', (SELECT count(*) = 5 AND bool_and(NOT is_on) FROM public.operator_switches));
SELECT pg_temp.ok('order as listed', (SELECT public.console_switches(:op)->'rows'->0->>'key' = 'fb_site_link' AND public.console_switches(:op)->'rows'->4->>'key' = 'import_write'));
SELECT pg_temp.ok('links_today null without its table', (SELECT public.console_switches(:op)->'links_today' = 'null'::jsonb));
SELECT pg_temp.ok('no reason: refused', pg_temp.try($$SELECT public.console_switch_set('00000000-0000-4000-8000-0000000000ff', 'payments', true, true, '')$$) LIKE 'P0001 A reason%');
SELECT pg_temp.ok('on without a passed check: refused', pg_temp.try($$SELECT public.console_switch_set('00000000-0000-4000-8000-0000000000ff', 'payments', true, false, 'test')$$) LIKE 'P0001 The switch stays off%');
SELECT pg_temp.ok('unknown switch: refused', pg_temp.try($$SELECT public.console_switch_set('00000000-0000-4000-8000-0000000000ff', 'engine', true, true, 'test')$$) LIKE 'P0001 No such%');
SELECT pg_temp.ok('already off: refused', pg_temp.try($$SELECT public.console_switch_set('00000000-0000-4000-8000-0000000000ff', 'payments', false, false, 'test')$$) LIKE 'P0001 The switch is already off%');
SELECT pg_temp.ok('on with a passed check', pg_temp.try($$SELECT public.console_switch_set('00000000-0000-4000-8000-0000000000ff', 'join_link', true, true, 'launch')$$) = 'OK');
SELECT pg_temp.ok('switch_on reads it', public.switch_on('join_link') AND NOT public.switch_on('payments') AND NOT public.switch_on('nope'));
SELECT pg_temp.ok('logged with reason, was and on', (SELECT count(*) = 1 FROM public.operator_log WHERE action = 'switch_changed' AND target = 'join_link' AND reason = 'launch' AND meta = '{"on": true, "was": false}'));
SELECT pg_temp.ok('off is never refused for a check', pg_temp.try($$SELECT public.console_switch_set('00000000-0000-4000-8000-0000000000ff', 'join_link', false, false, 'back off')$$) = 'OK');
SELECT pg_temp.ok('changed_by is the console account tag', (SELECT changed_by = 'console:00000000' FROM public.operator_switches WHERE key = 'join_link'));
SELECT pg_temp.ok('not an operator: 42501', pg_temp.try($$SELECT public.console_switch_set(gen_random_uuid(), 'join_link', false, false, 'xxx')$$) LIKE '42501%');
CREATE TABLE public.sign_in_link_hours (hour timestamptz, n int); INSERT INTO public.sign_in_link_hours VALUES (date_trunc('hour', now()), 7);
SELECT pg_temp.ok('links_today read when its table exists', (SELECT (public.console_switches(:op)->>'links_today')::int = 7));
SET ROLE authenticated;
SELECT pg_temp.ok('authenticated: table closed', pg_temp.try($$SELECT * FROM public.operator_switches$$) LIKE '42501%');
SELECT pg_temp.ok('authenticated: switch_on closed', pg_temp.try($$SELECT public.switch_on('payments')$$) LIKE '42501%');
SELECT pg_temp.ok('authenticated: set closed', pg_temp.try($$SELECT public.console_switch_set('00000000-0000-4000-8000-0000000000ff', 'payments', false, false, 'xxx')$$) LIKE '42501%');
RESET ROLE; SET ROLE anon;
SELECT pg_temp.ok('anon: table closed', pg_temp.try($$UPDATE public.operator_switches SET is_on = true$$) LIKE '42501%');
RESET ROLE;
