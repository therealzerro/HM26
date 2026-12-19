\set QUIET on
INSERT INTO auth.users(id, created_at, email_confirmed_at) VALUES ('00000000-0000-4000-8000-0000000000a1','2026-12-19 14:00+00',now()), ('00000000-0000-4000-8000-0000000000a2','2026-12-19 14:00+00',now()), ('00000000-0000-4000-8000-0000000000a3','2026-12-19 14:00+00',null), ('00000000-0000-4000-8000-0000000000ee','2026-12-19 14:00+00',now());
INSERT INTO public.member_signup_source VALUES ('00000000-0000-4000-8000-0000000000a1','af1219'), ('00000000-0000-4000-8000-0000000000a2','inv_0a1b2c3d'), ('00000000-0000-4000-8000-0000000000ee','af1219');
INSERT INTO public.web_leads(created_at, source_tag) VALUES ('2026-12-19 14:00+00','af1219'), ('2026-12-19 14:00+00',null), ('2026-12-01 14:00+00','af1201'), ('2026-12-20 04:30+00','af1219');
INSERT INTO public.pro_entitlements VALUES ('00000000-0000-4000-8000-0000000000a1','trial','2026-12-19 15:00+00'), ('00000000-0000-4000-8000-0000000000a2','admin','2026-12-19 15:00+00'), ('00000000-0000-4000-8000-0000000000ee','trial','2026-12-19 15:00+00');
INSERT INTO public.pro_subscribers VALUES ('2026-12-19',2.49),('2026-12-19',2.49),('2026-12-19',null),('2026-11-01',2.49);
CREATE OR REPLACE FUNCTION pg_temp.ok(t text, b boolean) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN b THEN 'pass  ' ELSE 'FAIL  ' END || t $$;
\pset tuples_only on
SELECT pg_temp.ok('the results view carries when a row was stored', (SELECT stored_at = '2026-12-18 18:00+00' FROM public.site_public_results));
CREATE TEMP TABLE got AS SELECT public.console_content('00000000-0000-0000-0000-000000000001', '2026-12-19', 14) AS j;
SELECT pg_temp.ok('one post''s code: sign-ups by Eastern day, the test account left out', (SELECT t - 'day' = '{"tag":"af1219","signups":2,"accounts":1,"weeks":1}' FROM got, jsonb_array_elements(j->'tags') t WHERE t->>'tag' = 'af1219'));
SELECT pg_temp.ok('an invite is one word: no invite code leaves the database', (SELECT j::text !~ 'inv_' AND (SELECT (t->>'accounts')::int FROM jsonb_array_elements(j->'tags') t WHERE t->>'tag' = 'invite') = 1 FROM got));
SELECT pg_temp.ok('a Pro week given by the operator is never a Pro week started', (SELECT sum((t->>'weeks')::int) = 1 FROM got, jsonb_array_elements(j->'tags') t));
SELECT pg_temp.ok('no source stored is counted as none; an unconfirmed account is not counted', (SELECT t->>'signups' = '1' AND t->>'accounts' = '0' FROM got, jsonb_array_elements(j->'tags') t WHERE t->>'tag' = ''));
SELECT pg_temp.ok('new paying comes from the roster rows, by day and stored price, in the span only', (SELECT jsonb_agg(p->'n' ORDER BY p->>'n') = '[1, 2]' FROM got, jsonb_array_elements(j->'paying') p));
SELECT pg_temp.ok('nothing in the answer is an address or an id', (SELECT j::text !~ '@|[0-9a-f]{8}-[0-9a-f]{4}' FROM got));
SELECT pg_temp.ok('a browser key cannot call it', NOT has_function_privilege('anon','public.console_content(uuid,date,integer)','execute') AND NOT has_function_privilege('authenticated','public.console_content(uuid,date,integer)','execute'));
SELECT pg_temp.ok('a browser key cannot read the view', NOT has_table_privilege('anon','public.site_public_results','select') AND has_table_privilege('site_build','public.site_public_results','select'));
DO $$ DECLARE why text := ''; BEGIN BEGIN PERFORM public.console_content('00000000-0000-4000-8000-0000000000a1'); EXCEPTION WHEN OTHERS THEN why := SQLERRM; END;
  IF why = 'not the operator' THEN RAISE WARNING 'pass  a member who is not an operator is refused'; ELSE RAISE EXCEPTION 'FAIL  open to a member'; END IF; END $$;
