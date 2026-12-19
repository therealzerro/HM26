-- GIFT-PRO-1 on a THROWAWAY local Postgres only. Never on live: it makes accounts and gives Pro. Any line that is not true stops the run.
\set ON_ERROR_STOP 1
CREATE FUNCTION pg_temp.u(p text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-4000-8000-0000000000' || p)::uuid $$;
CREATE FUNCTION pg_temp.me(p text) RETURNS void LANGUAGE sql AS $$ SELECT set_config('test.uid', '00000000-0000-4000-8000-0000000000' || p, false) $$;
CREATE FUNCTION pg_temp.tok(p text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT rpad(p, 43, '_') $$;
CREATE FUNCTION pg_temp.h(p text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT encode(sha256(convert_to(rpad(p, 43, '_'), 'UTF8')), 'hex') $$;
CREATE FUNCTION pg_temp.gift(p text, d int, mail text DEFAULT NULL) RETURNS uuid LANGUAGE sql AS $$ SELECT (public.console_gift_make(pg_temp.u('ff'), pg_temp.h(p), d, mail, 'note ' || p) ->> 'id')::uuid $$;
CREATE FUNCTION pg_temp.open(who text, p text) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN PERFORM pg_temp.me(who); RETURN public.member_gift_claim(pg_temp.tok(p)); END $$;
CREATE FUNCTION pg_temp.said(p_sql text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN EXECUTE p_sql; RETURN 'OK'; EXCEPTION WHEN OTHERS THEN RETURN SQLERRM; END $$;
CREATE FUNCTION pg_temp.row(p uuid) RETURNS jsonb LANGUAGE sql AS $$ SELECT x FROM jsonb_array_elements(public.console_gifts(pg_temp.u('ff'))) x WHERE x ->> 'id' = p::text $$;
CREATE FUNCTION pg_temp.days(who text) RETURNS numeric LANGUAGE sql AS $$ SELECT round(extract(epoch FROM max(e.expires_at) - now()) / 86400, 2) FROM public.pro_entitlements e WHERE e.user_id = pg_temp.u(who) AND e.status = 'active' $$;
INSERT INTO auth.users (id, email, email_confirmed_at, last_sign_in_at) SELECT pg_temp.u(x), x || '@example.com', now(), now() FROM unnest(ARRAY['a1', 'b2', 'c3', 'd4', 'e5', 'f6', '07', '08', '09', 'ff']) x;
INSERT INTO public.internal_accounts VALUES (pg_temp.u('ff'), 'operator');
DO $$
DECLARE j jsonb; g uuid; g2 uuid; op uuid := pg_temp.u('ff'); d date := (now() AT TIME ZONE 'America/New_York')::date; s text; n int; z timestamptz;
BEGIN
  -- one use
  g := pg_temp.gift('one', 30);
  ASSERT pg_temp.row(g) ->> 'state' = 'waiting', 'a new link waits';
  j := pg_temp.open('a1', 'one'); ASSERT j ->> 'state' = 'on' AND (j ->> 'days')::int = 30 AND NOT (j ->> 'added')::boolean AND pg_temp.days('a1') = 30, 'claimed: ' || j;
  ASSERT pg_temp.open('b2', 'one') ->> 'state' = 'used' AND NOT public.is_pro(pg_temp.u('b2')), 'a second account is refused';
  ASSERT pg_temp.open('a1', 'one') = j AND pg_temp.days('a1') = 30, 'the same account again: the same answer, no more days';
  ASSERT pg_temp.row(g) ->> 'state' = 'claimed' AND pg_temp.row(g) ->> 'account' = '00000000' AND pg_temp.row(g) ->> 'days_left' = 'on', 'the list names the account';
  ASSERT (SELECT e.source = 'gift' FROM public.pro_entitlements e WHERE e.user_id = pg_temp.u('a1')), 'source gift';
  -- nothing readable is kept
  ASSERT NOT EXISTS (SELECT 1 FROM public.pro_gifts x WHERE x::text LIKE '%one\_\_%') AND NOT EXISTS (SELECT 1 FROM public.operator_log l WHERE l::text ~ 'one__|note |@'), 'no token, note or address in the row or the log';
  -- days add from the later end, and never shorten
  PERFORM pg_temp.gift('two', 7); j := pg_temp.open('a1', 'two'); ASSERT (j ->> 'added')::boolean AND pg_temp.days('a1') = 37, 'added after the first: ' || j;
  -- expiry, cancel, a bad link
  g := pg_temp.gift('old', 7); UPDATE public.pro_gifts SET expires_at = now() - interval '1 second' WHERE id = g;
  ASSERT pg_temp.open('b2', 'old') ->> 'state' = 'expired' AND pg_temp.row(g) ->> 'state' = 'expired', 'expired';
  ASSERT pg_temp.said(format('SELECT public.console_gift_cancel(%L, %L)', op, g)) LIKE 'That link is not waiting%', 'an expired link is not cancelled';
  g := pg_temp.gift('no', 7); PERFORM public.console_gift_cancel(op, g); ASSERT pg_temp.open('b2', 'no') ->> 'state' = 'cancelled' AND pg_temp.row(g) ->> 'state' = 'cancelled', 'cancelled';
  ASSERT pg_temp.open('b2', 'never') ->> 'state' = 'bad' AND public.member_gift_claim('short') ->> 'state' = 'bad' AND public.member_gift_claim(NULL) ->> 'state' = 'bad', 'bad';
  ASSERT (SELECT expires_at - made_at = interval '14 days' FROM public.pro_gifts WHERE id = g), '14 days';
  -- for one address
  g := pg_temp.gift('mail', 60, ' C3@Example.com ');
  ASSERT pg_temp.open('b2', 'mail') ->> 'state' = 'other' AND NOT public.is_pro(pg_temp.u('b2')) AND pg_temp.row(g) ->> 'state' = 'waiting', 'the wrong account is refused and the link still waits';
  ASSERT NOT EXISTS (SELECT 1 FROM public.pro_gifts x WHERE x::text ILIKE '%example%'), 'the address is not kept';
  -- email G1
  ASSERT public.gift_mail_claim(op, g, pg_temp.h('mail'), 'c3@example.com', d) = 'off', 'both switches off: refused';
  UPDATE public.operator_switches SET is_on = true WHERE key = 'list_mail'; ASSERT public.gift_mail_claim(op, g, pg_temp.h('mail'), 'c3@example.com', d) = 'off', 'G1''s own switch off: refused';
  UPDATE public.operator_switches SET is_on = false WHERE key = 'list_mail'; UPDATE public.operator_switches SET is_on = true WHERE key = 'mail_g1'; ASSERT public.gift_mail_claim(op, g, pg_temp.h('mail'), 'c3@example.com', d) = 'off', 'the main switch off: refused';
  UPDATE public.operator_switches SET is_on = true WHERE key = 'list_mail';
  ASSERT public.gift_mail_claim(op, g, pg_temp.h('mail'), 'b2@example.com', d) = 'gone' AND public.gift_mail_claim(op, g, pg_temp.h('x'), 'c3@example.com', d) = 'gone', 'another address or token';
  ASSERT public.gift_mail_claim(op, g, pg_temp.h('mail'), 'c3@example.com', d - 1) = 'not_today', 'never late';
  INSERT INTO public.list_mail_stops VALUES (public.address_hash('c3@example.com')); ASSERT public.gift_mail_claim(op, g, pg_temp.h('mail'), 'c3@example.com', d) = 'stopped', 'a stop is kept'; DELETE FROM public.list_mail_stops;
  INSERT INTO public.list_mail_sends (addr_hash, mail_id, day_et, trigger, status) SELECT public.address_hash('c3@example.com'), 'R1', d, 'press', 'sent' FROM generate_series(1, 2);
  ASSERT public.gift_mail_claim(op, g, pg_temp.h('mail'), 'c3@example.com', d) = 'two', 'two a day'; DELETE FROM public.list_mail_sends;
  INSERT INTO public.list_mail_sends (mail_id, day_et, trigger, status) SELECT 'L1', d, 'allday_post', 'sent' FROM generate_series(1, 200); ASSERT public.gift_mail_claim(op, g, pg_temp.h('mail'), 'c3@example.com', d) = 'cap', '200 a day'; DELETE FROM public.list_mail_sends;
  s := public.gift_mail_claim(op, g, pg_temp.h('mail'), 'C3@example.com', d); ASSERT s ~ '^ok:\d+:60$', 'sent once: ' || s;
  ASSERT public.gift_mail_claim(op, g, pg_temp.h('mail'), 'c3@example.com', d) = 'sent', 'never twice';
  UPDATE public.list_mail_sends SET status = 'failed'; ASSERT public.gift_mail_claim(op, g, pg_temp.h('mail'), 'c3@example.com', d) LIKE 'ok:%', 'a failed one may be pressed again';
  ASSERT pg_temp.said(format('SELECT public.gift_mail_claim(%L, %L, %L, %L, %L)', pg_temp.u('a1'), g, pg_temp.h('mail'), 'c3@example.com', d)) = 'closed', 'only the operator';
  ASSERT pg_temp.open('c3', 'mail') ->> 'state' = 'on', 'the right account';
  -- behind a Facebook Pro with no end
  INSERT INTO public.pro_entitlements (user_id, source, expires_at, status, created_by) VALUES (pg_temp.u('d4'), 'facebook', NULL, 'active', 'check');
  g := pg_temp.gift('wait', 30); j := pg_temp.open('d4', 'wait'); ASSERT j = '{"state": "waits", "days": 30}', 'waits: ' || j;
  PERFORM public.member_invite_day(); ASSERT pg_temp.row(g) ->> 'days_left' = 'held' AND (SELECT count(*) = 1 AND bool_and(expires_at IS NULL) FROM public.pro_entitlements WHERE user_id = pg_temp.u('d4')), 'the Facebook row is left as it is';
  UPDATE public.pro_entitlements SET expires_at = now() + interval '7 days' WHERE user_id = pg_temp.u('d4'); PERFORM pg_temp.me('d4'); PERFORM public.member_invite_day();
  ASSERT pg_temp.days('d4') = 37 AND pg_temp.row(g) ->> 'days_left' = 'on', 'starts when that Pro ends: ' || pg_temp.days('d4');
  -- an invite month and a gift that both wait follow each other
  INSERT INTO public.pro_entitlements (user_id, source, expires_at, status, created_by) VALUES (pg_temp.u('e5'), 'facebook', NULL, 'active', 'check');
  INSERT INTO public.member_free_months (user_id) VALUES (pg_temp.u('e5')); PERFORM pg_temp.gift('both', 7); PERFORM pg_temp.open('e5', 'both');
  UPDATE public.pro_entitlements SET starts_at = now() - interval '9 days', expires_at = now() WHERE user_id = pg_temp.u('e5'); PERFORM public.member_invite_day(); ASSERT pg_temp.days('e5') = 37, 'no overlap: ' || pg_temp.days('e5');
  -- end early: running, with other days after it
  g := pg_temp.gift('end', 30); PERFORM pg_temp.open('f6', 'end'); INSERT INTO public.member_free_months (user_id) VALUES (pg_temp.u('f6')); PERFORM public.member_invite_day(); g2 := pg_temp.gift('end2', 7); PERFORM pg_temp.open('f6', 'end2');
  ASSERT pg_temp.days('f6') = 67, 'three in a row'; PERFORM public.console_gift_end(op, g);
  ASSERT pg_temp.days('f6') = 37 AND public.is_pro(pg_temp.u('f6')) AND pg_temp.row(g) ->> 'days_left' = 'ended', 'only the gift''s own days go: ' || pg_temp.days('f6');
  ASSERT (SELECT sum(expires_at - starts_at) FILTER (WHERE expires_at > now()) = interval '37 days' AND count(*) FILTER (WHERE starts_at > now()) = 1 FROM public.pro_entitlements WHERE user_id = pg_temp.u('f6')), 'no gap and no overlap';
  ASSERT pg_temp.said(format('SELECT public.console_gift_end(%L, %L)', op, g)) LIKE 'That gift is not running%', 'not twice'; ASSERT pg_temp.open('f6', 'end') ->> 'state' = 'used', 'an ended link does not come back';
  PERFORM public.console_gift_end(op, g2); ASSERT pg_temp.days('f6') = 30, 'days that had not begun'; 
  -- a hand grant that reaches past the gift is never shortened
  g := pg_temp.gift('hand', 7); PERFORM pg_temp.open('07', 'hand'); INSERT INTO public.pro_entitlements (user_id, source, starts_at, expires_at, status, created_by) VALUES (pg_temp.u('07'), 'admin', now(), now() + interval '20 days', 'active', 'check');
  PERFORM pg_temp.gift('hand2', 7); PERFORM pg_temp.open('07', 'hand2'); ASSERT pg_temp.days('07') = 27, ''; PERFORM public.console_gift_end(op, g); ASSERT pg_temp.days('07') = 27, 'the later days stay: ' || pg_temp.days('07');
  -- a held gift can be ended, and then never starts
  INSERT INTO public.pro_entitlements (user_id, source, expires_at, status, created_by) VALUES (pg_temp.u('08'), 'facebook', NULL, 'active', 'check'); g := pg_temp.gift('held', 30); PERFORM pg_temp.open('08', 'held'); PERFORM public.console_gift_end(op, g);
  UPDATE public.pro_entitlements SET starts_at = now() - interval '9 days', expires_at = now() WHERE user_id = pg_temp.u('08'); PERFORM public.member_invite_day(); ASSERT NOT public.is_pro(pg_temp.u('08')), 'ended while it waited';
  -- counts
  j := public.console_people(op, '', 'given', 0); n := (j -> 'who' ->> 'given')::int;
  ASSERT n = (j ->> 'found')::int AND n = (SELECT count(*) FROM auth.users u WHERE public.member_pro_source(u.id) IN ('gift', 'admin')) AND EXISTS (SELECT 1 FROM jsonb_array_elements(j -> 'rows') r WHERE r ->> 'source' = 'gift'), 'given by you: ' || n;
  ASSERT (j -> 'who' ->> 'paying')::int = 0 AND (j -> 'who' ->> 'other')::int = 0 AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(public.console_people(op, '', 'other', 0) -> 'rows') r WHERE r ->> 'source' = 'gift'), 'never paying, never "from a pass or a store"';
  ASSERT (SELECT sum((c ->> 'pro')::int) FROM jsonb_array_elements(public.console_today_more(op) -> 'counts') c) = (SELECT count(*) FROM auth.users u WHERE public.member_pro_source(u.id) = 'facebook'), 'TODAY: only the Facebook ones are paying';
  INSERT INTO public.pro_entitlements (user_id, source, starts_at, expires_at, status, created_by) VALUES (pg_temp.u('09'), 'trial', now(), now() + interval '7 days', 'active', 'check'); PERFORM pg_temp.gift('wk', 7); PERFORM pg_temp.open('09', 'wk');
  ASSERT pg_temp.days('09') = 14 AND (public.console_pro_week(op) ->> 'paid')::int = 0 AND (public.console_pro_week(op) ->> 'given')::int = 1, 'after the free week: given by you, not a week that became paid';
  -- input, the member page, the delete, the switch panel
  FOREACH s IN ARRAY ARRAY['1', '31', '0', 'NULL'] LOOP ASSERT pg_temp.said(format('SELECT public.console_gift_make(%L, %L, %s, NULL, NULL)', op, pg_temp.h('z' || s), s)) LIKE 'Choose 7, 30%', s; END LOOP;
  ASSERT pg_temp.said(format('SELECT public.console_gift_make(%L, %L, 7, %L, NULL)', op, pg_temp.h('zz'), 'a b@c')) LIKE 'Type one full%', 'bad address';
  ASSERT pg_temp.said(format('SELECT public.console_gift_make(%L, %L, 7, NULL, NULL)', pg_temp.u('a1'), pg_temp.h('zz'))) = 'closed' AND pg_temp.said(format('SELECT public.console_gifts(%L)', pg_temp.u('a1'))) = 'closed', 'only the operator';
  ASSERT public.member_personal_counts(pg_temp.u('a1')) ->> 'pro_gifts' = '2', 'the member page counts them';
  UPDATE public.pro_gifts SET note = 'a name', email_hash = public.address_hash('a1@example.com') WHERE user_id = pg_temp.u('a1');
  SELECT id INTO STRICT g FROM public.pro_gifts WHERE user_id = pg_temp.u('a1') LIMIT 1;
  DELETE FROM auth.users WHERE id = pg_temp.u('a1'); ASSERT (SELECT user_id IS NULL AND note IS NULL AND email_hash IS NULL AND claimed_at IS NOT NULL FROM public.pro_gifts WHERE id = g), 'a deleted account leaves no note and no address hash';
  ASSERT (public.member_personal_counts(pg_temp.u('a1')) ->> 'pro_gifts')::int = 0 AND pg_temp.open('b2', 'one') ->> 'state' = 'used', 'a deleted account: the link stays used';
  j := public.console_switches(op); ASSERT j -> 'mail_tested' ? 'G1' AND EXISTS (SELECT 1 FROM jsonb_array_elements(j -> 'rows') r WHERE r ->> 'key' = 'mail_g1'), 'the switch panel';
  ASSERT (SELECT bool_and(NOT has_function_privilege(r, f, 'EXECUTE')) FROM unnest(ARRAY['anon', 'authenticated']) r, unnest(ARRAY['public.console_gift_make(uuid, text, int, text, text)', 'public.console_gifts(uuid)', 'public.console_gift_cancel(uuid, uuid)', 'public.console_gift_end(uuid, uuid)', 'public.gift_mail_claim(uuid, uuid, text, text, date)', 'public.member_free_months_start(uuid)', 'public.console_people(uuid, text, text, int)', 'public.console_switches(uuid)']) f), 'no browser role';
  ASSERT has_function_privilege('authenticated', 'public.member_gift_claim(text)', 'EXECUTE') AND NOT has_function_privilege('anon', 'public.member_gift_claim(text)', 'EXECUTE') AND NOT has_table_privilege('authenticated', 'public.pro_gifts', 'SELECT'), 'the claim is for a signed-in member, the table for nobody';
  RAISE INFO 'GIFT-PRO-1: every check holds';
END $$;
-- Ledger 12/19 5:55 AM: a gift for one address is claimed at the sign-in, on any browser; nobody else's, no copied link, nothing cancelled or over.
DO $$
DECLARE op uuid := pg_temp.u('ff'); mine uuid; link uuid; gone uuid; late uuid; held uuid;
BEGIN
  INSERT INTO auth.users (id, email, email_confirmed_at, last_sign_in_at) VALUES (pg_temp.u('91'), '91@example.com', now(), now()), (pg_temp.u('92'), '92@example.com', NULL, now()), (pg_temp.u('93'), '93@example.com', now(), now());
  mine := pg_temp.gift('n1', 30, '91@example.com'); link := pg_temp.gift('n2', 30); gone := pg_temp.gift('n3', 30, '91@example.com'); late := pg_temp.gift('n4', 30, '91@example.com'); held := pg_temp.gift('n5', 30, '92@example.com');
  PERFORM public.console_gift_cancel(op, gone); UPDATE public.pro_gifts SET expires_at = now() - interval '1 minute' WHERE id = late;
  PERFORM pg_temp.me('93'); PERFORM public.member_invite_day(); ASSERT pg_temp.row(mine) ->> 'state' = 'waiting', 'another account opens the app: nothing';
  PERFORM public.member_free_months_start(pg_temp.u('91')); ASSERT pg_temp.row(mine) ->> 'state' = 'waiting', 'not while that member is not signed in';
  PERFORM pg_temp.me('92'); PERFORM public.member_invite_day(); ASSERT pg_temp.row(held) ->> 'state' = 'waiting', 'not for an address that is not confirmed';
  PERFORM pg_temp.me('91'); ASSERT (public.member_invite_day() ->> 'started')::boolean, 'the app is told Pro has started';
  ASSERT pg_temp.row(mine) ->> 'state' = 'claimed' AND pg_temp.days('91') = 30, 'claimed at the sign-in, 30 days';
  ASSERT pg_temp.row(link) ->> 'state' = 'waiting' AND pg_temp.row(gone) ->> 'state' = 'cancelled' AND pg_temp.row(late) ->> 'state' = 'expired', 'a copied link, a cancelled and an expired one stay as they are';
  PERFORM public.member_invite_day(); ASSERT pg_temp.days('91') = 30, 'opening the app again adds nothing';
  ASSERT pg_temp.open('91', 'n1') ->> 'state' = 'on' AND pg_temp.days('91') = 30, 'the link opened afterwards gives the same answer and no more days';
  ASSERT pg_temp.open('93', 'n1') ->> 'state' = 'used', 'and is used for anybody else';
  RAISE INFO 'GIFT-PRO-1: claimed at the sign-in, every check holds';
END $$;
