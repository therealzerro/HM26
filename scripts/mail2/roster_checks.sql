\set ON_ERROR_STOP on
\pset format unaligned
\pset tuples_only on
SELECT (now() AT TIME ZONE 'America/New_York')::date AS d \gset
TRUNCATE list_mail_sends;
INSERT INTO pro_subscribers (email, facebook_name, status) VALUES ('In@x.com','Ann In','active'),('new@x.com','Bo New','active'),('churn@x.com','C','churned'),('comp@x.com','D','comped'),('stopped@x.com','E','active'),('leadstop@x.com','F','active'),('made@x.com','G','active'),('NEW@x.com ','Bo Twice','active');
INSERT INTO auth.users (email, last_sign_in_at) VALUES ('in@x.com', now()), ('made@x.com', NULL);
INSERT INTO list_mail_stops VALUES (address_hash('stopped@x.com')) ON CONFLICT DO NOTHING;
INSERT INTO web_leads (email, source_page, consent_text_version, unsubscribed_at) VALUES ('leadstop@x.com','join','2026-12-15a', now());
DO $$ DECLARE r text; a uuid; b bigint; h text; d date := (now() AT TIME ZONE 'America/New_York')::date; op uuid := '00000000-0000-0000-0000-000000000001'; BEGIN
  ASSERT (SELECT string_agg(email || ':' || stand, ',' ORDER BY email) FROM roster_mail_people()) = 'made@x.com:go,new@x.com:go', 'who: active, never signed in, not stopped, one row per address';
  SELECT roster_id, hash INTO a, h FROM roster_mail_people() WHERE email = 'new@x.com';
  ASSERT roster_mail_claim(a, d - 1) = 'not_today', 'never late';
  r := roster_mail_claim(a, d); ASSERT r ~ '^ok:[0-9]+$', 'first claim'; b := substr(r, 4)::bigint;
  ASSERT roster_mail_claim(a, d) = 'no', 'once in 7 days, even before the provider answers';
  PERFORM list_mail_done(b, true, '<x>'); ASSERT (SELECT status FROM list_mail_sends WHERE id = b) = 'sent', 'done';
  ASSERT (SELECT stand FROM roster_mail_people() WHERE email = 'new@x.com') = 'wait', 'wait';
  ASSERT roster_mail_address(b) = 'new@x.com', 'address for its own link'; ASSERT roster_mail_address(b + 999) IS NULL, 'no other';
  UPDATE list_mail_sends SET at = now() - interval '31 days' WHERE id = b; ASSERT roster_mail_address(b) IS NULL, 'the link ends after 30 days';
  INSERT INTO list_mail_sends (roster_id, roster_hash, mail_id, day_et, trigger, status, at) SELECT a, h, 'R1', d - g * 8, 'roster', 'sent', now() - g * interval '8 days' FROM generate_series(1, 2) g;
  ASSERT (SELECT stand FROM roster_mail_people() WHERE email = 'new@x.com') = 'done', 'three in all'; ASSERT roster_mail_claim(a, d) = 'no', 'a fourth is refused';
  PERFORM console_roster_mail_reset(op); ASSERT (SELECT stand FROM roster_mail_people() WHERE email = 'new@x.com') = 'go', 'the operator starts it again';
  r := roster_mail_claim(a, d); PERFORM list_mail_done(substr(r, 4)::bigint, false, '400'); ASSERT (SELECT stand FROM roster_mail_people() WHERE email = 'new@x.com') = 'go', 'a failed send does not count';
  r := roster_mail_claim(a, d); PERFORM list_mail_done(substr(r, 4)::bigint, true, '<y>');
  ASSERT roster_mail_stop(substr(r, 4)::bigint) = 'done', 'stop'; ASSERT NOT EXISTS (SELECT 1 FROM roster_mail_people() WHERE email = 'new@x.com'), 'stopped';
  ASSERT (SELECT status FROM pro_subscribers WHERE id = a) = 'active', 'the subscription is not touched';
  ASSERT roster_mail_stop(999999) = 'none', 'no such send';
  SELECT roster_id INTO a FROM roster_mail_people() WHERE email = 'made@x.com';
  UPDATE auth.users SET last_sign_in_at = now() WHERE email = 'made@x.com'; ASSERT roster_mail_claim(a, d) = 'no', 'signed in since the list was read';
  UPDATE auth.users SET last_sign_in_at = NULL WHERE email = 'made@x.com';
  ASSERT (console_roster_mail(op)->>'tested') = 'false', 'no test yet'; r := list_mail_claim(NULL, 'R1', d, 'test'); ASSERT r ~ '^ok:', 'test claim';
  PERFORM list_mail_done(substr(r, 4)::bigint, true, '<t>'); ASSERT (console_roster_mail(op)->>'tested') = 'true', 'tested';
  INSERT INTO list_mail_sends (mail_id, day_et, trigger, status) SELECT 'L1', d, 'allday_post', 'sent' FROM generate_series(1, 200);
  ASSERT roster_mail_claim(a, d) = 'cap', 'the shared 200'; ASSERT (console_roster_mail(op)->>'left_today') = '0', 'none left';
  BEGIN PERFORM console_roster_mail(gen_random_uuid()); RAISE EXCEPTION 'open'; EXCEPTION WHEN OTHERS THEN ASSERT SQLERRM = 'not the operator', 'closed to others'; END;
  ASSERT (SELECT count(*) FROM information_schema.routine_privileges WHERE routine_schema = 'public' AND grantee IN ('anon', 'authenticated', 'PUBLIC') AND routine_name ~ 'roster_mail') = 0, 'grants';
  RAISE WARNING 'ROSTER CHECKS: ALL PASS';
END $$;
