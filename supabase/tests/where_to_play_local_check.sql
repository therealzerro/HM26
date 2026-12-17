-- LAUNCH-1 7b: the Where to play link, checked on a THROWAWAY local Postgres only (scripts/sqlcheck/run.sh). Never on live: it writes the row.
-- sh scripts/sqlcheck/run.sh supabase/migrations/2026_12_17_launch1_s7b_where_to_play.sql supabase/tests/where_to_play_local_check.sql
INSERT INTO public.internal_accounts VALUES ('00000000-0000-4000-8000-0000000000ff', 'operator');
CREATE FUNCTION pg_temp.try(p_sql text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN EXECUTE p_sql; RETURN 'OK'; EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE || ' ' || SQLERRM; END $$;
SELECT set_config('test.uid', '00000000-0000-4000-8000-0000000000b2', false);
SELECT 'member read while off' k, public.member_where_to_play() IS NULL ok;
SELECT 'not operator', pg_temp.try($q$SELECT public.console_where_to_play_set('00000000-0000-4000-8000-0000000000b2', 'https://play.example.com/', 'Where to play online', true, false, 'test')$q$);
SELECT 'no reason', pg_temp.try($q$SELECT public.console_where_to_play_set('00000000-0000-4000-8000-0000000000ff', 'https://play.example.com/', 'Where to play online', true, false, '')$q$);
SELECT 'http', pg_temp.try($q$SELECT public.console_where_to_play_set('00000000-0000-4000-8000-0000000000ff', 'http://play.example.com/', 'Where to play online', true, false, 'test')$q$);
SELECT 'own', pg_temp.try($q$SELECT public.console_where_to_play_set('00000000-0000-4000-8000-0000000000ff', 'https://join.hitmaster' || 'zk.com/x', 'Where to play online', true, false, 'test')$q$);
SELECT 'on without link', pg_temp.try($q$SELECT public.console_where_to_play_set('00000000-0000-4000-8000-0000000000ff', '', 'Where to play online', true, false, 'test')$q$);
SELECT 'good', pg_temp.try($q$SELECT public.console_where_to_play_set('00000000-0000-4000-8000-0000000000ff', 'https://play.example.com/go?ref=a1', 'Where to play online', true, true, 'partner')$q$);
SELECT 'member read while on', public.member_where_to_play();
SELECT 'log row', action, meta FROM public.operator_log;
SELECT set_config('test.uid', '', false);
SELECT 'signed out read', public.member_where_to_play() IS NULL;
SET ROLE anon; SELECT 'anon', pg_temp.try($q$SELECT public.member_where_to_play()$q$); RESET ROLE;
