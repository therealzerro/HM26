-- P1 checks. Each step in its own transaction, so now() moves.
\set ON_ERROR_STOP 1
CREATE OR REPLACE FUNCTION pg_temp.chk(ok boolean, what text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN IF ok IS NOT TRUE THEN RAISE EXCEPTION 'P1 check failed: %', what; END IF; RETURN NULL; END $$;
CREATE OR REPLACE FUNCTION pg_temp.d() RETURNS date LANGUAGE sql AS $$ SELECT (now() AT TIME ZONE 'America/New_York')::date $$;
CREATE OR REPLACE FUNCTION pg_temp.u(n int) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-4000-8000-00000000000' || n)::uuid $$;
CREATE OR REPLACE FUNCTION pg_temp.tk() RETURNS uuid LANGUAGE sql AS $$ SELECT ticket FROM public.list_mail_teasers WHERE mail = 'P1' $$;
\o /dev/null
TRUNCATE public.list_mail_sends, public.list_mail_stops, public.list_mail_teasers, public.web_leads CASCADE; DELETE FROM public.adaptive_tracking;
SELECT pg_temp.chk((SELECT NOT is_on FROM operator_switches WHERE key = 'mail_p1'), 'the switch starts off');
SELECT pg_temp.chk(console_switches('00000000-0000-0000-0000-000000000001')::text LIKE '%"mail_p1"%' AND (console_switches('00000000-0000-0000-0000-000000000001') -> 'mail_tested') ? 'P1', 'the console lists it and its test');
INSERT INTO auth.users (id, email, email_confirmed_at) SELECT pg_temp.u(n), 'p' || n || '@x.com', now() FROM generate_series(1, 6) n;
INSERT INTO auth.users (id, email, email_confirmed_at) SELECT pg_temp.u(7), 'test@x.com', now() WHERE NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'test@x.com');
INSERT INTO pro_entitlements (user_id, source, status, starts_at) SELECT pg_temp.u(n), 'facebook', 'active', now() FROM generate_series(1, 5) n;   -- 6 is Free
-- the member's own switch
SET t.uid = '00000000-0000-4000-8000-000000000001';
SELECT pg_temp.chk(member_p1() = '{"on": false, "pro": true}', 'off by default');
DO $$ BEGIN PERFORM member_p1_set(true, 'x'); RAISE EXCEPTION 'took another sentence'; EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'consent' THEN RAISE; END IF; END $$;
SELECT pg_temp.chk(member_p1_set(true, 'p1-2026-12-19a')->>'on' = 'true', 'on'); SELECT pg_temp.chk((SELECT consent_version = 'p1-2026-12-19a' AND consent_at IS NOT NULL FROM member_mail_optins WHERE user_id = pg_temp.u(1)), 'the sentence and the time are kept');
SELECT pg_temp.chk(member_p1_set(false, NULL)->>'on' = 'false', 'off'); SELECT pg_temp.chk(member_p1_set(true, 'p1-2026-12-19a')->>'on' = 'true', 'on again');
SET t.uid = '00000000-0000-4000-8000-000000000006';
DO $$ BEGIN PERFORM member_p1_set(true, 'p1-2026-12-19a'); RAISE EXCEPTION 'Free turned it on'; EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'pro only' THEN RAISE; END IF; END $$;
SET t.uid = ''; SELECT pg_temp.chk(member_p1() IS NULL, 'nobody signed in: nothing');
INSERT INTO member_mail_optins (user_id, consent_version) SELECT pg_temp.u(n), 'p1-2026-12-19a' FROM generate_series(2, 6) n;
SELECT pg_temp.chk((SELECT count(*) FROM list_mail_p1_people(pg_temp.d())) = 5, 'the Free one is not among them');
-- the end of a workflow
SELECT pg_temp.chk(list_mail_p1_arm()->>'why' = 'off', 'switch off: no wait begins'); UPDATE operator_switches SET is_on = true WHERE key IN ('list_mail', 'mail_p1');
SELECT pg_temp.chk(list_mail_p1_arm()->>'why' = 'boards', 'no boards: no wait begins');
INSERT INTO adaptive_tracking (slate_date, scope, rank, posted_order, energy_score, signal_box, signal_pburst, signal_co, signal_burst) SELECT pg_temp.d(), s, r, '11' || r, 90 + r, .5, .5, .5, .5 FROM unnest(ARRAY['allday', 'midday', 'evening']) s, generate_series(1, 6) r;
SET t.open = '2 hours';
SELECT pg_temp.chk(list_mail_p1_arm()->>'ticket' IS NOT NULL, 'it begins'); SELECT pg_temp.chk((SELECT due_at = copied_at + interval '2 hours' FROM list_mail_teasers WHERE mail = 'P1'), 'due when Pro opens');
SELECT pg_temp.chk(list_mail_p1_arm()->>'ticket' IS NULL AND (SELECT count(*) FROM list_mail_teasers) = 1, 'a second workflow begins nothing');
SELECT pg_temp.chk(list_mail_teaser_view() IS NULL, 'the caption card does not show it'); SELECT pg_temp.chk(list_mail_teaser_arm()->>'ticket' IS NOT NULL, 'the teaser has its own row'); SELECT pg_temp.chk((SELECT count(*) FROM list_mail_teasers) = 2, 'two rows');
-- one minute before: nothing leaves
SET t.open = '1 minute';
SELECT pg_temp.chk(list_mail_p1_data(pg_temp.d()) IS NULL, 'no digit a minute before'); SELECT pg_temp.chk(list_mail_p1_claim(pg_temp.u(1), pg_temp.d()) = 'early', 'no send a minute before');
SELECT pg_temp.chk(list_mail_teaser_tick(pg_temp.tk())->>'do' = 'wait', 'it waits');
-- one minute after
SET t.open = '-1 minute'; UPDATE list_mail_teasers SET due_at = now() - interval '1 minute', next_at = now() - interval '1 minute' WHERE mail = 'P1';
SELECT pg_temp.chk((SELECT jsonb_array_length(j->'allday') + jsonb_array_length(j->'midday') + jsonb_array_length(j->'evening') FROM list_mail_p1_data(pg_temp.d()) j) = 18, '18 a minute after, before Free opens');
SELECT pg_temp.chk(list_mail_p1_data(pg_temp.d() - 1) IS NULL, 'never another day');
SET t.wf = '00000000-0000-4000-8000-0000000000aa'; SELECT pg_temp.chk(list_mail_teaser_tick(pg_temp.tk())->>'do' = 'wait', 'a workflow is running: it waits'); SET t.wf = '';
DELETE FROM adaptive_tracking WHERE scope = 'evening' AND rank = 6; SELECT pg_temp.chk(list_mail_p1_data(pg_temp.d()) IS NULL AND list_mail_teaser_tick(pg_temp.tk())->>'do' = 'wait', 'a board with five numbers: nothing'); INSERT INTO adaptive_tracking (slate_date, scope, rank, posted_order, energy_score, signal_box, signal_pburst, signal_co, signal_burst) VALUES (pg_temp.d(), 'evening', 6, '116', 96, .5, .5, .5, .5);
-- the 200: P1 keeps its places while it is going
INSERT INTO web_leads (email, stream, source_page, consent_text_version) VALUES ('lead@x.com', NULL, 'join', '2026-12-15a'), ('p5@x.com', NULL, 'join', '2026-12-15a');
INSERT INTO list_mail_sends (mail_id, day_et, trigger, status) SELECT 'R1', pg_temp.d(), 'press', 'sent' FROM generate_series(1, 195);
SELECT pg_temp.chk(list_mail_p1_keep() = 5, 'five places kept'); SELECT pg_temp.chk(list_mail_claim((SELECT id FROM web_leads WHERE email = 'lead@x.com'), 'L1', pg_temp.d(), 'allday_post') = 'cap', 'L1 does not take them');
SELECT pg_temp.chk(j->>'do' = 'send' AND j->>'mail' = 'P1', 'sent as P1') FROM (SELECT list_mail_teaser_tick(pg_temp.tk()) j) x;
SELECT pg_temp.chk(list_mail_p1_claim(pg_temp.u(1), pg_temp.d()) LIKE 'ok:%', 'the first'); SELECT pg_temp.chk(list_mail_p1_claim(pg_temp.u(1), pg_temp.d()) = 'no', 'once a day');
SELECT list_mail_done(max(id), true, 'x') FROM list_mail_sends; SELECT pg_temp.chk(list_mail_p1_claim(pg_temp.u(1), pg_temp.d()) = 'no', 'once a day, after it was sent too');
SELECT pg_temp.chk(list_mail_p1_claim(pg_temp.u(6), pg_temp.d()) = 'no', 'Free: no'); 
UPDATE pro_entitlements SET expires_at = now() - interval '1 second' WHERE user_id = pg_temp.u(2); SELECT pg_temp.chk(list_mail_p1_claim(pg_temp.u(2), pg_temp.d()) = 'no', 'Pro ended: no');
UPDATE operator_switches SET is_on = false WHERE key = 'mail_p1'; SELECT pg_temp.chk(list_mail_p1_claim(pg_temp.u(3), pg_temp.d()) = 'off', 'switch off in the middle: stops'); SELECT pg_temp.chk(list_mail_p1_keep() = 0, 'and keeps no place'); UPDATE operator_switches SET is_on = true WHERE key = 'mail_p1';
-- stops: P1's own link; a stop of another list email; the same stop said a second time
SELECT list_mail_p1_claim(pg_temp.u(3), pg_temp.d());
SELECT pg_temp.chk(press_mail_stop((SELECT id FROM list_mail_sends WHERE account_id = pg_temp.u(3))) = 'done', 'its link stops it'); SELECT pg_temp.chk((SELECT stopped_at IS NOT NULL FROM member_mail_optins WHERE user_id = pg_temp.u(3)) AND (SELECT count(*) FROM list_mail_stops) = 1, 'stopped, and on the stop list');
SELECT web_lead_unsubscribe((SELECT id FROM web_leads WHERE email = 'p5@x.com')); SELECT pg_temp.chk((SELECT stopped_at IS NOT NULL FROM member_mail_optins WHERE user_id = pg_temp.u(5)), 'a stop of the list email stops it too');
SET t.uid = '00000000-0000-4000-8000-000000000005'; SELECT member_p1_set(true, 'p1-2026-12-19a'); SELECT pg_temp.chk((SELECT count(*) FROM list_mail_p1_people(pg_temp.d()) WHERE who = pg_temp.u(5)) = 1 AND (SELECT count(*) FROM list_mail_stops) = 2, 'turned on again by hand: this email only, the list stays stopped');
SELECT web_lead_unsubscribe((SELECT id FROM web_leads WHERE email = 'p5@x.com')); SELECT pg_temp.chk((SELECT stopped_at IS NOT NULL FROM member_mail_optins WHERE user_id = pg_temp.u(5)), 'and a second stop counts again'); SET t.uid = '';
-- the cap itself
INSERT INTO list_mail_sends (mail_id, day_et, trigger, status) SELECT 'R1', pg_temp.d(), 'press', 'sent' FROM generate_series(1, 200 - (SELECT count(*)::int FROM list_mail_sends WHERE status IN ('claimed', 'sent', 'test')));
SELECT pg_temp.chk(list_mail_p1_claim(pg_temp.u(4), pg_temp.d()) = 'cap', 'the 200 hold for P1 too');
DELETE FROM list_mail_sends WHERE mail_id = 'R1'; SELECT pg_temp.chk(list_mail_teaser_end(pg_temp.tk(), 'sent', true, false, '') = false, 'done'); SELECT pg_temp.chk(list_mail_p1_keep() = 0 AND list_mail_claim((SELECT id FROM web_leads WHERE email = 'lead@x.com'), 'L1', pg_temp.d(), 'allday_post') LIKE 'ok:%', 'P1 has gone: L1 may go');
SELECT pg_temp.chk(list_mail_teaser_tick(pg_temp.tk())->>'do' = 'stop', 'nothing after it');
UPDATE list_mail_teasers SET state = 'waiting', due_at = now() - interval '61 minutes' WHERE mail = 'P1'; SELECT pg_temp.chk(list_mail_teaser_tick(pg_temp.tk())->>'do' = 'stop', 'more than an hour late: not sent');
-- a quiet wait is handed over once, one at a time
UPDATE list_mail_teasers SET state = 'waiting', beat_at = now() - interval '4 minutes'; SELECT pg_temp.chk(list_mail_teaser_lost() IS NOT NULL, 'one'); SELECT pg_temp.chk(list_mail_teaser_lost() IS NOT NULL, 'the other'); SELECT pg_temp.chk(list_mail_teaser_lost() IS NULL, 'then none');
-- the account goes, and the consent with it
SELECT pg_temp.chk(member_personal_counts(pg_temp.u(4)) ? 'member_mail_optins', 'counted on the member page'); DELETE FROM auth.users WHERE id = pg_temp.u(4); SELECT pg_temp.chk(NOT EXISTS (SELECT 1 FROM member_mail_optins WHERE user_id = pg_temp.u(4)), 'deleted with the account');
SELECT pg_temp.chk((SELECT count(*) FROM pg_proc p WHERE proname ~ '^(list_mail_p1|list_mail_teaser|list_mail_claim|press_mail_stop|member_mail_stopped)' AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))) = 0
  AND NOT has_function_privilege('anon', 'public.member_p1_set(boolean, text)', 'EXECUTE') AND NOT has_table_privilege('authenticated', 'public.member_mail_optins', 'SELECT'), 'closed to browsers');
UPDATE operator_switches SET is_on = false;
\o
SELECT 'P1 checks: ok';
