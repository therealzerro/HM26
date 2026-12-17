-- CONSOLE-2 part A, checked on a THROWAWAY local Postgres only. Never on live: it deletes made-up accounts.
-- T=supabase/tests M=supabase/migrations; sh scripts/sqlcheck/run.sh $T/pro_week_local_stubs.sql $T/cta2_ladder_local_stubs.sql $T/cta2_invites_local_stubs.sql $T/profile1_local_stubs.sql $T/console2_local_stubs.sql \
--   $M/2026_12_17_pro_week_1.sql $M/2026_12_17_web2_s4_played_log.sql $M/2026_12_17_profile1_photo_storage.sql $M/2026_12_17_ops15e_member_requests.sql $M/2026_12_17_profile1_support.sql \
--   $M/2026_12_17_cta2_ladder.sql $M/2026_12_17_cta2_invites.sql $M/2026_12_17_console2_members.sql $T/console2_local_check.sql
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
GRANT authenticated TO postgres; GRANT anon TO postgres; GRANT service_role TO postgres;
CREATE FUNCTION pg_temp.ok(p_name text, p_pass boolean) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN p_pass THEN 'PASS ' ELSE 'FAIL ' END || p_name $$;
CREATE FUNCTION pg_temp.try(q text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN EXECUTE q; RETURN 'OK'; EXCEPTION WHEN others THEN RETURN SQLSTATE || ' ' || SQLERRM; END $$;
\set op '''00000000-0000-4000-8000-0000000000ff'''
\set full '''abcdef01-0000-4000-8000-000000000001'''
\set mate '''bbbbbbb2-0000-4000-8000-000000000002'''
INSERT INTO auth.users (id, email, created_at, email_confirmed_at, last_sign_in_at) VALUES
  (:op, 'op@x.test', now(), now(), now()), (:full, 'Full@X.test', now() - interval '20 days', now(), now()), (:mate, 'mate@x.test', now() - interval '3 days', now(), now()),
  ('cccccc03-0000-4000-8000-000000000003', 'typo@x.tset', now() - interval '9 days', NULL, NULL), ('cccccc04-0000-4000-8000-000000000004', 'typo2@x.tset', now() - interval '8 days', NULL, NULL),
  ('cccccc05-0000-4000-8000-000000000005', 'fresh@x.test', now(), NULL, NULL), ('dddddd06-0000-4000-8000-000000000006', 'fb@x.test', now() - interval '12 days', now(), now());
INSERT INTO public.internal_accounts VALUES (:op, 'operator');
UPDATE public.pro_week_offer SET starts_at = now() - interval '1 day', ends_at = now() + interval '6 days';
-- one row of every kind
INSERT INTO public.pro_subscribers (id, email) VALUES ('99999999-0000-4000-8000-000000000001', 'fb@x.test');
INSERT INTO public.profiles VALUES (:full, 'FL', now()), (:mate, 'GA', now());
INSERT INTO public.pro_entitlements (user_id, source, expires_at, created_by) VALUES (:full, 'trial', now() + interval '3 days', 'pro_week');
INSERT INTO public.pro_entitlements (user_id, source, roster_id, created_by) VALUES ('dddddd06-0000-4000-8000-000000000006', 'facebook', '99999999-0000-4000-8000-000000000001', 'roster');
INSERT INTO public.pro_claims (user_id, status, facebook_name) VALUES (:full, 'pending', 'Some Name');
INSERT INTO public.member_signal_checks VALUES (:full, current_date, 1);
INSERT INTO public.orders (user_id) VALUES (:full);
INSERT INTO public.member_plays (user_id, digits, kind, jurisdiction, session, draw_date, source, close_at)
  SELECT u, '123', 'straight', 'FL', 'evening', current_date + 1, 'typed', now() + interval '1 day' FROM unnest(ARRAY[:full, :mate]::uuid[]) u;
INSERT INTO public.member_play_prefs VALUES (:full, true, now());
INSERT INTO public.member_invites VALUES (:full, 'aaaa1111');
INSERT INTO public.member_signup_source VALUES (:full, 'fbreel'), (:mate, 'inv_aaaa1111');
INSERT INTO public.member_visit_days VALUES (:full, current_date);
INSERT INTO public.member_free_months (user_id, friend_id) VALUES (:full, :mate), (:mate, :mate);
INSERT INTO public.pro_subscribers (id, email, status) VALUES ('99999999-0000-4000-8000-000000000002', 'elsewhere@x.test', 'churned');
INSERT INTO public.member_roster_pin (user_id, roster_id) VALUES (:full, '99999999-0000-4000-8000-000000000002');
INSERT INTO public.member_tracked (user_id, digits, jurisdiction) VALUES (:full, '456', 'FL');
INSERT INTO public.member_support (user_id, topic, body, email) VALUES (:full, 'delete_account', 'Please delete my account.', 'Full@X.test');
INSERT INTO public.web_leads (email, source_page) VALUES ('full@x.test', 'join'), ('typo@x.tset', 'join'), ('fb@x.test', 'join');
INSERT INTO auth.sessions (id, user_id) VALUES ('11111111-0000-4000-8000-000000000001', :full), ('11111111-0000-4000-8000-000000000002', :mate), ('11111111-0000-4000-8000-000000000003', :mate);
INSERT INTO auth.identities (user_id, identity_data) VALUES (:full, '{"email": "full@x.test"}');
INSERT INTO auth.audit_log_entries (payload) VALUES ('{"actor_id": "abcdef01-0000-4000-8000-000000000001", "actor_username": "full@x.test"}'), ('{"actor_id": "bbbbbbb2-0000-4000-8000-000000000002", "actor_username": "mate@x.test"}');
INSERT INTO storage.objects (bucket_id, name) VALUES ('member-photos', 'abcdef01-0000-4000-8000-000000000001/photo');

-- the list
CREATE TEMP TABLE pl AS SELECT f, public.console_people(:op, '', f, 0) AS j FROM unnest(ARRAY['all', 'free', 'trial', 'pro', 'never', 'week', 'blocked']) f;
SELECT pg_temp.ok('list: every filter counts right, operator left out', (SELECT jsonb_object_agg(f, j->'found') = '{"all": 6, "free": 4, "trial": 1, "pro": 1, "never": 3, "week": 2, "blocked": 0}'::jsonb FROM pl));
SELECT pg_temp.ok('list: new today 1, never signed in 3, of them older than 7 days 2', (SELECT (j->>'new_today')::int = 1 AND (j->>'never')::int = 3 AND (j->>'never_old')::int = 2 FROM pl WHERE f = 'all'));
SELECT pg_temp.ok('list: search by part of an email; a friend shows as invite, not the code', (SELECT j->'rows'->0->>'tag' = 'invite' AND (j->>'found')::int = 1 FROM (SELECT public.console_people(:op, 'mate@', 'all', 0) AS j) x));
CREATE TEMP TABLE pg AS SELECT public.console_member_page(:op, 'full@x.test') AS j;
SELECT pg_temp.ok('page: plan, plays, photo, message, never, blocked', (SELECT j->>'pro_source' = 'trial' AND (j->>'plays')::int = 1 AND (j->>'photo')::boolean AND jsonb_array_length(j->'messages') = 1 AND NOT (j->>'never')::boolean AND NOT (j->>'blocked')::boolean AND j->'pro_history'->0->>'id' IS NOT NULL FROM pg));
SELECT pg_temp.ok('page: the test member holds a row in EVERY table', (SELECT bool_and(v::int > 0) FROM pg, jsonb_each_text(pg.j->'stored') e(k, v)));

-- link, sign out, block
CREATE TEMP TABLE did AS SELECT 'link' AS k, public.console_member_link(:op, 'mate@x.test') AS j;
SELECT pg_temp.ok('link: the address, and a log line without it', (SELECT j->>'email' = 'mate@x.test' FROM did WHERE k = 'link') AND (SELECT count(*) = 1 FROM public.operator_log WHERE action = 'link_asked' AND target NOT LIKE '%@%'));
SELECT set_config('test.uid', :mate, false), set_config('request.jwt.claims', '{"session_id": "11111111-0000-4000-8000-000000000002"}', false);
SELECT pg_temp.ok('door: open while the session is there', pg_temp.try('SELECT public.member_seen()') = 'OK');
INSERT INTO did SELECT 'out', public.console_member_signout(:op, 'mate@x.test', 'asked');
SELECT pg_temp.ok('sign out everywhere: 2 sessions, the other member keeps theirs', (SELECT (j->>'sessions')::int = 2 FROM did WHERE k = 'out') AND (SELECT count(*) = 1 FROM auth.sessions));
SELECT pg_temp.ok('door: that session is now signed out (401)', pg_temp.try('SELECT public.member_seen()') = 'PT401 signed_out');
SELECT pg_temp.ok('block', (public.console_member_block(:op, 'mate@x.test', true, 'abuse')->>'blocked')::boolean);
SELECT pg_temp.ok('door: closed (403); no link to a blocked account', pg_temp.try('SELECT public.member_seen()') = 'PT403 account_closed' AND pg_temp.try($$SELECT public.console_member_link('00000000-0000-4000-8000-0000000000ff', 'mate@x.test')$$) LIKE 'P0001 This account is blocked%');
SET ROLE authenticated; SELECT pg_temp.ok('photo: a blocked account cannot add one', pg_temp.try($$INSERT INTO storage.objects (bucket_id, name) VALUES ('member-photos', 'bbbbbbb2-0000-4000-8000-000000000002/photo')$$) LIKE '42501%'); RESET ROLE;
INSERT INTO did SELECT 'un', public.console_member_block(:op, 'mate@x.test', false, 'settled');
SELECT pg_temp.ok('unblock: the filter and the column clear', (SELECT NOT (j->>'blocked')::boolean FROM did WHERE k = 'un') AND (SELECT banned_until IS NULL FROM auth.users WHERE id = :mate));
SET ROLE authenticated; SELECT pg_temp.ok('photo: an open account can', pg_temp.try($$INSERT INTO storage.objects (bucket_id, name) VALUES ('member-photos', 'bbbbbbb2-0000-4000-8000-000000000002/photo')$$) = 'OK'); RESET ROLE;
SELECT pg_temp.ok('operator account: never blocked, signed out or deleted here', pg_temp.try($$SELECT public.console_member_block('00000000-0000-4000-8000-0000000000ff', 'op@x.test', true, 'test')$$) LIKE 'P0001 That is an operator%');

-- Pro until a date
INSERT INTO did SELECT 'pro', public.console_member_pro_give(:op, 'mate@x.test', (now() AT TIME ZONE 'America/New_York')::date + 10, 'comp', 'lost week');
SELECT pg_temp.ok('give Pro: until 11:59 PM ET that day, kind and reason kept', (SELECT (j->>'until')::timestamptz FROM did WHERE k = 'pro') = (((now() AT TIME ZONE 'America/New_York')::date + 10 + time '23:59') AT TIME ZONE 'America/New_York')
  AND public.is_pro(:mate) AND EXISTS (SELECT 1 FROM public.pro_entitlements WHERE user_id = :mate AND note = 'comp: lost week'));
SELECT pg_temp.ok('give Pro: a past day, a wrong kind, an email in the reason: refused', pg_temp.try($$SELECT public.console_member_pro_give('00000000-0000-4000-8000-0000000000ff', 'mate@x.test', current_date - 2, 'comp', 'why')$$) LIKE 'P0001 Choose an end%'
  AND pg_temp.try($$SELECT public.console_member_pro_give('00000000-0000-4000-8000-0000000000ff', 'mate@x.test', current_date + 2, 'gift', 'why')$$) LIKE 'P0001 Choose comp%'
  AND pg_temp.try($$SELECT public.console_member_pro_give('00000000-0000-4000-8000-0000000000ff', 'mate@x.test', current_date + 2, 'comp', 'for a@b.co')$$) LIKE 'P0001 Leave email%');

-- change email: Pro through Facebook stays on the account
SELECT pg_temp.ok('email: a taken address is refused', pg_temp.try($$SELECT public.console_member_email_check('00000000-0000-4000-8000-0000000000ff', 'fb@x.test', 'mate@x.test', 'asked')$$) LIKE 'P0001 Another account%');
CREATE TEMP TABLE em AS SELECT public.console_member_email_check(:op, 'fb@x.test', ' New@X.test ', 'asked') AS j;
SELECT pg_temp.ok('email: checked, pinned, nothing changed yet', (SELECT j->>'new' = 'new@x.test' AND j->>'old' = 'fb@x.test' AND (j->>'pinned')::boolean FROM em) AND EXISTS (SELECT 1 FROM auth.users WHERE email = 'fb@x.test'));
SELECT pg_temp.ok('email: not changed at the sign-in service = refused, no log line', pg_temp.try($$SELECT public.console_member_email_done('00000000-0000-4000-8000-0000000000ff', 'dddddd06-0000-4000-8000-000000000006', 'fb@x.test', 'asked')$$) LIKE 'P0001 The address did not%' AND NOT EXISTS (SELECT 1 FROM public.operator_log WHERE action = 'email_changed'));
UPDATE auth.users SET email = 'new@x.test' WHERE id = 'dddddd06-0000-4000-8000-000000000006';   -- what the sign-in service does
SELECT pg_temp.ok('email: done', public.console_member_email_done(:op, 'dddddd06-0000-4000-8000-000000000006', 'fb@x.test', 'asked')->>'email' = 'new@x.test');
SELECT pg_temp.ok('email: the roster row still answers for the account, the list address moved', public.pro_roster_row('dddddd06-0000-4000-8000-000000000006') = '99999999-0000-4000-8000-000000000001' AND EXISTS (SELECT 1 FROM public.web_leads WHERE email = 'new@x.test') AND NOT EXISTS (SELECT 1 FROM public.web_leads WHERE email = 'fb@x.test'));
INSERT INTO auth.users (id, email, email_confirmed_at, last_sign_in_at) VALUES ('eeeeee07-0000-4000-8000-000000000007', 'fb@x.test', now(), now());
SELECT pg_temp.ok('email: a new account on the old address gets no second Pro from that subscription', public.pro_roster_row('eeeeee07-0000-4000-8000-000000000007') IS NULL);

-- delete
SELECT pg_temp.ok('delete: wrong email, old code, no code: refused', pg_temp.try($$SELECT public.console_member_erase('00000000-0000-4000-8000-0000000000ff', 'abcdef01', 'mate@x.test', 'asked', now(), false)$$) LIKE 'P0001 That is not%'
  AND pg_temp.try($$SELECT public.console_member_erase('00000000-0000-4000-8000-0000000000ff', 'abcdef01', 'full@x.test', 'asked', now() - interval '10 minutes', false)$$) LIKE 'P0001 Enter a new auth%'
  AND pg_temp.try($$SELECT public.console_member_erase('00000000-0000-4000-8000-0000000000ff', 'abcdef01', 'full@x.test', 'asked', NULL, false)$$) LIKE 'P0001 Enter a new auth%');
SELECT pg_temp.ok('delete: the look names the photo and deletes nothing', public.console_member_erase(:op, 'abcdef01', ' FULL@x.test ', 'asked', now(), true)->'photos'->>0 = 'abcdef01-0000-4000-8000-000000000001/photo' AND EXISTS (SELECT 1 FROM auth.users WHERE id = :full));
SELECT pg_temp.ok('delete: refused while the photo is there', pg_temp.try($$SELECT public.console_member_erase('00000000-0000-4000-8000-0000000000ff', 'abcdef01', 'full@x.test', 'asked', now(), false)$$) LIKE 'P0001 The photo was not%' AND EXISTS (SELECT 1 FROM public.member_tracked));
DELETE FROM storage.objects WHERE name LIKE 'abcdef01%';   -- what console-pro asks the storage service to do
CREATE TEMP TABLE code AS SELECT now() AS at;
SELECT pg_temp.ok('delete: OK', pg_temp.try($$SELECT public.console_member_erase('00000000-0000-4000-8000-0000000000ff', 'abcdef01', 'full@x.test', 'asked by message', (SELECT at FROM code), false)$$) = 'OK');
-- Every column of every table in three schemas is searched, not only the tables we thought of.
CREATE TEMP TABLE left_behind (t text, n bigint);
DO $d$ DECLARE r record; v bigint; BEGIN
  FOR r IN SELECT n.nspname, c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.relkind = 'r' AND n.nspname IN ('public', 'auth', 'storage') LOOP
    EXECUTE format('SELECT count(*) FROM %I.%I x WHERE x::text ILIKE ''%%abcdef01-0000%%'' OR x::text ILIKE ''%%full@x.test%%''', r.nspname, r.relname) INTO v;
    IF v > 0 THEN INSERT INTO left_behind VALUES (r.nspname || '.' || r.relname, v); END IF;
  END LOOP; END $d$;
SELECT pg_temp.ok('delete: ZERO rows left in any table of any schema holding the account id or the address' || coalesce((SELECT ' ' || string_agg(t || ' ' || n, ', ') FROM left_behind), ''), NOT EXISTS (SELECT 1 FROM left_behind));
SELECT pg_temp.ok('delete: the invited friend keeps account, play, own free month and source', EXISTS (SELECT 1 FROM auth.users WHERE id = :mate) AND (SELECT count(*) = 1 FROM public.member_plays) AND (SELECT count(*) = 1 FROM public.member_free_months WHERE user_id = :mate) AND (SELECT count(*) = 1 FROM auth.audit_log_entries));
SELECT pg_temp.ok('delete: one line kept: when, operator, hash, reason; nothing else about them', (SELECT count(*) = 1 AND bool_and(operator_id = :op AND length(email_hash) = 64 AND had_week AND reason = 'asked by message' AND home_stream IS NULL AND joined_month IS NULL AND source_tag IS NULL) FROM public.member_deletions));
SELECT pg_temp.ok('delete: the LOG line names no account', (SELECT count(*) = 1 FROM public.operator_log WHERE action = 'member_deleted' AND target IS NULL AND meta = '{}'));
SELECT pg_temp.ok('delete: the same code a second time is refused', pg_temp.try($$SELECT public.console_member_erase('00000000-0000-4000-8000-0000000000ff', 'mate@x.test', 'mate@x.test', 'asked', (SELECT at FROM code), false)$$) LIKE 'P0001 Enter a new auth%');
SELECT pg_temp.ok('a page left open cannot write a play for the deleted account', pg_temp.try($$INSERT INTO public.member_plays (user_id, digits, kind, jurisdiction, session, draw_date, source, close_at) VALUES ('abcdef01-0000-4000-8000-000000000001', '123', 'straight', 'FL', 'evening', current_date + 1, 'typed', now() + interval '1 day')$$) LIKE '23503%');

-- the free week is not given twice
INSERT INTO auth.users (id, email, email_confirmed_at, last_sign_in_at) VALUES ('ffffff08-0000-4000-8000-000000000008', 'FULL@x.test', now(), now()), ('ffffff09-0000-4000-8000-000000000009', 'brandnew@x.test', now(), now());
SELECT set_config('test.uid', 'ffffff08-0000-4000-8000-000000000008', false), public.member_trial_grant();
SELECT set_config('test.uid', 'ffffff09-0000-4000-8000-000000000009', false), public.member_trial_grant();
SELECT pg_temp.ok('week: the same email again is a normal Free account; a new address gets its week', NOT public.is_pro('ffffff08-0000-4000-8000-000000000008') AND public.is_pro('ffffff09-0000-4000-8000-000000000009'));
UPDATE public.pro_week_offer SET ends_at = now() - interval '1 minute';
SELECT pg_temp.ok('week: nor by a first play after the window', NOT public.member_first_play_grant('ffffff08-0000-4000-8000-000000000008'));

-- clean-up
SELECT pg_temp.ok('clean-up: a wrong count or words deletes nothing', pg_temp.try($$SELECT public.console_unfinished_erase('00000000-0000-4000-8000-0000000000ff', 3, 'DELETE 3', 'typos', now() + interval '1 second')$$) LIKE 'P0001 Type DELETE 2%'
  AND pg_temp.try($$SELECT public.console_unfinished_erase('00000000-0000-4000-8000-0000000000ff', 2, 'DELETE', 'typos', now() + interval '1 second')$$) LIKE 'P0001 Type DELETE 2%');
INSERT INTO did SELECT 'clean', public.console_unfinished_erase(:op, 2, 'delete 2', 'typos', now() + interval '1 second');
SELECT pg_temp.ok('clean-up: 2 gone, the one from today and everyone who signed in stay', (SELECT (j->>'deleted')::int = 2 FROM did WHERE k = 'clean') AND EXISTS (SELECT 1 FROM auth.users WHERE email = 'fresh@x.test') AND NOT EXISTS (SELECT 1 FROM auth.users WHERE email LIKE 'typo%') AND EXISTS (SELECT 1 FROM auth.users WHERE id = :mate));
SELECT pg_temp.ok('clean-up: an address that joined the email list stays on it', EXISTS (SELECT 1 FROM public.web_leads WHERE email = 'typo@x.tset'));

-- doors
SELECT pg_temp.ok('not an operator: refused', pg_temp.try($$SELECT public.console_people(gen_random_uuid(), '', 'all', 0)$$) LIKE '42501%' AND pg_temp.try($$SELECT public.console_member_erase(gen_random_uuid(), 'mate@x.test', 'mate@x.test', 'why', now(), false)$$) LIKE '42501%');
SET ROLE authenticated;
SELECT pg_temp.ok('a signed-in member: every new door is closed', bool_and(has_function_privilege('authenticated', p.oid, 'EXECUTE') = (p.proname IN ('member_account_open', 'member_support_send')) AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')))
  FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND (p.proname ~ '^console_(people|member|unfinished|code|reason)' OR p.proname IN ('address_hash', 'member_week_used', 'member_pro_source', 'member_erase', 'member_account_open', 'member_support_send', 'member_trial_grant', 'member_first_play_grant', 'pro_roster_row', 'member_personal_counts'));
SELECT pg_temp.ok('the salt, the hashes and the pins: closed', pg_temp.try('SELECT * FROM public.address_hash_salt') LIKE '42501%' AND pg_temp.try('SELECT * FROM public.member_old_addresses') LIKE '42501%' AND pg_temp.try('SELECT * FROM public.member_roster_pin') LIKE '42501%' AND pg_temp.try('SELECT * FROM public.member_deletions') LIKE '42501%');
RESET ROLE;
