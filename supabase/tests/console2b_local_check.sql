-- CONSOLE-2 part B, checked on a THROWAWAY local Postgres only: sh scripts/sqlcheck/console2b.sh. Never on live: it writes made-up rows.
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
GRANT authenticated TO postgres; GRANT anon TO postgres; GRANT service_role TO postgres;
CREATE FUNCTION pg_temp.ok(p_name text, p_pass boolean) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN p_pass THEN 'PASS ' ELSE 'FAIL ' END || p_name $$;
CREATE FUNCTION pg_temp.try(q text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN EXECUTE q; RETURN 'OK'; EXCEPTION WHEN others THEN RETURN SQLSTATE || ' ' || SQLERRM; END $$;
CREATE FUNCTION pg_temp.today() RETURNS date LANGUAGE sql AS $$ SELECT (now() AT TIME ZONE 'America/New_York')::date $$;
\set op '''00000000-0000-4000-8000-0000000000ff'''
\set paid '''aaaaaaa1-0000-4000-8000-000000000001'''
\set week '''aaaaaaa2-0000-4000-8000-000000000002'''
INSERT INTO auth.users (id, email, created_at, last_sign_in_at, confirmation_sent_at, recovery_sent_at) VALUES
  (:op, 'op@x.test', now(), now(), now(), NULL), (:paid, 'paid@x.test', now(), now(), now(), NULL), (:week, 'week@x.test', now(), now(), now(), NULL),
  ('aaaaaaa3-0000-4000-8000-000000000003', 'typo@gmial.test', now(), NULL, now(), NULL),
  ('aaaaaaa4-0000-4000-8000-000000000004', 'old@x.test', now() - interval '3 days', NULL, now() - interval '3 days', now()),
  ('aaaaaaa5-0000-4000-8000-000000000005', 'older@x.test', now() - interval '3 days', NULL, now() - interval '3 days', NULL);
INSERT INTO public.internal_accounts VALUES (:op, 'operator');
INSERT INTO public.pro_entitlements (user_id, source, expires_at, created_by) VALUES (:paid, 'pass', now() + interval '9 days', 'x');
INSERT INTO public.pro_entitlements (user_id, source, expires_at, created_by) VALUES (:week, 'trial', now() + interval '3 days', 'x');
INSERT INTO public.marketing_reels (reel_date, kind, posted_at) VALUES (pg_temp.today(), 'a', now()), (pg_temp.today(), 'b', NULL), (pg_temp.today() - 1, 'a', now() - interval '2 days');
INSERT INTO public.member_support (user_id, topic, body, email, created_at, status, done_at) VALUES
  (:paid, 'pro', 'one', 'paid@x.test', now() - interval '2 hours', 'open', NULL), (:week, 'results', 'two', 'week@x.test', now() - interval '1 hour', 'done', now());
CREATE TEMP TABLE t AS SELECT public.console_today_more(:op) j;
SELECT pg_temp.ok('today: reels made today 2, handed off today 1', (j->'reels'->>'ready')::int = 2 AND (j->'reels'->>'posted')::int = 1) FROM t;
SELECT pg_temp.ok('today: accounts made 3, signed in 2; the operator is in neither', (j->'accounts'->>'made')::int = 3 AND (j->'accounts'->>'came')::int = 2) FROM t;
SELECT pg_temp.ok('today: waiting = a link sent today and never signed in, new account or old', (SELECT array_agg(w->>'email' ORDER BY w->>'email') FROM jsonb_array_elements(j->'waiting') w) = ARRAY['old@x.test', 'typo@gmial.test']) FROM t;
SELECT pg_temp.ok('today: one unread message', (j->>'unread')::int = 1) FROM t;
SELECT pg_temp.ok('counts: 14 days, newest first; of today''s 3: 2 came, 1 week, 1 Pro; a Pro week is not Pro', jsonb_array_length(j->'counts') = 14 AND j->'counts'->0->>'day' = pg_temp.today()::text
  AND j->'counts'->0 @> '{"made": 3, "came": 2, "week": 1, "pro": 1}') FROM t;
-- requests
SELECT pg_temp.ok('requests: newest first, with the plan beside each', (SELECT jsonb_agg(x->>'body') FROM jsonb_array_elements(public.console_support_list(:op)) x) = '["two", "one"]'
  AND public.console_support_list(:op)->0->>'pro_source' = 'trial' AND public.console_support_list(:op)->1->>'pro_source' = 'pass');
SELECT pg_temp.ok('requests: undo answers', public.console_support_undo(:op, 2) = '{"open": 2}');
SELECT pg_temp.ok('requests: undo opens it again and is logged; a second undo is refused', (SELECT status = 'open' AND done_at IS NULL FROM public.member_support WHERE id = 2)
  AND EXISTS (SELECT 1 FROM public.operator_log WHERE action = 'support_reopened' AND target = 'message #2') AND pg_temp.try($$SELECT public.console_support_undo('00000000-0000-4000-8000-0000000000ff', 2)$$) LIKE 'P0001%');
SELECT pg_temp.ok('requests: done still works after it', public.console_support_done(:op, 2) = '{"done": 2}');
-- import
INSERT INTO public.histories (date_et, jurisdiction, game, session, result_digits) VALUES (pg_temp.today() - 1, 'FL', 'Pick 3', 'midday', '123'), (pg_temp.today() - 1, 'ME,NH,VT', 'Pick 3', 'midday', '456'),
  (pg_temp.today() - 1, 'FL', 'Pick 3', 'evening', '789'), (pg_temp.today() - 2, 'FL', 'Pick 3', 'midday', '111'), (pg_temp.today() - 2, 'FL', 'Pick 3', 'evening', '222');
SELECT pg_temp.ok('import: nothing previewed yet = 0 of 3, no last, no held', public.console_import_more(:op) @> '{"proven": 0, "needed": 3, "days": [], "last": null, "held": [], "held_total": 0}');
SELECT public.console_import_preview_log(:op, pg_temp.today() - 1, 'midday', ARRAY['FL|Pick 3|123'], '{"FL": 1}', 0);
SELECT pg_temp.ok('import: half a day is not proven, and the missing row is counted', (j->>'proven')::int = 0 AND j->'days'->0->'parts'->0 @> '{"kept": 1, "stored": 2, "only_preview": 0, "only_stored": 1}') FROM (SELECT public.console_import_more(:op) j) x;
SELECT public.console_import_preview_log(:op, pg_temp.today() - 1, 'midday', ARRAY['ME,NH,VT|Pick 3|456', 'FL|Pick 3|123'], '{"FL": 1, "ME,NH,VT": 1}', 0);
SELECT public.console_import_preview_log(:op, pg_temp.today() - 1, 'evening', ARRAY['FL|Pick 3|789'], '{"FL": 1}', 2);
SELECT pg_temp.ok('import: both parts row for row = proven; a later preview replaces the first; the last one is kept with its new rows', (j->>'proven')::int = 1 AND (j->'days'->0->>'proven')::boolean AND j->'last' @> '{"session": "evening", "kept": 1, "held": 2, "new_rows": {"FL": 1}}') FROM (SELECT public.console_import_more(:op) j) x;
SELECT public.console_import_preview_log(:op, pg_temp.today() - 2, 'midday', ARRAY['FL|Pick 3|112'], '{}', 0), public.console_import_preview_log(:op, pg_temp.today() - 2, 'evening', ARRAY['FL|Pick 3|222'], '{}', 0);
SELECT pg_temp.ok('import: one digit different is not proven', (public.console_import_more(:op)->>'proven')::int = 1);
SELECT pg_temp.ok('import: text, an empty list, a future date and a bad part are refused', pg_temp.try($$SELECT public.console_import_preview_log('00000000-0000-4000-8000-0000000000ff', current_date - 1, 'midday', ARRAY['hello'], '{}', 0)$$) LIKE 'P0001%'
  AND pg_temp.try($$SELECT public.console_import_preview_log('00000000-0000-4000-8000-0000000000ff', current_date - 1, 'midday', '{}', '{}', 0)$$) LIKE 'P0001%'
  AND pg_temp.try($$SELECT public.console_import_preview_log('00000000-0000-4000-8000-0000000000ff', current_date + 2, 'midday', ARRAY['FL|Pick 3|123'], '{}', 0)$$) LIKE 'P0001%'
  AND pg_temp.try($$SELECT public.console_import_preview_log('00000000-0000-4000-8000-0000000000ff', current_date - 1, 'noon', ARRAY['FL|Pick 3|123'], '{}', 0)$$) LIKE 'P0001%');
INSERT INTO public.audit_logs (id, action, target, payload_meta, created_at) VALUES
  ('11111111-0000-4000-8000-000000000001', 'result_held', 'FL|d|midday|999', '{"row": {"jurisdiction": "FL", "date_et": "2026-12-16", "session": "midday", "result_digits": "999"}, "detail": "stored 123"}', now() - interval '2 hours'),
  ('11111111-0000-4000-8000-000000000002', 'result_held', 'FL|d|midday|999', '{"row": {"jurisdiction": "FL", "date_et": "2026-12-16", "session": "midday", "result_digits": "999"}, "detail": "stored 123"}', now() - interval '1 hour'),
  ('11111111-0000-4000-8000-000000000003', 'result_held', 'GA|d|midday|888', '{"row": {"jurisdiction": "GA", "date_et": "2026-12-16", "session": "midday", "result_digits": "888"}, "reason": "x"}', now());
SELECT pg_temp.ok('held: the same row held twice shows once', (public.console_import_more(:op)->>'held_total')::int = 2);
INSERT INTO public.audit_logs (action, target, payload_meta) VALUES ('result_hold_closed', 'x', '{"hold_ids": ["11111111-0000-4000-8000-000000000003"]}');
SELECT pg_temp.ok('held: one closed in Admin is gone from the list', (j->>'held_total')::int = 1 AND j->'held'->0 @> '{"state": "FL", "digits": "999", "detail": "stored 123"}') FROM (SELECT public.console_import_more(:op) j) x;
SELECT pg_temp.ok('import: no result row was written by any of it', (SELECT count(*) = 5 FROM public.histories));
-- doors
SELECT pg_temp.ok('not an operator: every door refused', bool_and(pg_temp.try(q) LIKE '42501%')) FROM unnest(ARRAY['SELECT public.console_today_more(gen_random_uuid())', 'SELECT public.console_support_list(gen_random_uuid())', 'SELECT public.console_support_undo(gen_random_uuid(), 1)',
  'SELECT public.console_import_more(gen_random_uuid())', $$SELECT public.console_import_preview_log(gen_random_uuid(), current_date, 'midday', ARRAY['FL|Pick 3|123'], '{}', 0)$$]) q;
SELECT pg_temp.ok('members and visitors: no door, no table', bool_and(NOT has_function_privilege(r, p.oid, 'EXECUTE')) AND NOT has_table_privilege('authenticated', 'public.console_import_previews', 'SELECT') AND NOT has_table_privilege('anon', 'public.console_import_previews', 'SELECT'))
  FROM pg_proc p, unnest(ARRAY['anon', 'authenticated']) r WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('console_today_more', 'console_support_list', 'console_support_undo', 'console_import_more', 'console_import_preview_log');
