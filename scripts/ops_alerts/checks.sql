-- OPS-ALERTS-1 on a THROWAWAY local Postgres only. Any line that is not true stops the run. Each DO is its own transaction.
\set ON_ERROR_STOP 1
CREATE FUNCTION public.u(p int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-4000-8000-' || lpad(p::text, 12, '0'))::uuid $$;
CREATE FUNCTION public.n(p_kind text, p_state text DEFAULT 'waiting') RETURNS int LANGUAGE sql AS $$ SELECT count(*)::int FROM public.ops_alert_queue WHERE kind = p_kind AND state = p_state $$;
CREATE FUNCTION public.join_up(p int) RETURNS void LANGUAGE sql AS $$ INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (public.u(p), 'm' || p || '@example.com', now()) $$;
CREATE FUNCTION public.wipe() RETURNS void LANGUAGE sql AS $$ DELETE FROM public.ops_alert_queue; DELETE FROM public.ops_alert_mails; UPDATE public.ops_alert_clock SET ticket = public.u(999), busy_until = '-infinity'; $$;
CREATE FUNCTION public.nxt() RETURNS jsonb LANGUAGE sql AS $$ UPDATE public.ops_alert_queue SET ready_at = now() - interval '1 second' WHERE state = 'waiting'; UPDATE public.ops_alert_clock SET ticket = public.u(999); SELECT public.ops_alerts_next(public.u(999)) $$;
INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (u(1), 'owner@example.com', now()); INSERT INTO public.internal_accounts VALUES (u(1), 'operator', now());
UPDATE public.ops_alert_kinds SET since = now() - interval '30 days'; SELECT wipe();
DO $$ DECLARE j jsonb; BEGIN   -- a member, once
  INSERT INTO auth.users (id, email) VALUES (u(2), 'm2@example.com'); ASSERT n('member') = 0, 'not confirmed: no alert';
  UPDATE auth.users SET email_confirmed_at = now() WHERE id = u(2); UPDATE auth.users SET email_confirmed_at = now() + interval '1 hour' WHERE id = u(2); ASSERT n('member') = 1, 'confirmed: one';
  INSERT INTO public.profiles VALUES (u(2), ARRAY['GA'], NULL); INSERT INTO public.member_signup_source VALUES (u(2), 'afw1219');
  ASSERT public.ops_alerts_next(u(999)) ->> 'do' = 'wait', 'waits for the state'; ASSERT public.ops_alerts_next(u(3)) ->> 'do' = 'stop', 'a wrong ticket does nothing';
  j := nxt(); ASSERT j ->> 'do' = 'send' AND j ->> 'kind' = 'member' AND j ->> 'to' = 'owner@example.com' AND j #>> '{items,0,states,0}' = 'GA' AND j #>> '{items,0,code}' = 'afw1219', j::text;
  ASSERT nxt() ->> 'do' = 'stop', 'and never again'; ASSERT NOT EXISTS (SELECT 1 FROM public.ops_alert_queue q WHERE q::text LIKE '%@%'), 'no address is kept';
END $$;
DO $$ DECLARE j jsonb; BEGIN   -- the list: a sign-up that becomes an account is one alert, not two
  PERFORM wipe(); INSERT INTO public.web_leads (email, stream, source_tag) VALUES ('a@example.com', 'FL', 'x1'), ('M2@example.com', 'GA', 'x2');
  j := nxt(); ASSERT j ->> 'kind' = 'lead' AND j #>> '{items,0,states,0}' = 'FL' AND jsonb_array_length(j -> 'items') = 1, j::text; ASSERT nxt() ->> 'do' = 'stop' AND n('lead', 'off') = 1, 'the account one is dropped';
END $$;
DO $$ DECLARE j jsonb; e uuid; BEGIN   -- paying Pro
  PERFORM wipe(); INSERT INTO public.pro_entitlements (user_id, source, status, expires_at) SELECT u(2), s, 'active', now() + interval '7 days' FROM unnest(ARRAY['trial', 'gift', 'invite', 'admin', 'operator_preview']) s; ASSERT n('pro') = 0, 'given Pro is not paying';
  INSERT INTO public.pro_entitlements (user_id, source, status, note) VALUES (u(2), 'facebook', 'active', 'roster match at sign-in') RETURNING id INTO e;
  UPDATE public.pro_entitlements SET expires_at = NULL, note = 'again' WHERE id = e; ASSERT n('pro') = 1, 'one, and a roster upload adds none';
  INSERT INTO public.pro_entitlements (user_id, source, status) VALUES (u(1), 'facebook', 'active'); ASSERT n('pro') = 1, 'an internal account is not news';
  j := nxt(); ASSERT j ->> 'kind' = 'pro' AND NOT (j #>> '{items,0,back}')::boolean, j::text;
  UPDATE public.pro_entitlements SET expires_at = now() + interval '7 days' WHERE id = e; UPDATE public.pro_entitlements SET expires_at = now() + interval '7 days' WHERE id = e; ASSERT n('pro_end') = 1, 'dropped: one';
  UPDATE public.pro_entitlements SET starts_at = now() - interval '9 days' WHERE id = e; PERFORM public.ops_alerts_look(now() + interval '8 days'); ASSERT n('pro_end') = 1, 'and not again when the date comes';
  INSERT INTO public.pro_entitlements (user_id, source, status, expires_at) VALUES (u(2), 'pass', 'active', now() - interval '1 hour'); PERFORM public.ops_alerts_look(); ASSERT n('pro_end') = 1, 'one Pro ran out while another stands: not an end';
  UPDATE public.pro_entitlements SET status = 'revoked' WHERE id = e; ASSERT n('pro_end') = 1, 'ended by hand after the drop: the same end';
  PERFORM public.ops_alerts_look(); ASSERT n('pro_end') = 2, 'the pass ran out and nothing else stands';
  ASSERT (SELECT (detail ->> 'back')::boolean FROM public.ops_alert_queue WHERE kind = 'pro' AND key <> 'pro:' || e), 'back';
END $$;
DO $$ DECLARE j jsonb; g uuid; BEGIN   -- a gift
  PERFORM wipe(); INSERT INTO public.pro_gifts (days, note) VALUES (30, 'for a friend') RETURNING id INTO g; UPDATE public.pro_gifts SET user_id = u(2), claimed_at = now() WHERE id = g; UPDATE public.pro_gifts SET claimed_at = now() WHERE id = g;
  j := nxt(); ASSERT j ->> 'kind' = 'gift' AND j #>> '{items,0,note}' = 'for a friend' AND j #>> '{items,0,given}' = '30', j::text; ASSERT nxt() ->> 'do' = 'stop', 'once';
END $$;
DO $$ DECLARE j jsonb; i int; BEGIN   -- bursts
  PERFORM wipe(); FOR i IN 10..15 LOOP PERFORM join_up(i); END LOOP; j := nxt(); ASSERT jsonb_array_length(j -> 'items') = 6, 'six at once: one email'; ASSERT nxt() ->> 'do' = 'stop', 'no more';
  PERFORM wipe(); FOR i IN 20..24 LOOP PERFORM join_up(i); END LOOP; FOR i IN 1..5 LOOP ASSERT jsonb_array_length(nxt() -> 'items') = 1, 'five: five emails'; END LOOP;
  PERFORM join_up(25); ASSERT nxt() ->> 'do' = 'stop' AND n('member') = 1, 'the sixth waits'; PERFORM join_up(26);
  UPDATE public.ops_alert_queue SET at = at - interval '31 minutes' WHERE state = 'waiting'; j := nxt(); ASSERT jsonb_array_length(j -> 'items') = 2, 'then the rest in one: ' || j::text;
END $$;
DO $$ DECLARE j jsonb; BEGIN   -- the 30 a day: 29 and the digest; trouble goes regardless
  PERFORM wipe(); INSERT INTO public.ops_alert_mails (day_et, kind, n, state, at) SELECT (now() AT TIME ZONE 'America/New_York')::date, 'gift', 1, 'sent', now() - interval '2 hours' FROM generate_series(1, 29);
  PERFORM join_up(30); INSERT INTO public.reel_runs (day_et) VALUES (current_date); UPDATE public.reel_runs SET ended_at = now(), ok = false, said = 'x'; PERFORM public.ops_alert_put('digest', 'digest:t', NULL, NULL, jsonb_build_object('day', current_date));
  ASSERT nxt() ->> 'kind' = 'reels', 'trouble first, and over the 30'; j := nxt(); ASSERT j ->> 'kind' = 'digest' AND n('member', 'digest') = 1, 'the member waits for the digest: ' || j; ASSERT j::text NOT LIKE '%m30@%' AND (j #>> '{digest,held,0,n}')::int = 1, 'counts only';
END $$;
DO $$ DECLARE d date := '2027-02-03'; z text := 'America/New_York'; BEGIN   -- the clock
  PERFORM wipe(); PERFORM set_config('t.boards', '2', true); PERFORM set_config('t.lanes', 'evening', true);
  PERFORM public.ops_alerts_look((d + time '06:59') AT TIME ZONE z); ASSERT n('boards') = 0 AND n('reels') = 0, 'not yet';
  PERFORM public.ops_alerts_look((d + time '07:00') AT TIME ZONE z); PERFORM public.ops_alerts_look((d + time '08:10') AT TIME ZONE z); ASSERT n('boards') = 1 AND n('reels') = 0, '7:00';
  PERFORM public.ops_alerts_look((d + time '08:20') AT TIME ZONE z); ASSERT n('reels') = 1, '8:20'; PERFORM public.ops_alerts_look((d + time '20:59') AT TIME ZONE z); ASSERT (SELECT count(*) FROM public.ops_alert_queue WHERE key = 'digest:' || d) = 0, 'no digest yet';
  PERFORM public.ops_alerts_look((d + time '21:00') AT TIME ZONE z); PERFORM public.ops_alerts_look((d + 1 + time '07:00') AT TIME ZONE z); ASSERT (SELECT count(*) FROM public.ops_alert_queue WHERE key = 'digest:' || d) = 1, 'the digest, once';
  INSERT INTO public.list_mail_sends SELECT d, 'L1', 'sent' FROM generate_series(1, 160); PERFORM public.ops_alerts_look((d + time '13:00') AT TIME ZONE z); ASSERT n('mail_cap') = 1, '80%';
END $$;
DO $$ DECLARE d date := '2027-02-03'; z text := 'America/New_York'; BEGIN   -- openings, as a Free member really gets them
  DELETE FROM public.pro_entitlements WHERE user_id = u(1);
  PERFORM wipe(); PERFORM set_config('t.free', (d - 1) || ':evening,' || d || ':allday', true); PERFORM set_config('request.jwt.claims', 'mine', true);
  PERFORM public.ops_alerts_look((d + time '09:32') AT TIME ZONE z); ASSERT n('opening') = 0, 'all right'; ASSERT current_setting('request.jwt.claims') = 'mine', 'and the caller is the caller again';
  PERFORM public.ops_alerts_look((d + time '17:00:30') AT TIME ZONE z); ASSERT n('opening') = 0, 'a minute of grace'; PERFORM public.ops_alerts_look((d + time '17:02') AT TIME ZONE z); ASSERT (SELECT detail ->> 'why' = 'shut' AND detail ->> 'scope' = 'midday' FROM public.ops_alert_queue WHERE kind = 'opening'), 'midday did not open';
  INSERT INTO public.pro_entitlements (user_id, source, status) VALUES (u(1), 'admin', 'active'); PERFORM wipe(); PERFORM public.ops_alerts_look((d + time '08:35') AT TIME ZONE z); ASSERT (SELECT count(*) FROM public.ops_alert_queue WHERE detail ->> 'tier' = 'pro' AND detail ->> 'why' = 'shut') = 2, 'Pro: two boards did not open at 8:30';
  DELETE FROM public.pro_entitlements WHERE user_id = u(1);
  PERFORM wipe(); PERFORM set_config('t.free', d || ':allday,' || d || ':midday', true); PERFORM public.ops_alerts_look((d + time '08:00') AT TIME ZONE z); ASSERT (SELECT count(*) FROM public.ops_alert_queue WHERE detail ->> 'why' = 'early') = 2, 'two seen early';
END $$;
DO $$ DECLARE j jsonb; i int; BEGIN   -- a failed send, the switches, the mail's own failure, the ticket
  PERFORM wipe(); PERFORM join_up(40); j := nxt(); PERFORM public.ops_alerts_done((j ->> 'id')::bigint, false, true, '500'); ASSERT n('member') = 1, 'refused: once more'; j := nxt(); PERFORM public.ops_alerts_done((j ->> 'id')::bigint, false, true, '500'); ASSERT n('member', 'failed') = 1, 'then never';
  PERFORM join_up(41); j := nxt(); PERFORM public.ops_alerts_done((j ->> 'id')::bigint, false, false, 'no answer'); ASSERT n('member') = 0, 'no answer: it may have come, not again';
  PERFORM public.console_alert_set(u(1), 'member', false); PERFORM join_up(42); ASSERT n('member', 'off') = 1, 'off'; PERFORM public.console_alert_set(u(1), 'member', true);
  BEGIN PERFORM public.console_alert_set(u(2), 'member', false); RAISE 'open'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  INSERT INTO public.list_mail_teasers VALUES (current_date, 'P1', 'sending'); UPDATE public.list_mail_teasers SET state = 'failed', why = 'refused'; UPDATE public.list_mail_teasers SET why = 'x'; ASSERT n('mail_failed') = 1, 'P1 failed, once';
  PERFORM wipe(); PERFORM join_up(43); UPDATE public.ops_alert_clock SET looked_at = now(); ASSERT public.ops_alerts_due() IS NOT NULL, 'something to send'; ASSERT public.ops_alerts_due() IS NULL, 'one sender at a time';
  DELETE FROM auth.users WHERE id = u(43); ASSERT n('member') = 0, 'an erased account leaves nothing';
  j := public.ops_alerts_test(u(1), 'member'); ASSERT j ->> 'to' = 'owner@example.com', 'test'; ASSERT NOT has_table_privilege('anon', 'public.ops_alert_queue', 'SELECT') AND NOT has_function_privilege('authenticated', 'public.ops_alerts_due()', 'EXECUTE') AND NOT has_function_privilege('anon', 'public.ops_alert_put(text,text,uuid,bigint,jsonb,interval)', 'EXECUTE'), 'closed';
  ASSERT jsonb_array_length(public.console_alerts(u(1)) -> 'rows') = 11, 'eleven switches';
END $$;
CREATE SCHEMA net; CREATE TABLE net.asked (url text); CREATE FUNCTION net.http_get(url text, timeout_milliseconds int) RETURNS bigint LANGUAGE sql AS $$ INSERT INTO net.asked VALUES (url); SELECT 1::bigint $$;
DO $$ BEGIN   -- the scheduled check
  PERFORM wipe(); UPDATE public.ops_alert_kinds SET is_on = kind = 'member'; PERFORM public.ops_alerts_cron(); ASSERT (SELECT count(*) FROM net.asked) = 0, 'nothing waits: nobody is asked';
  PERFORM join_up(45); PERFORM public.ops_alerts_cron(); ASSERT (SELECT count(*) FROM net.asked) = 1, 'something waits: the sender is woken';
  PERFORM public.console_alert_set(u(1), 'clock', false); PERFORM public.ops_alerts_cron(); ASSERT (SELECT count(*) FROM net.asked) = 1 AND NOT (public.console_alerts(u(1)) ->> 'by_clock')::boolean, 'off: it does nothing'; PERFORM public.console_alert_set(u(1), 'clock', true); UPDATE public.ops_alert_kinds SET is_on = true;
END $$;
DO $$ BEGIN   -- a broken queue never stops a sign-up
  ALTER TABLE public.ops_alert_queue RENAME TO gone; PERFORM join_up(50); ASSERT EXISTS (SELECT 1 FROM auth.users WHERE id = u(50)), 'the account stands'; ALTER TABLE public.gone RENAME TO ops_alert_queue;
END $$;
SELECT 'OPS-ALERTS-1: all checks pass' AS ok;
