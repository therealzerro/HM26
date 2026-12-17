-- PRO-WEEK-1, checked on a THROWAWAY local Postgres only (scripts/sqlcheck/run.sh). Never on live: it grants made-up accounts Pro.
-- sh scripts/sqlcheck/run.sh supabase/tests/pro_week_local_stubs.sql supabase/migrations/2026_12_17_pro_week_1.sql supabase/migrations/2026_12_17_pro_week_calendar_days.sql supabase/tests/pro_week_local_check.sql
\pset format unaligned
\pset tuples_only on
CREATE OR REPLACE FUNCTION pg_temp.ok(p_name text, p_pass boolean) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN p_pass THEN 'PASS ' ELSE 'FAIL ' END || p_name $$;
CREATE OR REPLACE FUNCTION pg_temp.try(q text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN EXECUTE q; RETURN 'OK'; EXCEPTION WHEN others THEN RETURN SQLSTATE || ' ' || SQLERRM; END $$;
-- a = Free, b = Facebook Pro, c = operator, d = test account, e = Free (signs in after the window), f = Free with an old lapsed Pro
INSERT INTO auth.users (id) VALUES ('aaaaaaaa-0000-4000-8000-000000000001'), ('bbbbbbbb-0000-4000-8000-000000000002'), ('cccccccc-0000-4000-8000-000000000003'),
  ('dddddddd-0000-4000-8000-000000000004'), ('eeeeeeee-0000-4000-8000-000000000005'), ('ffffffff-0000-4000-8000-000000000006');
INSERT INTO public.internal_accounts VALUES ('cccccccc-0000-4000-8000-000000000003', 'operator'), ('dddddddd-0000-4000-8000-000000000004', 'test');
INSERT INTO public.pro_entitlements (user_id, source, expires_at, created_by) VALUES ('bbbbbbbb-0000-4000-8000-000000000002', 'facebook', NULL, 'roster');
INSERT INTO public.pro_entitlements (user_id, source, starts_at, expires_at, created_by) VALUES ('ffffffff-0000-4000-8000-000000000006', 'admin', now() - interval '40 days', now() - interval '10 days', 'op');
\set op '''cccccccc-0000-4000-8000-000000000003'''
CREATE OR REPLACE FUNCTION pg_temp.signin(u text) RETURNS json LANGUAGE plpgsql AS $$ DECLARE j json; BEGIN PERFORM set_config('test.uid', u, false); SET LOCAL ROLE authenticated; j := public.member_access(); RESET ROLE; RETURN j; END $$;

SELECT pg_temp.ok('closed at first: window says not open', NOT (public.pro_week_window()->>'open')::boolean);
SELECT pg_temp.ok('outside the window: refused (no grant)', (pg_temp.signin('aaaaaaaa-0000-4000-8000-000000000001')->>'pro')::boolean = false
  AND NOT EXISTS (SELECT 1 FROM public.pro_entitlements WHERE source = 'trial'));
SELECT pg_temp.ok('open: no reason refused', pg_temp.try($$SELECT public.console_pro_week_set('cccccccc-0000-4000-8000-000000000003', true, '')$$) LIKE 'P0001 A reason%');
SELECT pg_temp.ok('open: not an operator refused', pg_temp.try($$SELECT public.console_pro_week_set('aaaaaaaa-0000-4000-8000-000000000001', true, 'launch')$$) LIKE '42501%');
SELECT pg_temp.ok('open: OK', pg_temp.try($$SELECT public.console_pro_week_set('cccccccc-0000-4000-8000-000000000003', true, 'launch offer')$$) = 'OK');
SELECT pg_temp.ok('window: open, ends 7 days later at 11:59 PM ET', (SELECT (public.pro_week_window()->>'open')::boolean
  AND (ends_at AT TIME ZONE 'America/New_York') = ((starts_at AT TIME ZONE 'America/New_York')::date + 7) + time '23:59' FROM public.pro_week_offer));
SELECT pg_temp.ok('open twice: refused', pg_temp.try($$SELECT public.console_pro_week_set('cccccccc-0000-4000-8000-000000000003', true, 'again')$$) LIKE 'P0001 The Pro week offer is already open%');
SELECT pg_temp.ok('logged', EXISTS (SELECT 1 FROM public.operator_log WHERE action = 'switch_changed' AND target = 'pro_week' AND reason = 'launch offer'));

CREATE TEMP TABLE sa AS SELECT pg_temp.signin('aaaaaaaa-0000-4000-8000-000000000001') AS j;
SELECT pg_temp.ok('Free in the window: Pro now, pro_week.until set', (SELECT (j->>'pro')::boolean AND (j->'pro_week'->>'until') IS NOT NULL FROM sa));
SELECT pg_temp.ok('7 calendar days: ends 11:59 PM ET on day 7 (Ledger 11:57 PM)', (SELECT expires_at = ((((starts_at AT TIME ZONE 'America/New_York')::date + 6) + time '23:59') AT TIME ZONE 'America/New_York') AND source = 'trial' AND created_by = 'pro_week'
  FROM public.pro_entitlements WHERE user_id = 'aaaaaaaa-0000-4000-8000-000000000001'));
\o /dev/null
SELECT pg_temp.signin('aaaaaaaa-0000-4000-8000-000000000001');
\o
SELECT pg_temp.ok('once per account: a second sign-in adds nothing', (SELECT count(*) = 1 FROM public.pro_entitlements WHERE user_id = 'aaaaaaaa-0000-4000-8000-000000000001'));
SELECT pg_temp.ok('Facebook Pro: no pro_week line', (SELECT pg_temp.signin('bbbbbbbb-0000-4000-8000-000000000002')->>'pro_week' IS NULL));
SELECT pg_temp.ok('Facebook Pro untouched (no trial)', (SELECT count(*) = 1 FROM public.pro_entitlements WHERE user_id = 'bbbbbbbb-0000-4000-8000-000000000002'));
SELECT pg_temp.ok('operator: not Pro', (SELECT (pg_temp.signin('cccccccc-0000-4000-8000-000000000003')->>'pro')::boolean = false));
SELECT pg_temp.ok('operator untouched', NOT EXISTS (SELECT 1 FROM public.pro_entitlements WHERE user_id = 'cccccccc-0000-4000-8000-000000000003'));
\o /dev/null
SELECT pg_temp.signin('dddddddd-0000-4000-8000-000000000004');
\o
SELECT pg_temp.ok('test account untouched', NOT EXISTS (SELECT 1 FROM public.pro_entitlements WHERE user_id = 'dddddddd-0000-4000-8000-000000000004'));
SELECT pg_temp.ok('old lapsed Pro: Pro now', (SELECT (pg_temp.signin('ffffffff-0000-4000-8000-000000000006')->>'pro')::boolean));
SELECT pg_temp.ok('old lapsed Pro: gets the week', EXISTS (SELECT 1 FROM public.pro_entitlements WHERE user_id = 'ffffffff-0000-4000-8000-000000000006' AND source = 'trial'));
SELECT pg_temp.ok('once ever, even if revoked', pg_temp.try($$INSERT INTO public.pro_entitlements (user_id, source, expires_at, status, created_by) VALUES ('aaaaaaaa-0000-4000-8000-000000000001', 'trial', now() + interval '1 day', 'revoked', 'x')$$) LIKE '23505%');

-- The end: move a's week into the past; is_pro stops counting it by itself.
UPDATE public.pro_entitlements SET starts_at = now() - interval '8 days', expires_at = now() - interval '1 day' WHERE user_id = 'aaaaaaaa-0000-4000-8000-000000000001' AND source = 'trial';
CREATE TEMP TABLE se AS SELECT pg_temp.signin('aaaaaaaa-0000-4000-8000-000000000001') AS j;
SELECT pg_temp.ok('ends at the end date: Free again, pro_week.ended set, no new week', (SELECT NOT (j->>'pro')::boolean AND (j->'pro_week'->>'ended') IS NOT NULL AND (j->'pro_week'->>'until') IS NULL FROM se)
  AND (SELECT count(*) = 1 FROM public.pro_entitlements WHERE user_id = 'aaaaaaaa-0000-4000-8000-000000000001'));
SELECT pg_temp.ok('nothing deleted at the end: the row stays', EXISTS (SELECT 1 FROM public.pro_entitlements WHERE user_id = 'aaaaaaaa-0000-4000-8000-000000000001' AND source = 'trial'));
-- Became paid: a Facebook row after the week.
INSERT INTO public.pro_entitlements (user_id, source, expires_at, created_by) VALUES ('aaaaaaaa-0000-4000-8000-000000000001', 'facebook', NULL, 'roster');
SELECT pg_temp.ok('paid Pro after the week: pro_week null (no ended line)', (SELECT pg_temp.signin('aaaaaaaa-0000-4000-8000-000000000001')->>'pro_week' IS NULL));
CREATE TEMP TABLE cw AS SELECT public.console_pro_week(:op) AS j;
SELECT pg_temp.ok('console counts: started 2, running 1, ended 1, paid 1', (SELECT (j->>'started')::int = 2 AND (j->>'running')::int = 1 AND (j->>'ended')::int = 1 AND (j->>'paid')::int = 1 FROM cw));
SELECT pg_temp.ok('console: counts only (no ids or emails)', (SELECT j::text !~ '[0-9a-f]{8}-[0-9a-f]{4}' AND j::text NOT LIKE '%@%' FROM cw));

\o /dev/null
SELECT pg_sleep(1.2);
\o
SELECT pg_temp.ok('close early: OK', pg_temp.try($$SELECT public.console_pro_week_set('cccccccc-0000-4000-8000-000000000003', false, 'close')$$) = 'OK');
SELECT pg_temp.ok('closed: window not open', NOT (public.pro_week_window()->>'open')::boolean);
SELECT pg_temp.ok('closed: a new Free sign-in is not Pro', (SELECT NOT (pg_temp.signin('eeeeeeee-0000-4000-8000-000000000005')->>'pro')::boolean));
SELECT pg_temp.ok('closed: a new Free sign-in gets nothing', NOT EXISTS (SELECT 1 FROM public.pro_entitlements WHERE user_id = 'eeeeeeee-0000-4000-8000-000000000005'));
SELECT pg_temp.ok('closed: a week already started keeps its end', (SELECT (pg_temp.signin('ffffffff-0000-4000-8000-000000000006')->>'pro')::boolean));
SELECT pg_temp.ok('signed out: member_access null', (SELECT set_config('test.uid', '', false) IS NOT NULL) AND public.member_access() IS NULL);
SET ROLE anon;
SELECT pg_temp.ok('anon: reads the window', pg_temp.try($$SELECT public.pro_week_window()$$) = 'OK');
SELECT pg_temp.ok('anon: cannot grant or set', pg_temp.try($$SELECT public.member_trial_grant()$$) LIKE '42501%' AND pg_temp.try($$SELECT public.console_pro_week_set('cccccccc-0000-4000-8000-000000000003', true, 'x')$$) LIKE '42501%');
RESET ROLE; SET ROLE authenticated;
SELECT pg_temp.ok('member: cannot set the window or read the table', pg_temp.try($$SELECT public.console_pro_week_set('cccccccc-0000-4000-8000-000000000003', true, 'xxx')$$) LIKE '42501%' AND pg_temp.try($$SELECT * FROM public.pro_week_offer$$) LIKE '42501%');
RESET ROLE; SET ROLE site_build;
SELECT pg_temp.ok('site_build: reads the window', pg_temp.try($$SELECT public.pro_week_window()$$) = 'OK');
RESET ROLE;
