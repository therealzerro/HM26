-- OPS-15 E: member requests, checked on a THROWAWAY local Postgres only (scripts/sqlcheck/run.sh). Never on live: it deletes made-up accounts.
-- sh scripts/sqlcheck/run.sh supabase/tests/member_requests_local_stubs.sql supabase/migrations/2026_12_17_ops15e_member_requests.sql supabase/tests/member_requests_local_check.sql
\pset format unaligned
\pset tuples_only on
CREATE OR REPLACE FUNCTION pg_temp.ok(p_name text, p_pass boolean) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN p_pass THEN 'PASS ' ELSE 'FAIL ' END || p_name $$;
CREATE OR REPLACE FUNCTION pg_temp.try(q text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN EXECUTE q; RETURN 'OK'; EXCEPTION WHEN others THEN RETURN SQLSTATE || ' ' || SQLERRM; END $$;
INSERT INTO auth.users (id, email, created_at, last_sign_in_at) VALUES
  ('00000000-0000-4000-8000-0000000000ff', 'op@x.test', now(), now()),
  ('abcdef01-0000-4000-8000-000000000001', 'Member@X.test', '2026-11-20', now() - interval '1 day'),
  ('bbbbbbb2-0000-4000-8000-000000000002', 'other@x.test', now(), now());
INSERT INTO public.internal_accounts VALUES ('00000000-0000-4000-8000-0000000000ff', 'operator');
INSERT INTO public.profiles VALUES ('abcdef01-0000-4000-8000-000000000001', 'FL', now()), ('bbbbbbb2-0000-4000-8000-000000000002', 'GA', now());
INSERT INTO public.pro_entitlements (user_id, source, status, expires_at) VALUES ('abcdef01-0000-4000-8000-000000000001', 'facebook', 'active', now() + interval '9 days');
INSERT INTO public.pro_claims VALUES ('abcdef01-0000-4000-8000-000000000001', 'done', 'Some Name');
INSERT INTO public.member_signup_source VALUES ('abcdef01-0000-4000-8000-000000000001', 'fbreel');
INSERT INTO public.member_signal_checks VALUES ('abcdef01-0000-4000-8000-000000000001', current_date, 1);
INSERT INTO public.orders (user_id) VALUES ('abcdef01-0000-4000-8000-000000000001');
INSERT INTO public.member_plays VALUES ('abcdef01-0000-4000-8000-000000000001', '123'), ('abcdef01-0000-4000-8000-000000000001', '456'), ('bbbbbbb2-0000-4000-8000-000000000002', '789');
INSERT INTO public.member_play_prefs VALUES ('abcdef01-0000-4000-8000-000000000001', true);
INSERT INTO public.web_leads (email, source_page) VALUES ('member@x.test', 'join'), ('list@x.test', 'site_home');
\set op '''00000000-0000-4000-8000-0000000000ff'''
CREATE TEMP TABLE pg AS SELECT public.console_member_page(:op, 'member@x.test') AS j;
SELECT pg_temp.ok('E3 page: tier pro, source, state, seen, Pro history', (SELECT j->>'tier' = 'pro' AND j->>'source' = 'fbreel' AND j->>'state' = 'FL' AND j->>'account' = 'ABCDEF01'
  AND j->>'first_seen' IS NOT NULL AND j->>'last_seen' IS NOT NULL AND jsonb_array_length(j->'pro_history') = 1 FROM pg));
SELECT pg_temp.ok('E3 page: list row and every personal table counted', (SELECT (j->'list'->>'id') IS NOT NULL AND j->'stored' = '{"orders": 1, "profiles": 1, "web_leads": 1, "pro_claims": 1, "member_plays": 2, "pro_entitlements": 1, "member_play_prefs": 1, "member_signal_checks": 1, "member_signup_source": 1}'::jsonb FROM pg));
SELECT pg_temp.ok('E3 by account id too', (public.console_member_page(:op, 'abcdef01')->>'email') = 'Member@X.test');
SELECT pg_temp.ok('E3 unknown: found false', NOT (public.console_member_page(:op, 'nobody@x.test')->>'found')::boolean);
SELECT pg_temp.ok('E1 no reason: refused', pg_temp.try($$SELECT public.console_member_delete('00000000-0000-4000-8000-0000000000ff', 'member@x.test', 'ABCDEF01', '')$$) LIKE 'P0001 A reason%');
SELECT pg_temp.ok('E1 wrong confirm: refused, nothing deleted', pg_temp.try($$SELECT public.console_member_delete('00000000-0000-4000-8000-0000000000ff', 'member@x.test', 'ABCDEF02', 'asked by email')$$) LIKE 'P0001 Type the account id ABCDEF01%'
  AND (SELECT count(*) = 3 FROM auth.users));
SELECT pg_temp.ok('E1 operator account: refused', pg_temp.try($$SELECT public.console_member_delete('00000000-0000-4000-8000-0000000000ff', 'op@x.test', '00000000', 'test')$$) LIKE 'P0001 That is an operator%');
SELECT pg_temp.ok('E1 delete: OK', pg_temp.try($$SELECT public.console_member_delete('00000000-0000-4000-8000-0000000000ff', 'member@x.test', 'abcdef01', 'asked by email')$$) = 'OK');
SELECT pg_temp.ok('E1 account and every personal row gone', NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'Member@X.test')
  AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE home_stream = 'FL') AND NOT EXISTS (SELECT 1 FROM public.pro_entitlements) AND NOT EXISTS (SELECT 1 FROM public.pro_claims)
  AND NOT EXISTS (SELECT 1 FROM public.member_signup_source) AND NOT EXISTS (SELECT 1 FROM public.member_signal_checks) AND NOT EXISTS (SELECT 1 FROM public.orders)
  AND NOT EXISTS (SELECT 1 FROM public.member_play_prefs) AND (SELECT count(*) = 1 FROM public.member_plays) AND NOT EXISTS (SELECT 1 FROM public.web_leads WHERE email = 'member@x.test'));
SELECT pg_temp.ok('E1 the other member untouched', (SELECT count(*) = 1 FROM public.member_plays WHERE digits = '789') AND EXISTS (SELECT 1 FROM public.web_leads WHERE email = 'list@x.test'));
SELECT pg_temp.ok('E1 counts kept: one tally row, no id or email', (SELECT count(*) = 1 AND bool_and(was_pro AND home_stream = 'FL' AND source_tag = 'fbreel' AND joined_month = '2026-11-01') FROM public.member_deletions));
SELECT pg_temp.ok('E1 logged with the tag and the reason, no email', (SELECT count(*) = 1 FROM public.operator_log WHERE action = 'member_deleted' AND target = 'ABCDEF01' AND reason = 'asked by email' AND meta::text NOT LIKE '%@%'));
CREATE TEMP TABLE lf AS SELECT public.console_list_find(:op, ' LIST@x.test ') AS j;
SELECT pg_temp.ok('E2 find by email', (SELECT (j->>'found')::boolean AND j->>'email' = 'list@x.test' FROM lf));
SELECT pg_temp.ok('E2 no reason: refused', pg_temp.try(format($$SELECT public.console_list_remove('00000000-0000-4000-8000-0000000000ff', %s, 'unsubscribe', '')$$, (SELECT j->>'id' FROM lf))) LIKE 'P0001 A reason%');
SELECT pg_temp.ok('E2 unsubscribe: OK', pg_temp.try(format($$SELECT public.console_list_remove('00000000-0000-4000-8000-0000000000ff', %s, 'unsubscribe', 'asked')$$, (SELECT j->>'id' FROM lf))) = 'OK');
SELECT pg_temp.ok('E2 unsubscribed row kept', (SELECT unsubscribed_at IS NOT NULL FROM public.web_leads WHERE email = 'list@x.test'));
SELECT pg_temp.ok('E2 delete: OK', pg_temp.try(format($$SELECT public.console_list_remove('00000000-0000-4000-8000-0000000000ff', %s, 'delete', 'asked to delete')$$, (SELECT j->>'id' FROM lf))) = 'OK');
SELECT pg_temp.ok('E2 deleted row gone', NOT EXISTS (SELECT 1 FROM public.web_leads WHERE email = 'list@x.test'));
SELECT pg_temp.ok('E2 again: not on the list', pg_temp.try(format($$SELECT public.console_list_remove('00000000-0000-4000-8000-0000000000ff', %s, 'delete', 'again')$$, (SELECT j->>'id' FROM lf))) LIKE 'P0001 That address is not on the list%');
SELECT pg_temp.ok('E2 logged by row number, no email', (SELECT count(*) = 2 AND bool_and(target LIKE 'list #%' AND target NOT LIKE '%@%') FROM public.operator_log WHERE action IN ('list_unsubscribed', 'list_deleted')));
SELECT pg_temp.ok('not an operator: 42501', pg_temp.try($$SELECT public.console_member_page(gen_random_uuid(), 'other@x.test')$$) LIKE '42501%');
SET ROLE authenticated;
SELECT pg_temp.ok('authenticated: delete closed', pg_temp.try($$SELECT public.console_member_delete('00000000-0000-4000-8000-0000000000ff', 'other@x.test', 'BBBBBBB2', 'xxx')$$) LIKE '42501%');
SELECT pg_temp.ok('authenticated: tally closed', pg_temp.try($$SELECT * FROM public.member_deletions$$) LIKE '42501%');
RESET ROLE; SET ROLE anon;
SELECT pg_temp.ok('anon: list remove closed', pg_temp.try($$SELECT public.console_list_remove('00000000-0000-4000-8000-0000000000ff', 1, 'delete', 'xxx')$$) LIKE '42501%');
RESET ROLE;
