\set ON_ERROR_STOP on
\pset format unaligned
\pset tuples_only on
-- three sign-ups
SELECT 'add', web_lead_add('a@x.com','florida','site_home',null,'2026-12-15a','ka',null), web_lead_add('b@x.com',null,'join',null,'join-2026-12-17a','kb',null), web_lead_add('c@x.com','texas','site_home',null,'2026-12-15a','kc',null);
-- STOP SURVIVES: a unsubscribes, deletes, signs up again -> stored as stopped
SELECT 'unsub', web_lead_unsubscribe(1), (SELECT count(*) FROM list_mail_stops);
SELECT 'delete', web_lead_delete(1);
DELETE FROM web_lead_attempts;
SELECT 're-add', web_lead_add('a@x.com','florida','site_home',null,'2026-12-15a','ka',null), (SELECT unsubscribed_at IS NOT NULL FROM web_leads WHERE email='a@x.com') AS stored_stopped;
-- a delete of an address that never said stop leaves no hash
SELECT 'delete-clean', web_lead_delete(3), (SELECT count(*) FROM list_mail_stops) AS stops_still_1;
-- settings: weekly, stop, back to daily by their own link (lifts the stop)
SELECT 'setting', web_lead_setting(2), web_lead_cadence(2,'weekly'), web_lead_setting(2), web_lead_cadence(2,'stop'), web_lead_setting(2), web_lead_cadence(2,'daily'), web_lead_setting(2), web_lead_cadence(2,'hourly'), web_lead_cadence(999,'daily');
SELECT 'chosen', cadence_chosen_at IS NOT NULL, unsubscribed_at IS NULL FROM web_leads WHERE id = 2;
-- CAPS
\set today `date +%F`
SELECT (now() AT TIME ZONE 'America/New_York')::date AS d \gset
SELECT 'claim', list_mail_claim(2,'L1',:'d','allday_post') ~ '^ok:', list_mail_claim(2,'L1',:'d','allday_post') AS dup, list_mail_claim(2,'L2',:'d','allday_post') ~ '^ok:', list_mail_claim(2,'L3',:'d','allday_post') AS two,
       list_mail_claim(2,'L1',(:'d'::date - 1),'allday_post') AS late, list_mail_claim(4,'L1',:'d','allday_post') AS stopped, list_mail_claim(null,'L1',:'d','allday_post') AS no_lead, list_mail_claim(2,'L1',:'d','test') AS test_with_lead;
-- done: a sent L1 moves the rotation; a failed one frees its place
SELECT list_mail_done((SELECT id FROM list_mail_sends WHERE mail_id='L1' AND status='claimed'), true, '<id@relay>');
SELECT list_mail_done((SELECT id FROM list_mail_sends WHERE mail_id='L2' AND status='claimed'), false, '400 bad');
SELECT 'done', (SELECT next_l FROM web_leads WHERE id=2), (SELECT string_agg(mail_id||':'||status, ',' ORDER BY id) FROM list_mail_sends), list_mail_claim(2,'L2',:'d','allday_post') ~ '^ok:' AS freed;
-- the day cap: 200, then STOP with a refused row; a test counts and is refused at the cap too
INSERT INTO web_leads (email, source_page, consent_text_version) SELECT 'p'||g||'@x.com', 'join', '2026-12-15a' FROM generate_series(1, 205) g;
SELECT 'fill', count(*) FILTER (WHERE r ~ '^ok:'), count(*) FILTER (WHERE r = 'cap') FROM (SELECT list_mail_claim(l.id,'L1',:'d','allday_post') r FROM web_leads l WHERE l.email LIKE 'p%' ORDER BY l.id) x;
SELECT 'cap', (SELECT count(*) FROM list_mail_sends WHERE status IN ('claimed','sent','test')) AS used, (SELECT count(*) FROM list_mail_sends WHERE status='refused') AS refused, list_mail_claim(null,'L1',:'d','test') AS test_at_cap;
-- run data + console
INSERT INTO site_public_boards SELECT :'d', 'allday', g, lpad((g*111)::text,3,'0'), (:'d'::date + time '08:20') AT TIME ZONE 'America/New_York', 1, false FROM generate_series(1,6) g;
INSERT INTO site_public_boards SELECT :'d'::date - 1, 'allday', g, lpad((g*101)::text,3,'0'), now() - interval '1 day', 1, false FROM generate_series(1,6) g;
INSERT INTO site_public_matches VALUES (:'d'::date - 1, 'allday', 2, '202', 'FL', 'midday', 'box', false), (:'d'::date - 1, 'allday', 2, '202', 'TX', 'evening', 'straight', false);
INSERT INTO site_public_results VALUES ('FL','Pick 3', :'d'::date - 1, 'midday', '471', '147', true, 1);
INSERT INTO adaptive_tracking SELECT :'d', s, g, lpad((g*7)::text,3,'0') FROM generate_series(1,6) g, unnest(array['midday','evening']) s;
INSERT INTO auth.users (id, email, email_confirmed_at) VALUES ('00000000-0000-0000-0000-000000000001', 'B@x.com', now());
SELECT 'run', d->>'not_today', d->'board', d->'board_before', d->'yesterday'->1, d->'midday_board', d->'middays', jsonb_array_length(d->'people'), d->>'sent_today', d->'pro_week_open', d->'pro_at' IS NOT NULL
  FROM (SELECT list_mail_run_data(:'d') d) x;
SELECT 'person', p - 'email' FROM (SELECT jsonb_array_elements(list_mail_run_data(:'d')->'people') p) x WHERE (p->>'lead')::int = 2;
SELECT 'stopped-not-listed', count(*) FROM (SELECT jsonb_array_elements(list_mail_run_data(:'d')->'people') p) x WHERE p->>'email' = 'a@x.com';
SELECT 'late-day', list_mail_run_data(:'d'::date - 1);
SELECT 'console', console_list_mail('00000000-0000-0000-0000-000000000001') - 'days', console_list_mail_self('00000000-0000-0000-0000-000000000001');
SELECT 'clicked', web_lead_clicked(2) IS NOT NULL, (SELECT last_click_at IS NOT NULL FROM web_leads WHERE id=2);
-- nobody but the service role
SELECT 'grants', count(*) FROM information_schema.routine_privileges WHERE routine_schema='public' AND grantee IN ('anon','authenticated','PUBLIC') AND routine_name ~ '^(list_mail|web_lead|console_list_mail)';
SELECT 'table-grants', count(*) FROM information_schema.table_privileges WHERE table_schema='public' AND grantee IN ('anon','authenticated','PUBLIC') AND table_name ~ '^list_mail';
DO $$ BEGIN PERFORM console_list_mail('00000000-0000-0000-0000-000000000009'); RAISE EXCEPTION 'should have refused'; EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'not the operator' THEN RAISE; END IF; END $$;
SELECT 'again', 'the migration runs twice';
