\set ON_ERROR_STOP on
\pset format unaligned
\pset tuples_only on
SELECT (now() AT TIME ZONE 'America/New_York')::date AS d \gset
TRUNCATE list_mail_sends;
INSERT INTO pro_subscribers (email, facebook_name, status) VALUES ('In@x.com','Ann In','active'),('new@x.com','Bo New','active'),('churn@x.com','C','churned'),('comp@x.com','D','comped'),('stopped@x.com','E','active'),('leadstop@x.com','F','active'),('made@x.com','G','active'),('NEW@x.com ','Bo Twice','active');
INSERT INTO auth.users (email, last_sign_in_at) VALUES ('in@x.com', now()), ('made@x.com', NULL);
INSERT INTO list_mail_stops VALUES (address_hash('stopped@x.com')) ON CONFLICT DO NOTHING;
INSERT INTO web_leads (email, source_page, consent_text_version, unsubscribed_at) VALUES ('leadstop@x.com','join','2026-12-15a', now());
INSERT INTO auth.users (email, created_at, confirmation_sent_at, banned_until, deleted_at) VALUES ('late@x.com', now() - interval '3 hours', now() - interval '3 hours', NULL, NULL), ('used@x.com', now() - interval '3 hours', NULL, NULL, NULL),
  ('fresh@x.com', now() - interval '1 hour', NULL, NULL, NULL), ('again@x.com', now() - interval '9 hours', now() - interval '1 hour', NULL, NULL), ('ban@x.com', now() - interval '9 hours', NULL, now() + interval '1 year', NULL), ('gone@x.com', now() - interval '9 hours', NULL, NULL, now()),
  ('test@x.com', now() - interval '9 hours', NULL, NULL, NULL), ('stopped@x.com', now() - interval '9 hours', NULL, NULL, NULL);
-- already in the app under another address: tied to the row, or Pro through it; and a test account's address. None may be mailed.
INSERT INTO pro_subscribers (email, facebook_name) VALUES ('pin@x.com','P'), ('thru@x.com','T'), ('test@x.com','Q');
INSERT INTO auth.users (email, last_sign_in_at) VALUES ('pin-other@x.com', now()), ('thru-other@x.com', now());
INSERT INTO member_roster_pin SELECT u.id, s.id FROM auth.users u, pro_subscribers s WHERE u.email = 'pin-other@x.com' AND s.email = 'pin@x.com';
INSERT INTO pro_entitlements (user_id, source, starts_at, status, roster_id) SELECT u.id, 'facebook', now(), 'active', s.id FROM auth.users u, pro_subscribers s WHERE u.email = 'thru-other@x.com' AND s.email = 'thru@x.com';
DO $$ DECLARE r text; a uuid; u uuid; b bigint; h text; d date := (now() AT TIME ZONE 'America/New_York')::date; op uuid := '00000000-0000-0000-0000-000000000001'; BEGIN
  ASSERT (SELECT string_agg(email || ':' || stand, ',' ORDER BY email) FROM press_mail_people('R1')) = 'made@x.com:go,new@x.com:go', 'who: active, never signed in, not stopped, one row per address';
  SELECT who, hash INTO a, h FROM press_mail_people('R1') WHERE email = 'new@x.com';
  ASSERT press_mail_claim('R1', a, d - 1) = 'not_today', 'never late';
  r := press_mail_claim('R1', a, d); ASSERT r ~ '^ok:[0-9]+$', 'first claim'; b := substr(r, 4)::bigint;
  ASSERT press_mail_claim('R1', a, d) = 'no', 'once in 7 days, even before the provider answers';
  PERFORM list_mail_done(b, true, '<x>'); ASSERT (SELECT status FROM list_mail_sends WHERE id = b) = 'sent', 'done';
  ASSERT (SELECT stand FROM press_mail_people('R1') WHERE email = 'new@x.com') = 'wait', 'wait';
  ASSERT press_mail_address(b) = 'new@x.com', 'address for its own link'; ASSERT press_mail_address(b + 999) IS NULL, 'no other';
  UPDATE list_mail_sends SET at = now() - interval '31 days' WHERE id = b; ASSERT press_mail_address(b) IS NULL, 'the link ends after 30 days';
  INSERT INTO list_mail_sends (roster_id, addr_hash, mail_id, day_et, trigger, status, at) SELECT a, h, 'R1', d - g * 8, 'press', 'sent', now() - g * interval '8 days' FROM generate_series(1, 2) g;
  ASSERT (SELECT stand FROM press_mail_people('R1') WHERE email = 'new@x.com') = 'done', 'three in all'; ASSERT press_mail_claim('R1', a, d) = 'no', 'a fourth is refused';
  PERFORM console_press_mail_reset(op, 'R1'); ASSERT (SELECT stand FROM press_mail_people('R1') WHERE email = 'new@x.com') = 'go', 'the operator starts it again';
  r := press_mail_claim('R1', a, d); PERFORM list_mail_done(substr(r, 4)::bigint, false, '400'); ASSERT (SELECT stand FROM press_mail_people('R1') WHERE email = 'new@x.com') = 'go', 'a failed send does not count';
  r := press_mail_claim('R1', a, d); PERFORM list_mail_done(substr(r, 4)::bigint, true, '<y>');
  ASSERT press_mail_stop(substr(r, 4)::bigint) = 'done', 'stop'; ASSERT NOT EXISTS (SELECT 1 FROM press_mail_people('R1') WHERE email = 'new@x.com'), 'stopped';
  ASSERT (SELECT status FROM pro_subscribers WHERE id = a) = 'active', 'the subscription is not touched';
  ASSERT press_mail_stop(999999) = 'none', 'no such send';
  SELECT who INTO a FROM press_mail_people('R1') WHERE email = 'made@x.com';
  UPDATE auth.users SET last_sign_in_at = now() WHERE email = 'made@x.com'; ASSERT press_mail_claim('R1', a, d) = 'no', 'signed in since the list was read';
  UPDATE auth.users SET last_sign_in_at = NULL WHERE email = 'made@x.com';
  -- R2
  ASSERT (SELECT string_agg(email || ':' || stand || ':' || week, ',' ORDER BY email) FROM press_mail_people('R2')) = 'late@x.com:go:true,used@x.com:go:false', 'R2: never signed in, over 2 hours, not blocked, deleted, internal, stopped or on the roster';
  SELECT who INTO u FROM press_mail_people('R2') WHERE email = 'late@x.com';
  r := press_mail_claim('R2', u, d); ASSERT r ~ '^ok:', 'R2 claim'; PERFORM list_mail_done(substr(r, 4)::bigint, true, '<z>');
  ASSERT press_mail_address(substr(r, 4)::bigint) = 'late@x.com', 'R2 address'; ASSERT press_mail_claim('R2', u, d) = 'no', 'R2 once in 7 days'; ASSERT press_mail_claim('R1', u, d) = 'no', 'an account is not a roster row';
  UPDATE auth.users SET last_sign_in_at = now() WHERE id = u; ASSERT NOT EXISTS (SELECT 1 FROM press_mail_people('R2') WHERE email = 'late@x.com'), 'signed in: off';
  DELETE FROM auth.users WHERE id = u; ASSERT press_mail_address(substr(r, 4)::bigint) IS NULL, 'deleted: the link gives nothing';
  ASSERT (console_press_mail(op)->'R1'->>'tested') = 'false', 'no test yet'; r := list_mail_claim(NULL, 'R1', d, 'test'); ASSERT r ~ '^ok:', 'test claim';
  PERFORM list_mail_done(substr(r, 4)::bigint, true, '<t>'); ASSERT (console_press_mail(op)->'R1'->>'tested') = 'true', 'tested';
  INSERT INTO list_mail_sends (mail_id, day_et, trigger, status) SELECT 'L1', d, 'allday_post', 'sent' FROM generate_series(1, 200);
  ASSERT press_mail_claim('R1', a, d) = 'cap', 'the shared 200'; ASSERT (console_press_mail(op)->'R1'->>'left_today') = '0', 'none left';
  BEGIN PERFORM console_press_mail(gen_random_uuid()); RAISE EXCEPTION 'open'; EXCEPTION WHEN OTHERS THEN ASSERT SQLERRM = 'not the operator', 'closed to others'; END;
  ASSERT (SELECT count(*) FROM information_schema.routine_privileges WHERE routine_schema = 'public' AND grantee IN ('anon', 'authenticated', 'PUBLIC') AND routine_name ~ 'press_mail') = 0, 'grants';
  RAISE WARNING 'ROSTER CHECKS: ALL PASS';
END $$;
