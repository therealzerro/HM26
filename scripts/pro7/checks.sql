-- PRO7-1 on a THROWAWAY local Postgres only. Never on live: it makes accounts and gives Pro. Any line that is not true stops the run.
\set ON_ERROR_STOP 1
CREATE FUNCTION pg_temp.u(p text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-4000-8000-0000000000' || p)::uuid $$;
CREATE FUNCTION pg_temp.new(p text, meta jsonb DEFAULT '{}', mail text DEFAULT NULL) RETURNS void LANGUAGE sql AS $$
  INSERT INTO auth.users (id, email, email_confirmed_at, last_sign_in_at, raw_user_meta_data) VALUES (pg_temp.u(p), coalesce(mail, p || '@example.com'), now(), now(), meta) $$;
CREATE FUNCTION pg_temp.claim(p text, src text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN PERFORM set_config('test.uid', pg_temp.u(p)::text, false); RETURN public.member_pro7_claim(src); END $$;
CREATE FUNCTION pg_temp.look(p text) RETURNS json LANGUAGE plpgsql AS $$ BEGIN PERFORM set_config('test.uid', pg_temp.u(p)::text, false); PERFORM public.member_trial_grant(); RETURN public.member_pro_week(); END $$;
CREATE FUNCTION pg_temp.ent(p text) RETURNS public.pro_entitlements LANGUAGE sql AS $$ SELECT e FROM public.pro_entitlements e WHERE e.user_id = pg_temp.u(p) AND e.source = 'trial' $$;
CREATE FUNCTION pg_temp.sw(k text, v boolean) RETURNS void LANGUAGE sql AS $$ UPDATE public.operator_switches SET is_on = v WHERE key = k $$;
INSERT INTO public.internal_accounts (user_id, kind) VALUES (pg_temp.u('ff'), 'operator');
UPDATE public.pro_week_offer SET starts_at = now() - interval '1 day', ends_at = now() + interval '3 days' WHERE id = 1;   -- the launch week is open, as on 12/19
DO $$
DECLARE j jsonb; e public.pro_entitlements; op uuid := pg_temp.u('ff'); d date := (now() AT TIME ZONE 'America/New_York')::date; s text; n int; c jsonb;
BEGIN
  ASSERT public.switch_on('pro7') AND NOT public.switch_on('mail_t1'), 'the offer starts on, T1 starts off';
  ASSERT (SELECT array_agg(x ->> 'key') FROM jsonb_array_elements(public.console_switches(pg_temp.u('ff')) -> 'rows') x) = ARRAY['pro7', 'fb_site_link', 'join_link', 'payments', 'list_mail', 'mail_p1', 'mail_l1', 'mail_f1', 'mail_g1', 'mail_t1', 'import_write'], 'the switch list';
  ASSERT public.console_switches(op) -> 'mail_tested' ? 'T1', 'T1 has its own test line';
  -- a new account through the link
  PERFORM pg_temp.new('a1'); j := pg_temp.claim('a1', 'ig'); e := pg_temp.ent('a1');
  ASSERT j ->> 'state' = 'started' AND e.expires_at - e.starts_at = interval '168 hours' AND e.created_by = 'pro7' AND public.is_pro(pg_temp.u('a1')), '7 x 24 hours: ' || j;
  ASSERT pg_temp.claim('a1') = j, 'the link again: the same answer, no more days'; ASSERT (SELECT count(*) FROM public.pro_entitlements x WHERE x.user_id = pg_temp.u('a1')) = 1, 'one row';
  ASSERT pg_temp.look('a1') ->> 'offer' = 'pro7', 'the app is told it is the offer';
  -- made through the page, but the app looked first (the launch week is open too): still the offer's own week
  PERFORM pg_temp.new('b2', '{"src":"yt","offer":"pro7"}'); ASSERT pg_temp.look('b2') ->> 'offer' = 'pro7', 'the first look gives the offer''s week';
  e := pg_temp.ent('b2'); ASSERT e.expires_at - e.starts_at = interval '168 hours' AND e.note = 'PRO7 from yt', 'and its link is kept';
  ASSERT pg_temp.claim('b2', 'yt') ->> 'state' = 'started', 'then the screen says started';
  -- an older Free account: the launch week was given a moment before
  PERFORM pg_temp.new('c3'); ASSERT (pg_temp.look('c3') ->> 'offer') IS NULL, 'another door: the launch week'; ASSERT pg_temp.claim('c3') ->> 'state' = 'started', 'a launch week seconds old becomes the offer''s';
  e := pg_temp.ent('c3'); ASSERT e.created_by = 'pro7' AND e.expires_at - e.starts_at = interval '168 hours', '7 x 24 hours';
  -- a launch week already running, then over
  PERFORM pg_temp.new('d4'); PERFORM pg_temp.look('d4'); UPDATE public.pro_entitlements SET starts_at = now() - interval '2 days' WHERE user_id = pg_temp.u('d4');
  ASSERT pg_temp.claim('d4') ->> 'state' = 'pro', 'in a launch week: already Pro'; UPDATE public.pro_entitlements SET expires_at = now() - interval '1 hour' WHERE user_id = pg_temp.u('d4');
  ASSERT pg_temp.claim('d4') ->> 'state' = 'used' AND NOT public.is_pro(pg_temp.u('d4')), 'a launch week used up: no second one';
  -- paying, gift
  PERFORM pg_temp.new('e5'); INSERT INTO public.pro_entitlements (user_id, source, starts_at, status, created_by) VALUES (pg_temp.u('e5'), 'facebook', now(), 'active', 'roster'); ASSERT pg_temp.claim('e5') ->> 'state' = 'pro', 'paying: refused';
  PERFORM pg_temp.new('f6'); INSERT INTO public.pro_entitlements (user_id, source, starts_at, expires_at, status, created_by) VALUES (pg_temp.u('f6'), 'gift', now(), now() + interval '30 days', 'active', 'gift'); ASSERT pg_temp.claim('f6') ->> 'state' = 'pro', 'gift: refused';
  ASSERT (pg_temp.ent('e5')).id IS NULL AND (pg_temp.ent('f6')).id IS NULL, 'and nothing was written';
  -- an address whose deleted account had its week
  PERFORM pg_temp.new('07', '{}', 'gone@example.com'); INSERT INTO public.member_deletions (email_hash, had_week) VALUES (public.address_hash('gone@example.com'), true); ASSERT pg_temp.claim('07') ->> 'state' = 'used', 'once per address, also after a delete';
  -- not signed in; not confirmed
  PERFORM set_config('test.uid', '', false); ASSERT public.member_pro7_claim() IS NULL, 'nobody signed in'; PERFORM pg_temp.new('08'); UPDATE auth.users SET email_confirmed_at = NULL WHERE id = pg_temp.u('08'); ASSERT pg_temp.claim('08') IS NULL, 'an address not confirmed';
  -- off: no new week, running ones finish
  PERFORM pg_temp.sw('pro7', false); PERFORM pg_temp.new('09'); ASSERT pg_temp.claim('09') ->> 'state' = 'ended', 'off: ended'; ASSERT pg_temp.claim('a1') ->> 'state' = 'started' AND public.is_pro(pg_temp.u('a1')), 'off: a running week finishes';
  PERFORM pg_temp.new('10', '{"offer":"pro7"}'); ASSERT (pg_temp.look('10') ->> 'offer') IS NULL AND (pg_temp.ent('10')).created_by = 'pro_week', 'off: the page''s mark does nothing';
  ASSERT (public.pro7_visit('ig') ->> 'on')::boolean = false AND (SELECT count(*) FROM public.pro7_visits) = 0, 'off: no visit counted'; PERFORM pg_temp.sw('pro7', true);
  PERFORM public.pro7_visit('ig'); PERFORM public.pro7_visit('ig'); PERFORM public.pro7_visit(NULL); PERFORM public.pro7_visit('<b>'); ASSERT (SELECT string_agg(v.src || v.n, ' ' ORDER BY v.src) FROM public.pro7_visits v) = 'ig2 other1 pro71', 'visits by link';
  -- T1
  INSERT INTO public.pro_week_offer (id) VALUES (1) ON CONFLICT DO NOTHING;
  UPDATE public.pro_entitlements SET starts_at = now() - interval '6 days', expires_at = ((d + 1) + time '15:00') AT TIME ZONE 'America/New_York' WHERE user_id IN (pg_temp.u('a1'), pg_temp.u('b2'), pg_temp.u('d4'));
  ASSERT (SELECT array_agg(p.who ORDER BY p.who) FROM public.list_mail_t1_people(d) p) = ARRAY[pg_temp.u('a1'), pg_temp.u('b2')], 'the two offer weeks that end tomorrow, not the launch week and not one with days left';
  s := public.list_mail_t1_claim(pg_temp.u('a1'), d);
  IF (now() AT TIME ZONE 'America/New_York')::time < time '08:00' THEN ASSERT s = 'early', 'before 8 AM'; RAISE NOTICE 'T1 sends not checked: it is before 8 AM ET';
  ELSE
    ASSERT s = 'off', 'both switches off'; PERFORM pg_temp.sw('list_mail', true); ASSERT public.list_mail_t1_claim(pg_temp.u('a1'), d) = 'off', 'its own switch off'; PERFORM pg_temp.sw('mail_t1', true);
    ASSERT public.list_mail_t1_claim(pg_temp.u('a1'), d + 1) = 'not_today', 'today only'; s := public.list_mail_t1_claim(pg_temp.u('a1'), d); ASSERT s LIKE 'ok:%', 'sent once: ' || s;
    ASSERT public.list_mail_t1_claim(pg_temp.u('a1'), d) = 'no', 'never twice'; UPDATE public.list_mail_sends SET status = 'failed' WHERE id = split_part(s, ':', 2)::bigint; ASSERT public.list_mail_t1_claim(pg_temp.u('a1'), d) LIKE 'ok:%', 'a clear refusal may be tried again';
    INSERT INTO public.list_mail_stops VALUES (public.address_hash('b2@example.com')); ASSERT public.list_mail_t1_claim(pg_temp.u('b2'), d) = 'no', 'stopped: nothing';
    DELETE FROM public.list_mail_stops; INSERT INTO public.list_mail_sends (mail_id, day_et, trigger, status) SELECT 'L1', d, 'allday_post', 'sent' FROM generate_series(1, 199); ASSERT public.list_mail_t1_claim(pg_temp.u('b2'), d) = 'cap', 'it counts in the 200';
  END IF;
  -- the end, by itself; nothing of Pro left
  UPDATE public.pro_entitlements SET expires_at = now() - interval '1 second' WHERE user_id = pg_temp.u('a1'); ASSERT NOT public.is_pro(pg_temp.u('a1')) AND public.member_pro_source(pg_temp.u('a1')) IS NULL AND pg_temp.look('a1') ->> 'ended' IS NOT NULL, 'back to Free'; ASSERT pg_temp.claim('a1') ->> 'state' = 'used', 'and once only';
  -- became paying: the alert says where from; never counted as paying before that
  ASSERT (SELECT count(*) FROM public.ops_alert_queue q WHERE q.kind = 'pro' AND q.user_id IN (pg_temp.u('a1'), pg_temp.u('b2'))) = 0, 'a week is no paying Pro';
  INSERT INTO public.pro_entitlements (user_id, source, starts_at, status, created_by) VALUES (pg_temp.u('b2'), 'facebook', now(), 'active', 'roster'); ASSERT (SELECT q.detail ->> 'offer' FROM public.ops_alert_queue q WHERE q.kind = 'pro' AND q.user_id = pg_temp.u('b2')) = 'pro7', 'the alert says pro7';
  ASSERT (SELECT q.detail ->> 'offer' FROM public.ops_alert_queue q WHERE q.kind = 'pro' AND q.user_id = pg_temp.u('e5')) IS NULL, 'another paying Pro does not';
  INSERT INTO public.internal_accounts (user_id, kind) VALUES (pg_temp.u('11'), 'test'); PERFORM pg_temp.new('11'); PERFORM pg_temp.claim('11'); c := public.console_pro7(op);
  ASSERT (c ->> 'started')::int = 3 AND (c ->> 'active')::int = 1 AND (c ->> 'ended')::int = 1 AND (c ->> 'paying')::int = 1 AND (c ->> 'visits')::int = 4, 'the PRO7 row, test accounts left out: ' || c;
  ASSERT c #> '{by_link,2}' = '{"src":"yt","visits":0,"started":1,"paying":1}', 'by link: ' || c;
  c := public.ops_alert_digest(d) -> 'pro7'; ASSERT c = '{"started":1,"ended":1,"paying":1}' , 'the digest (two were moved to begin six days ago): ' || c;
  -- who may call what
  SELECT count(*) INTO n FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND (p.proname ~ 'pro7' OR p.proname ~ '^list_mail_t1') AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR (has_function_privilege('authenticated', p.oid, 'EXECUTE') AND p.proname <> 'member_pro7_claim')); ASSERT n = 0, 'closed to the browser roles';
  ASSERT has_function_privilege('site_build', 'public.pro7_open()', 'EXECUTE') AND NOT has_table_privilege('authenticated', 'public.pro7_visits', 'SELECT'), 'the site build reads one word';
END $$;
SELECT 'PRO7-1: all checks pass' AS said;
